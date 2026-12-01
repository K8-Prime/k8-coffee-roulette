// Neon Postgres access. Runs only on the server; DATABASE_URL never reaches the browser.
import { neon } from '@neondatabase/serverless';
import { env } from './env.js';
import type { RoundRow, OrderRow } from './view.js';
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
export async function saveSnapshot(roundId: string, rows: { person: string; items: string }[]): Promise<void> {
  for (const r of rows) {
    await sql()`update orders set items = ${r.items}::jsonb where round_id = ${roundId} and person = ${r.person}`;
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
