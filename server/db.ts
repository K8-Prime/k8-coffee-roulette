// Neon Postgres access. Runs only on the server; DATABASE_URL never reaches the browser.
import { neon } from '@neondatabase/serverless';
import { env } from './env.js';
import type { RoundRow, OrderRow, RaceRow } from './view.js';
import type { RaceScript } from '../src/shared/race.js';
import type { Excluded, RaceOptions } from '../src/shared/eligibility.js';
import type { RaceClaim } from './race.js';
import type { Overrides } from '../src/shared/pricing.js';
import type { OrderLine, PricedLine } from '../src/shared/types.js';

type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<Record<string, unknown>[]>;

let cached: Sql | null = null;
function sql(): Sql {
  if (cached) return cached;
  const url = env('DATABASE_URL');
  if (!url) throw new Error('DATABASE_URL is not configured');
  cached = neon(url) as unknown as Sql;
  return cached;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);

export async function getCurrentRound(): Promise<RoundRow> {
  const rows = (await sql()`select * from rounds order by created_at desc limit 1`) as unknown as RoundRow[];
  if (rows.length) return rows[0];
  return createRound(defaultTitle());
}

export function defaultTitle(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `Coffee run ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export async function getRound(id: string): Promise<RoundRow | null> {
  const rows = (await sql()`select * from rounds where id = ${id}`) as unknown as RoundRow[];
  return rows[0] ?? null;
}

export async function listRounds() {
  return (await sql()`select id, title, status, created_at, payer1, payer2 from rounds order by created_at desc limit 50`) as {
    id: string; title: string; status: 'OPEN' | 'LOCKED' | 'DRAWN'; created_at: string; payer1: string | null; payer2: string | null;
  }[];
}

export async function createRound(title: string): Promise<RoundRow> {
  const rows = (await sql()`
    insert into rounds (title, status) values (${title}, 'OPEN') returning *`) as unknown as RoundRow[];
  return rows[0];
}

export async function getOrders(roundId: string): Promise<OrderRow[]> {
  return (await sql()`
    select person, device_id, items, no_drink, updated_at from orders where round_id = ${roundId}`) as unknown as OrderRow[];
}

export async function getOverrides(): Promise<Overrides> {
  const rows = (await sql()`select key, price from price_overrides`) as { key: string; price: number }[];
  return Object.fromEntries(rows.map((r) => [r.key, Number(r.price)]));
}

/** Saves a person's order. Empty items and no "No drink" flag removes the order. */
export async function saveOrder(args: {
  roundId: string; person: string; deviceId: string | null; lines: PricedLine[] | OrderLine[]; noDrink: boolean;
}): Promise<void> {
  const { roundId, person, deviceId, lines, noDrink } = args;
  if (!noDrink && lines.length === 0) {
    await sql()`delete from orders where round_id = ${roundId} and person = ${person}`;
    return;
  }
  const items = JSON.stringify(noDrink ? [] : lines);
  await sql()`
    insert into orders (round_id, person, device_id, items, no_drink, updated_at)
    values (${roundId}, ${person}, ${deviceId ?? 'host'}, ${items}::jsonb, ${noDrink}, now())
    on conflict (round_id, person) do update set
      items = excluded.items,
      no_drink = excluded.no_drink,
      updated_at = now(),
      device_id = coalesce(${deviceId}, orders.device_id)`;
}

/** Writes priced snapshots into every order of a round (used when locking). */
export async function saveSnapshot(roundId: string, rows: { person: string; items: PricedLine[] }[]): Promise<void> {
  for (const r of rows) {
    const items = JSON.stringify(r.items);
    await sql()`update orders set items = ${items}::jsonb where round_id = ${roundId} and person = ${r.person}`;
  }
}

export async function transition(
  roundId: string,
  from: 'OPEN' | 'LOCKED' | 'DRAWN',
  to: 'OPEN' | 'LOCKED' | 'DRAWN',
  extra: { payer1?: string; payer2?: string } = {},
): Promise<boolean> {
  let rows: unknown[];
  if (to === 'LOCKED') {
    // Coming from DRAWN (reset draw) clears payers but keeps the original lock time.
    rows = await sql()`update rounds set status = 'LOCKED', locked_at = coalesce(locked_at, now()),
      payer1 = null, payer2 = null, drawn_at = null where id = ${roundId} and status = ${from} returning id`;
  } else if (to === 'DRAWN') {
    rows = await sql()`update rounds set status = 'DRAWN', payer1 = ${extra.payer1 ?? null}, payer2 = ${extra.payer2 ?? null},
      drawn_at = now() where id = ${roundId} and status = ${from} returning id`;
  } else {
    rows = await sql()`update rounds set status = 'OPEN', locked_at = null, payer1 = null, payer2 = null, drawn_at = null
      where id = ${roundId} and status = ${from} returning id`;
  }
  return rows.length > 0;
}

export async function setOverride(key: string, price: number): Promise<void> {
  await sql()`insert into price_overrides (key, price) values (${key}, ${price})
    on conflict (key) do update set price = excluded.price`;
}

export async function deleteOverride(key: string): Promise<void> {
  await sql()`delete from price_overrides where key = ${key}`;
}

export async function deleteAllOverrides(): Promise<void> {
  await sql()`delete from price_overrides`;
}

const asJson = <T>(value: unknown): T => (typeof value === 'string' ? JSON.parse(value) : value) as T;

export async function getRace(roundId: string): Promise<RaceRow | null> {
  const rows = (await sql()`select round_id, finish_order, script, options, excluded, created_at from races where round_id = ${roundId}`) as {
    round_id: string; finish_order: unknown; script: unknown; options: unknown; excluded: unknown; created_at: unknown;
  }[];
  const r = rows[0];
  if (!r) return null;
  return {
    round_id: r.round_id,
    finish_order: asJson<string[]>(r.finish_order),
    script: asJson<RaceScript>(r.script),
    options: asJson<RaceOptions>(r.options),
    excluded: asJson<Excluded[]>(r.excluded),
    created_at: String(r.created_at),
  };
}

/** Payers of the most recent round (other than this one) created before it that has a race result. */
export async function getPreviousPayers(roundId: string, createdAt: string): Promise<[string, string] | null> {
  const rows = (await sql()`
    select payer1, payer2 from rounds
    where payer1 is not null and payer2 is not null and id <> ${roundId} and created_at < ${createdAt}
    order by created_at desc limit 1`) as { payer1: string; payer2: string }[];
  return rows[0] ? [rows[0].payer1, rows[0].payer2] : null;
}

/** Host: changes the race options. Refused (returns false) once the round is DRAWN or a race exists. */
export async function setRaceOptions(roundId: string, options: RaceOptions): Promise<boolean> {
  const rows = await sql()`
    update rounds set exclude_no_drink = ${options.excludeNoDrink}, exclude_last_payers = ${options.excludeLastPayers}
    where id = ${roundId} and status <> 'DRAWN' and not exists (select 1 from races where round_id = ${roundId})
    returning id`;
  return rows.length > 0;
}

/**
 * One SQL statement, so it is atomic: the round becomes DRAWN, the snapshots are written and the race is stored,
 * or nothing changes. A second concurrent start finds the round already DRAWN and inserts nothing.
 */
export async function claimRace(claim: RaceClaim): Promise<boolean> {
  const [p1, p2] = claim.finishOrder;
  const finish = JSON.stringify(claim.finishOrder);
  const script = JSON.stringify(claim.script);
  const snaps = JSON.stringify(claim.snapshots);
  const options = JSON.stringify(claim.options);
  const excluded = JSON.stringify(claim.excluded);
  const rows = await sql()`
    with claimed as (
      update rounds set status = 'DRAWN', locked_at = coalesce(locked_at, now()), drawn_at = now(),
        payer1 = ${p1}, payer2 = ${p2}
      where id = ${claim.roundId} and status in ('OPEN', 'LOCKED')
        and not exists (select 1 from races where round_id = ${claim.roundId})
      returning id
    ),
    snap as (
      update orders o set items = s.items
      from jsonb_to_recordset(${snaps}::jsonb) as s(person text, items jsonb)
      where o.round_id = ${claim.roundId} and o.person = s.person
        and exists (select 1 from claimed)
      returning o.id
    ),
    ins as (
      insert into races (round_id, finish_order, script, options, excluded)
      select id, ${finish}::jsonb, ${script}::jsonb, ${options}::jsonb, ${excluded}::jsonb from claimed
      returning round_id
    )
    select round_id from ins`;
  return rows.length > 0;
}

/** Host: removes the race and sends the round back to LOCKED (also clears legacy draws). */
export async function resetRace(roundId: string): Promise<boolean> {
  const rows = await sql()`
    with removed as (delete from races where round_id = ${roundId} returning round_id),
    reset as (update rounds set status = 'LOCKED', payer1 = null, payer2 = null, drawn_at = null
      where id = ${roundId} and status = 'DRAWN' returning id)
    select id from reset`;
  return rows.length > 0;
}
