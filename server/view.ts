// Builds the public round view (what every browser sees). Pure: no database calls.
import { PARTICIPANTS } from '../src/shared/participants.js';
import { computeSplit } from '../src/shared/calc.js';
import type { Overrides } from '../src/shared/pricing.js';
import type { PersonStatus, PersonView, PricedLine, RoundStatus, RoundView, OrderLine } from '../src/shared/types.js';
import type { RaceScript } from '../src/shared/race.js';
import { DEFAULT_RACE_OPTIONS, type Excluded, type RaceOptions } from '../src/shared/eligibility.js';
import { priceLine } from './validate.js';

export interface RoundRow {
  id: string;
  title: string;
  status: RoundStatus;
  created_at: string;
  locked_at: string | null;
  drawn_at: string | null;
  payer1: string | null;
  payer2: string | null;
  /** Race options (columns added later; missing means the default). */
  exclude_no_drink?: boolean;
  exclude_last_payers?: boolean;
}

export interface OrderRow {
  person: string;
  device_id: string | null;
  items: unknown;
  no_drink: boolean;
  updated_at: string;
}

const asLines = (items: unknown): PricedLine[] => {
  const parsed = typeof items === 'string' ? JSON.parse(items) : items;
  return Array.isArray(parsed) ? (parsed as PricedLine[]) : [];
};

export interface RaceRow {
  round_id: string;
  finish_order: string[];
  script: RaceScript;
  options: RaceOptions;
  excluded: Excluded[];
  created_at: string;
}

export const roundRaceOptions = (round: RoundRow): RaceOptions => ({
  excludeNoDrink: round.exclude_no_drink ?? DEFAULT_RACE_OPTIONS.excludeNoDrink,
  excludeLastPayers: round.exclude_last_payers ?? DEFAULT_RACE_OPTIONS.excludeLastPayers,
});

export function buildRoundView(
  round: RoundRow,
  orders: OrderRow[],
  overrides: Overrides,
  viewerDeviceId: string | null,
  current: boolean,
  race: RaceRow | null = null,
  previousPayers: [string, string] | null = null,
): RoundView {
  const byPerson = new Map(orders.map((o) => [o.person, o]));
  // After LOCKED, bills use the snapshot stored in items so later price edits do not change them.
  const useSnapshot = round.status !== 'OPEN';

  const people: PersonView[] = PARTICIPANTS.map((name) => {
    const row = byPerson.get(name);
    if (!row) {
      return { name, status: 'waiting' as PersonStatus, lines: [], subtotal: 0, updatedAt: null, claimedByOther: false };
    }
    const lines: PricedLine[] = row.no_drink
      ? []
      : asLines(row.items).map((l) => {
          const { linePrice: stored, ...rest } = l as PricedLine;
          const order: OrderLine = rest;
          const price = useSnapshot && typeof stored === 'number' ? stored : priceLine(order, overrides);
          return { ...order, linePrice: price };
        });
    const subtotal = lines.reduce((s, l) => s + l.linePrice, 0);
    return {
      name,
      status: row.no_drink ? 'nodrink' : 'ordered',
      lines,
      subtotal,
      updatedAt: row.updated_at,
      claimedByOther: !!row.device_id && row.device_id !== 'host' && row.device_id !== viewerDeviceId,
    };
  });

  const total = people.reduce((s, p) => s + p.subtotal, 0);
  const bill = computeSplit(total);
  const payers: [string, string] | null =
    round.status === 'DRAWN' && round.payer1 && round.payer2 ? [round.payer1, round.payer2] : null;

  return {
    id: round.id,
    title: round.title,
    status: round.status,
    createdAt: round.created_at,
    lockedAt: round.locked_at,
    drawnAt: round.drawn_at,
    payers,
    current,
    people,
    submitted: people.filter((p) => p.status !== 'waiting').length,
    total,
    bill: { ...bill, payer1: payers ? bill.payer1 : 0, payer2: payers ? bill.payer2 : 0 },
    overrides,
    race: race
      ? { createdAt: race.created_at, finishOrder: race.finish_order, script: race.script, options: race.options, excluded: race.excluded }
      : null,
    raceOptions: roundRaceOptions(round),
    previousPayers,
  };
}
