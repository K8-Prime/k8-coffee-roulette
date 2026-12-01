import { describe, expect, it } from 'vitest';
import { PARTICIPANTS, KIM, POOL } from '../src/shared/participants';
import { ANIMAL_BY_NAME, animalFor } from '../src/shared/animals';
import { RACERS, buildRaceScript, isPermutation, progressAt } from '../src/shared/race';
import { DEFAULT_RACE_OPTIONS, eligibleRacers, type RaceOptions } from '../src/shared/eligibility';
import { cryptoRandomInt, shuffle } from '../server/draw';
import { setRaceOptionsCore, startRaceCore, type RaceStore } from '../server/race';
import type { OrderRow, RaceRow, RoundRow } from '../server/view';
import type { Overrides } from '../src/shared/pricing';

// A deterministic "random" source for tests: cycles through values below n.
const seq = (values: number[]) => {
  let i = 0;
  return (n: number) => values[i++ % values.length] % n;
};

/** One order row per submitted person. Ordered (not "No drink") unless named in `noDrink`. */
const orderFor = (names: readonly string[], noDrink: readonly string[] = []): OrderRow[] =>
  names.map((person) => ({
    person,
    device_id: 'd',
    items: [],
    no_drink: noDrink.includes(person),
    updated_at: '2026-12-01T00:00:00Z',
  }));

interface FakeOpts {
  submitted?: readonly string[];
  status?: RoundRow['status'];
  noDrink?: readonly string[];
  previous?: [string, string] | null;
  options?: RaceOptions;
}

/** In-memory store. claimRace is check-and-set in one step, like the single SQL statement in db.ts. */
function fakeStore(opts: FakeOpts = {}) {
  const options = opts.options ?? DEFAULT_RACE_OPTIONS;
  const round: RoundRow = {
    id: 'r1', title: 'Test', status: opts.status ?? 'OPEN', created_at: '2026-12-01T00:00:00Z',
    locked_at: null, drawn_at: null, payer1: null, payer2: null,
    exclude_no_drink: options.excludeNoDrink, exclude_last_payers: options.excludeLastPayers,
  };
  const orders = orderFor(opts.submitted ?? PARTICIPANTS, opts.noDrink ?? []);
  const state: { races: RaceRow[]; round: RoundRow } = { races: [], round };
  const pause = () => new Promise<void>((r) => setTimeout(r, 0)); // lets concurrent calls interleave
  const store: RaceStore = {
    async getCurrentRound() { await pause(); return { ...state.round }; },
    async getRace(roundId) { await pause(); return state.races.find((r) => r.round_id === roundId) ?? null; },
    async getOrders() { await pause(); return orders; },
    async getOverrides(): Promise<Overrides> { return {}; },
    async getPreviousPayers() { await pause(); return opts.previous ?? null; },
    async setRaceOptions(roundId, next) {
      await pause();
      if (state.round.status === 'DRAWN' || state.races.some((r) => r.round_id === roundId)) return false;
      state.round = { ...state.round, exclude_no_drink: next.excludeNoDrink, exclude_last_payers: next.excludeLastPayers };
      return true;
    },
    async claimRace(claim) {
      await pause();
      if (state.races.length > 0 || !['OPEN', 'LOCKED'].includes(state.round.status)) return false;
      state.races.push({
        round_id: claim.roundId,
        finish_order: claim.finishOrder,
        script: claim.script,
        options: claim.options,
        excluded: claim.excluded,
        created_at: 'now',
      });
      state.round = { ...state.round, status: 'DRAWN', payer1: claim.finishOrder[0], payer2: claim.finishOrder[1] };
      return true;
    },
  };
  return { store, state };
}

describe('racers and animals', () => {
  it('Mr. Kim never races; 10 unique racers', () => {
    expect(RACERS).not.toContain(KIM);
    expect(RACERS).toHaveLength(10);
    expect(new Set(RACERS).size).toBe(10);
    expect([...RACERS]).toEqual([...POOL]);
  });

  it('every participant has a unique animal', () => {
    const animals = PARTICIPANTS.map((p) => animalFor(p));
    expect(new Set(animals).size).toBe(PARTICIPANTS.length);
    expect(Object.keys(ANIMAL_BY_NAME)).toHaveLength(PARTICIPANTS.length);
  });
});

describe('finishing order', () => {
  it('uniform shuffle of the racers is a permutation', () => {
    for (let k = 0; k < 200; k++) {
      const order = shuffle(RACERS, cryptoRandomInt);
      expect(isPermutation(order)).toBe(true);
    }
  });

  it('rejects a race list with Mr. Kim, duplicates, or fewer than 2 racers', () => {
    expect(() => buildRaceScript([...RACERS.slice(0, 9), KIM], 1)).toThrow();
    expect(() => buildRaceScript([...RACERS, RACERS[0]], 1)).toThrow();
    expect(() => buildRaceScript([RACERS[0]], 1)).toThrow();
  });

  it('payers are the first two of the stored order', async () => {
    const { store, state } = fakeStore();
    const result = await startRaceCore(store, { randomInt: seq([3, 7, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5]) });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(state.races[0].finish_order.slice(0, 2)).toEqual([state.round.payer1, state.round.payer2]);
    expect(state.round.status).toBe('DRAWN');
  });
});

