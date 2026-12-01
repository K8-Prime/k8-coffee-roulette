// Server-side validation. The client never sends prices; any unknown field is rejected.
import { findAddon, findDrink, TUMBLER_DISCOUNT } from '../src/shared/menu.js';
import { PARTICIPANTS } from '../src/shared/participants.js';
import { addonPrice, basePrice, type Overrides } from '../src/shared/pricing.js';
import { linePrice } from '../src/shared/calc.js';
import { MAX_LINES_PER_PERSON, MAX_QTY, MIN_QTY } from '../src/shared/limits.js';
import type { OrderLine, PricedLine, SizeKey } from '../src/shared/types.js';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const LINE_KEYS = ['drinkId', 'size', 'addonIds', 'ownTumbler', 'quantity'];
const SINGLE_CHOICE_GROUPS = new Set(['milk', 'sweet']);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Re-prices an already-validated line with the current price table. */
export function priceLine(line: OrderLine, overrides: Overrides): number {
  const base = basePrice(line.drinkId, line.size, overrides);
  if (base === undefined) throw new Error(`No price for ${line.drinkId} ${line.size}`);
  const addons = line.addonIds.reduce((sum, id) => sum + (addonPrice(id, overrides) ?? 0), 0);
  return linePrice(base, addons, line.ownTumbler, line.quantity, TUMBLER_DISCOUNT);
}

export function validateLine(raw: unknown, overrides: Overrides): Result<PricedLine> {
  if (!isObject(raw)) return { ok: false, error: 'Each line must be an object' };
  for (const key of Object.keys(raw)) {
    if (!LINE_KEYS.includes(key)) {
      return { ok: false, error: `Field "${key}" is not allowed (prices are calculated by the server)` };
    }
  }
  if (typeof raw.drinkId !== 'string') return { ok: false, error: 'drinkId is required' };
  const drink = findDrink(raw.drinkId);
  if (!drink) return { ok: false, error: `Unknown drink "${raw.drinkId}"` };

  if (typeof raw.size !== 'string' || !(raw.size in drink.sizes)) {
    return { ok: false, error: `Invalid size for ${drink.name}` };
  }
  const size = raw.size as SizeKey;

  if (!Array.isArray(raw.addonIds) || raw.addonIds.length > 10 || !raw.addonIds.every((x) => typeof x === 'string')) {
    return { ok: false, error: 'addonIds must be a list of ids' };
  }
  const addonIds = raw.addonIds as string[];
  const seen = new Set<string>();
  const singleGroupsUsed = new Set<string>();
  for (const id of addonIds) {
    const addon = findAddon(id);
    if (!addon) return { ok: false, error: `Unknown add-on "${id}"` };
    if (seen.has(id)) return { ok: false, error: `Duplicate add-on "${id}"` };
    seen.add(id);
    if (SINGLE_CHOICE_GROUPS.has(addon.group)) {
      if (singleGroupsUsed.has(addon.group)) return { ok: false, error: `Only one ${addon.group} option allowed` };
      singleGroupsUsed.add(addon.group);
    }
  }

  if (typeof raw.ownTumbler !== 'boolean') return { ok: false, error: 'ownTumbler must be true or false' };

  if (typeof raw.quantity !== 'number' || !Number.isInteger(raw.quantity) || raw.quantity < MIN_QTY || raw.quantity > MAX_QTY) {
    return { ok: false, error: `Quantity must be a whole number from ${MIN_QTY} to ${MAX_QTY}` };
  }

  const line: OrderLine = { drinkId: drink.id, size, addonIds, ownTumbler: raw.ownTumbler, quantity: raw.quantity };
  return { ok: true, value: { ...line, linePrice: priceLine(line, overrides) } };
}

export interface ValidOrder {
  person: string;
  deviceId: string | null;
  noDrink: boolean;
  lines: PricedLine[];
}

export function validateOrderBody(
  body: unknown,
  overrides: Overrides,
  opts: { requireDevice: boolean },
): Result<ValidOrder> {
  if (!isObject(body)) return { ok: false, error: 'Body must be a JSON object' };
  if (typeof body.person !== 'string' || !(PARTICIPANTS as readonly string[]).includes(body.person)) {
    return { ok: false, error: 'Unknown participant' };
  }
  let deviceId: string | null = null;
  if (body.deviceId !== undefined && body.deviceId !== null) {
    if (typeof body.deviceId !== 'string' || body.deviceId.length < 8 || body.deviceId.length > 100) {
      return { ok: false, error: 'deviceId is invalid' };
    }
    deviceId = body.deviceId;
  } else if (opts.requireDevice) {
    return { ok: false, error: 'deviceId is missing' };
  }
  const noDrink = body.noDrink === true;
  const rawItems = body.items === undefined ? [] : body.items;
  if (!Array.isArray(rawItems)) return { ok: false, error: 'items must be a list' };
  if (rawItems.length > MAX_LINES_PER_PERSON) return { ok: false, error: `At most ${MAX_LINES_PER_PERSON} drinks per order` };
  if (noDrink && rawItems.length > 0) return { ok: false, error: 'Cannot have drinks and "No drink" at the same time' };

  const lines: PricedLine[] = [];
  for (const raw of rawItems) {
    const r = validateLine(raw, overrides);
    if (!r.ok) return r;
    lines.push(r.value);
  }
  return { ok: true, value: { person: body.person, deviceId, noDrink, lines } };
}
