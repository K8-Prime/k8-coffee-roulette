// Race use-cases. Pure logic over an injectable store, so the rules can be tested without a database.
// The store's claimRace must be atomic (one SQL statement in db.ts): it is the only place a race is created.
import { PARTICIPANTS } from '../src/shared/participants.js';
import { buildRaceScript, type RaceScript } from '../src/shared/race.js';
import { eligibleRacers, MIN_RACERS, type Excluded, type RaceOptions } from '../src/shared/eligibility.js';
import type { Overrides } from '../src/shared/pricing.js';
import type { PricedLine } from '../src/shared/types.js';
import { cryptoRandomInt, shuffle, type RandomInt } from './draw.js';
import { roundRaceOptions, type OrderRow, type RaceRow, type RoundRow } from './view.js';
import { priceLine } from './validate.js';

export interface RaceClaim {
  roundId: string;
  /** Finishing order of the racers only. */
  finishOrder: string[];
  script: RaceScript;
  /** Priced lines per person, written as the round's locked snapshot. */
  snapshots: { person: string; items: PricedLine[] }[];
  options: RaceOptions;
  excluded: Excluded[];
}

export interface RaceStore {
  getCurrentRound(): Promise<RoundRow>;
  getRace(roundId: string): Promise<RaceRow | null>;
  getOrders(roundId: string): Promise<OrderRow[]>;
  getOverrides(): Promise<Overrides>;
  /** Payers of the most recent earlier round with a race result, or null. */
  getPreviousPayers(round: RoundRow): Promise<[string, string] | null>;
  /** Stores new options. False if the round is already DRAWN or has a race. */
  setRaceOptions(roundId: string, options: RaceOptions): Promise<boolean>;
  /** Atomically: locks the round as DRAWN, stores snapshots and the race. False if a race or a DRAWN state already exists. */
  claimRace(claim: RaceClaim): Promise<boolean>;
}

export type StartRaceResult =
  | { ok: true; race: RaceRow; created: boolean }
  | { ok: false; status: number; error: string; code: string; count?: number };

export type OptionsResult = { ok: true } | { ok: false; status: number; error: string; code: string };

/** Priced snapshot of every non-empty order, so later price edits never change a locked bill. */
export function buildSnapshots(orders: OrderRow[], overrides: Overrides): RaceClaim['snapshots'] {
  return orders
    .filter((o) => !o.no_drink)
    .map((o) => {
      const items = (typeof o.items === 'string' ? JSON.parse(o.items) : o.items) as PricedLine[];
      return {
        person: o.person,
        items: items.map(({ linePrice: _old, ...line }) => ({ ...line, linePrice: priceLine(line, overrides) })),
      };
    });
}

/** Number of participants who have submitted (an order row exists only when they have drinks or chose "No drink"). */
export function countSubmitted(orders: OrderRow[]): number {
  const names = new Set(orders.map((o) => o.person));
  return PARTICIPANTS.filter((p) => names.has(p)).length;
}

export async function startRaceCore(
  store: RaceStore,
  opts: { roundId?: string | null; randomInt?: RandomInt } = {},
): Promise<StartRaceResult> {
  const randomInt = opts.randomInt ?? cryptoRandomInt;
  const fail = (status: number, error: string, code: string, count?: number): StartRaceResult => ({ ok: false, status, error, code, count });

  const round = await store.getCurrentRound();
  if (opts.roundId && opts.roundId !== round.id) return fail(409, 'This round has changed. Reload the page.', 'ROUND_CHANGED');

  // A race that already exists is returned as-is: starting twice never re-draws.
  const existing = await store.getRace(round.id);
  if (existing) return { ok: true, race: existing, created: false };

  if (round.status === 'DRAWN') return fail(409, 'This round was drawn before races existed. Start a new round.', 'LEGACY_DRAWN');
  if (round.status !== 'OPEN' && round.status !== 'LOCKED') return fail(409, 'Round is not open', 'ROUND_NOT_OPEN');

  const orders = await store.getOrders(round.id);
  const submitted = countSubmitted(orders);
  if (submitted < PARTICIPANTS.length) {
    const missing = PARTICIPANTS.length - submitted;
    return fail(409, `Waiting for ${missing} more ${missing === 1 ? 'person' : 'people'}`, 'WAITING_PEOPLE', missing);
  }

  // Racers: the pool, minus the optional exclusions. The server decides this list and stores it with the race.
  const options = roundRaceOptions(round);
  const noDrink = orders.filter((o) => o.no_drink).map((o) => o.person);
  const lastPayers = options.excludeLastPayers ? await store.getPreviousPayers(round) : null;
  const { racers, excluded } = eligibleRacers({ noDrink, lastPayers, options });
  if (racers.length < MIN_RACERS) return fail(409, `Need at least ${MIN_RACERS} racers`, 'NEED_RACERS', MIN_RACERS);

  const overrides = await store.getOverrides();
  const finishOrder = shuffle(racers, randomInt);
  const seed = randomInt(0x7fffffff);
  const claim: RaceClaim = {
    roundId: round.id,
    finishOrder,
    script: buildRaceScript(finishOrder, seed),
    snapshots: buildSnapshots(orders, overrides),
    options,
    excluded,
  };

  if (await store.claimRace(claim)) {
    const created = await store.getRace(round.id);
    if (created) return { ok: true, race: created, created: true };
  }
  // Lost the race to another request: return the race that now exists.
  const winner = await store.getRace(round.id);
  if (winner) return { ok: true, race: winner, created: false };
  return fail(409, 'Round changed. Reload the page.', 'ROUND_CHANGED');
}

/** Host: changes the race options. Allowed only before the race starts. */
export async function setRaceOptionsCore(store: RaceStore, options: RaceOptions): Promise<OptionsResult> {
  const fail = (status: number, error: string): OptionsResult => ({ ok: false, status, error, code: 'OPTIONS_LOCKED' });
  const round = await store.getCurrentRound();
  if (round.status === 'DRAWN' || (await store.getRace(round.id))) {
    return fail(409, 'The race options are locked once the race has started');
  }
  if (!(await store.setRaceOptions(round.id, options))) {
    return fail(409, 'The race options are locked once the race has started');
  }
  return { ok: true };
}