describe('starting the race', () => {
  it('is rejected when fewer than 11 people have submitted', async () => {
    const { store, state } = fakeStore({ submitted: PARTICIPANTS.slice(0, 10) });
    const result = await startRaceCore(store);
    expect(result).toMatchObject({ ok: false, status: 409, error: 'Waiting for 1 more person', code: 'WAITING_PEOPLE', count: 1 });
    expect(state.races).toHaveLength(0);
    expect(state.round.status).toBe('OPEN');
  });

  it('concurrent start requests create exactly one race', async () => {
    const { store, state } = fakeStore();
    const [a, b, c] = await Promise.all([startRaceCore(store), startRaceCore(store), startRaceCore(store)]);
    expect(state.races).toHaveLength(1);
    expect(a.ok && b.ok && c.ok).toBe(true);
    const created = [a, b, c].filter((r) => r.ok && r.created);
    expect(created).toHaveLength(1);
    // Everyone gets the same race back.
    const orders = [a, b, c].map((r) => (r.ok ? r.race.finish_order.join('|') : ''));
    expect(new Set(orders).size).toBe(1);
  });

  it('an existing race is returned, never re-drawn', async () => {
    const { store, state } = fakeStore();
    const first = await startRaceCore(store);
    const again = await startRaceCore(store);
    expect(first.ok && again.ok && !again.created).toBe(true);
    expect(state.races).toHaveLength(1);
  });

  it('a round drawn without a race (legacy) cannot be started again', async () => {
    const { store } = fakeStore({ status: 'DRAWN' });
    const result = await startRaceCore(store);
    expect(result.ok).toBe(false);
  });
});

describe('race options: racers stored with the race', () => {
  it('excludes a no-drink person by default and stores the racers, options and exclusions', async () => {
    const { store, state } = fakeStore({ noDrink: ['Mr. Quang'] });
    const result = await startRaceCore(store);
    expect(result.ok).toBe(true);
    const race = state.races[0];
    expect(race.finish_order).toHaveLength(9);
    expect(race.finish_order).not.toContain('Mr. Quang');
    expect(race.finish_order).not.toContain(KIM);
    expect(race.options).toEqual(DEFAULT_RACE_OPTIONS);
    expect(race.excluded).toEqual([{ name: 'Mr. Quang', reason: 'no_drink' }]);
    // The track shows exactly the racing lanes.
    expect(race.script.lanes.map((l) => l.name).sort()).toEqual([...race.finish_order].sort());
  });

  it('keeps no-drink people racing when the option is off', async () => {
    const { store, state } = fakeStore({ noDrink: ['Mr. Quang'], options: { excludeNoDrink: false, excludeLastPayers: false } });
    await startRaceCore(store);
    expect(state.races[0].finish_order).toHaveLength(10);
    expect(state.races[0].excluded).toEqual([]);
  });

  it('excludes the previous round payers only when that option is on', async () => {
    const previous: [string, string] = ['Mr. Thanh', 'Mr. Nam'];
    const on = fakeStore({ previous, options: { excludeNoDrink: true, excludeLastPayers: true } });
    await startRaceCore(on.store);
    expect(on.state.races[0].finish_order).not.toContain('Mr. Thanh');
    expect(on.state.races[0].finish_order).not.toContain('Mr. Nam');
    expect(on.state.races[0].excluded.map((e) => e.reason)).toEqual(['paid_last_round', 'paid_last_round']);

    const off = fakeStore({ previous, options: { excludeNoDrink: true, excludeLastPayers: false } });
    await startRaceCore(off.store);
    expect(off.state.races[0].finish_order).toContain('Mr. Thanh');
    expect(off.state.races[0].finish_order).toContain('Mr. Nam');
  });

  it('no earlier race means nobody is excluded for the last-payers option', async () => {
    const { store, state } = fakeStore({ previous: null, options: { excludeNoDrink: true, excludeLastPayers: true } });
    await startRaceCore(store);
    expect(state.races[0].finish_order).toHaveLength(10);
  });

  it('fewer than 2 racers rejects the start', async () => {
    const eight = POOL.slice(0, 9); // nine people marked no drink leaves one racer
    const { store, state } = fakeStore({ noDrink: eight });
    const result = await startRaceCore(store);
    expect(result).toMatchObject({ ok: false, status: 409, error: 'Need at least 2 racers', code: 'NEED_RACERS' });
    expect(state.races).toHaveLength(0);
    expect(state.round.status).toBe('OPEN');
  });

  it('replay uses the stored racer list: the same script comes back from the stored seed', async () => {
    const { store, state } = fakeStore({ noDrink: ['Mr. Hieu'] });
    await startRaceCore(store);
    const race = state.races[0];
    const seed = race.script.seed;
    expect(buildRaceScript(race.finish_order, seed)).toEqual(race.script);
  });
});

