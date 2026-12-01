// Race use-cases. Pure logic over an injectable store, so the rules can be tested without a database.
// The store's claimRace must be atomic (one SQL statement in db.ts): it is the only place a race is created.
import { PARTICIPANTS } from '../src/shared/participants.js';
import { RACERS, buildRaceScript, type RaceScript } from '../src/shared/race.js';
import type { Overrides } from '../src/shared/pricing.js';
import type { PricedLine } from '../src/shared/types.js';
import { cryptoRandomInt, shuffle, type RandomInt } from './draw.js';
import type { OrderRow, RaceRow, RoundRow } from './view.js';
import { priceLine } from './validate.js';

export interface RaceClaim {
  roundId: string;
  finishOrder: string[];
  script: RaceScript;
  /** Priced lines per person, written as the round's locked snapshot. */
  snapshots: { person: string; items: PricedLine[] }[];
}

export interface RaceStore {
  getCurrentRound(): Promise<RoundRow>;
  getRace(roundId: string): Promise<RaceRow | null>;
  getOrders(roundId: string): Promise<OrderRow[]>;
  getOverrides(): Promise<Overrides>;
  /** Atomically: locks the round as DRAWN, stores snapshots and the race. False if a race or a DRAWN state already exists. */
  claimRace(claim: RaceClaim): Promise<boolean>;
}

export type StartRaceResult =
  | { ok: true; race: RaceRow; created: boolean }
  | { ok: false; status: number; error: string };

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
  const fail = (status: number, error: string): StartRaceResult => ({ ok: false, status, error });

  const round = await store.getCurrentRound();
  if (opts.roundId && opts.roundId !== round.id) return fail(409, 'This round has changed. Reload the page.');

  // A race that already exists is returned as-is: starting twice never re-draws.
  const existing = await store.getRace(round.id);
  if (existing) return { ok: true, race: existing, created: false };

  if (round.status === 'DRAWN') return fail(409, 'This round was drawn before races existed. Start a new round.');
  if (round.status !== 'OPEN' && round.status !== 'LOCKED') return fail(409, 'Round is not open');

  const orders = await store.getOrders(round.id);
  const submitted = countSubmitted(orders);
  if (submitted < PARTICIPANTS.length) {
    const missing = PARTICIPANTS.length - submitted;
    return fail(409, `Waiting for ${missing} more ${missing === 1 ? 'person' : 'people'}`);
  }

  const overrides = await store.getOverrides();
  const finishOrder = shuffle(RACERS, randomInt);
  const seed = randomInt(0x7fffffff);
  const claim: RaceClaim = {
    roundId: round.id,
    finishOrder,
    script: buildRaceScript(finishOrder, seed),
    snapshots: buildSnapshots(orders, overrides),
  };

  if (await store.claimRace(claim)) {
    const created = await store.getRace(round.id);
    if (created) return { ok: true, race: created, created: true };
  }
  // Lost the race to another request: return the race that now exists.
  const winner = await store.getRace(round.id);
  if (winner) return { ok: true, race: winner, created: false };
  return fail(409, 'Round changed. Reload the page.');
}