describe('race options: host-only changes', () => {
  it('options can change before the race starts', async () => {
    const { store, state } = fakeStore();
    const result = await setRaceOptionsCore(store, { excludeNoDrink: false, excludeLastPayers: true });
    expect(result).toEqual({ ok: true });
    expect(state.round.exclude_no_drink).toBe(false);
    expect(state.round.exclude_last_payers).toBe(true);
  });

  it('changes are rejected once the race has started', async () => {
    const { store, state } = fakeStore();
    await startRaceCore(store);
    const result = await setRaceOptionsCore(store, { excludeNoDrink: false, excludeLastPayers: false });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(409);
    expect(state.round.exclude_no_drink).toBe(true);
  });
});

describe('eligibility', () => {
  const combos: RaceOptions[] = [
    { excludeNoDrink: false, excludeLastPayers: false },
    { excludeNoDrink: true, excludeLastPayers: false },
    { excludeNoDrink: false, excludeLastPayers: true },
    { excludeNoDrink: true, excludeLastPayers: true },
  ];
  const previous: [string, string] = ['Mr. Thanh', 'Mr. Nam'];
  const noDrink = ['Mr. Quang', 'Mr. Nam'];

  it('Mr. Kim is never a racer, in any combination', () => {
    for (const options of combos) {
      const e = eligibleRacers({ noDrink: [KIM], lastPayers: [KIM, 'Mr. Thanh'], options });
      expect(e.racers).not.toContain(KIM);
      expect(e.excluded.map((x) => x.name)).not.toContain(KIM);
    }
  });

  it('racers and excluded always cover the pool exactly once', () => {
    for (const options of combos) {
      const e = eligibleRacers({ noDrink, lastPayers: previous, options });
      expect([...e.racers, ...e.excluded.map((x) => x.name)].sort()).toEqual([...POOL].sort());
    }
  });

  it('no-drink exclusion follows its option only', () => {
    expect(eligibleRacers({ noDrink, lastPayers: null, options: combos[0] }).racers).toHaveLength(10);
    const on = eligibleRacers({ noDrink, lastPayers: null, options: combos[1] });
    expect(on.racers).toHaveLength(8);
    expect(on.excluded.every((x) => x.reason === 'no_drink')).toBe(true);
  });

  it('previous payers are excluded only when the last-payers option is on', () => {
    expect(eligibleRacers({ noDrink: [], lastPayers: previous, options: combos[0] }).racers).toHaveLength(10);
    const off = eligibleRacers({ noDrink: [], lastPayers: previous, options: combos[2] });
    expect(off.racers).toHaveLength(8);
    expect(off.excluded.every((x) => x.reason === 'paid_last_round')).toBe(true);
  });

  it('when both reasons apply, the no-drink reason is shown', () => {
    const e = eligibleRacers({ noDrink: ['Mr. Nam'], lastPayers: previous, options: combos[3] });
    expect(e.excluded.find((x) => x.name === 'Mr. Nam')?.reason).toBe('no_drink');
  });

  it('with two or fewer left, the race cannot start (fewer than 2 racers)', () => {
    const nine = POOL.slice(0, 9);
    expect(eligibleRacers({ noDrink: nine, lastPayers: null, options: combos[1] }).racers).toHaveLength(1);
  });
});

describe('replay is deterministic', () => {
  it('the same order and seed always give the same script', () => {
    const order = shuffle(RACERS, cryptoRandomInt);
    expect(buildRaceScript(order, 424242)).toEqual(buildRaceScript(order, 424242));
  });

  it('sorting lanes by finish time gives back the stored finishing order', () => {
    const order = shuffle(RACERS, cryptoRandomInt);
    const script = buildRaceScript(order, 99);
    const byTime = [...script.lanes].sort((a, b) => a.finishMs - b.finishMs).map((l) => l.name);
    expect(byTime).toEqual(order);
    expect(script.lanes.map((l) => l.name)).toEqual(order);
  });

  it('every lane is monotonic, starts at 0 and reaches exactly 1 at its finish', () => {
    const script = buildRaceScript(RACERS, 7);
    for (const lane of script.lanes) {
      expect(progressAt(lane, 0)).toBe(0);
      expect(progressAt(lane, lane.finishMs)).toBe(1);
      let prev = -1;
      for (let t = 0; t <= script.totalMs; t += 50) {
        const p = progressAt(lane, t);
        expect(p).toBeGreaterThanOrEqual(prev);
        prev = p;
      }
    }
  });
});

describe('car colours and numbers', () => {
  it('each racer has a distinct colour and racing number 1–10', async () => {
    const { carColorFor, racingNumbers, CAR_COLORS } = await import('../src/shared/animals');
    const colors = RACERS.map((n) => carColorFor(n));
    expect(new Set(colors).size).toBe(10);
    expect(colors.every((c) => (CAR_COLORS as readonly string[]).includes(c))).toBe(true);
    expect([...racingNumbers(RACERS).values()].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(racingNumbers(RACERS).has(KIM)).toBe(false);
  });
});
