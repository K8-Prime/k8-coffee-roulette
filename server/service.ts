// Use-cases shared by the /api handlers. Keeps handlers thin.
import { getCurrentRound, getOrders, getOverrides, getRound, isUuid, listRounds, saveOrder, saveSnapshot, transition, createRound, defaultTitle, setOverride, deleteOverride, deleteAllOverrides } from './db.js';
import { buildRoundView } from './view.js';
import { priceLine, validateOrderBody } from './validate.js';
import { pickTwoPayers } from './draw.js';
import { editablePrices } from '../src/shared/pricing.js';
import type { StateResponse, PricedLine } from '../src/shared/types.js';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function loadState(deviceId: string | null, roundId?: string | null): Promise<StateResponse> {
  const current = await getCurrentRound();
  let round = current;
  if (roundId && roundId !== current.id) {
    if (!isUuid(roundId)) throw new HttpError(400, 'Invalid round id');
    const found = await getRound(roundId);
    if (!found) throw new HttpError(404, 'Round not found');
    round = found;
  }
  const [orders, overrides, rounds] = await Promise.all([getOrders(round.id), getOverrides(), listRounds()]);
  return {
    serverTime: new Date().toISOString(),
    round: buildRoundView(round, orders, overrides, deviceId, round.id === current.id),
    history: rounds.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      createdAt: r.created_at,
      payers: r.status === 'DRAWN' && r.payer1 && r.payer2 ? [r.payer1, r.payer2] : null,
    })),
  };
}

export async function submitOrder(body: unknown): Promise<StateResponse> {
  const overrides = await getOverrides();
  const parsed = validateOrderBody(body, overrides, { requireDevice: true });
  if (!parsed.ok) throw new HttpError(400, parsed.error);
  const current = await getCurrentRound();
  const requestedRound = (body as { roundId?: unknown }).roundId;
  if (requestedRound !== undefined && requestedRound !== current.id) {
    throw new HttpError(409, 'This round has changed. Reload the page.');
  }
  if (current.status !== 'OPEN') throw new HttpError(409, 'Orders are locked for this round');
  await saveOrder({
    roundId: current.id,
    person: parsed.value.person,
    deviceId: parsed.value.deviceId,
    lines: parsed.value.lines,
    noDrink: parsed.value.noDrink,
  });
  return loadState(parsed.value.deviceId);
}

export type HostAction =
  | { action: 'verify' }
  | { action: 'setOrder'; person: string; noDrink?: boolean; items?: unknown }
  | { action: 'lock' }
  | { action: 'unlock' }
  | { action: 'draw' }
  | { action: 'resetDraw' }
  | { action: 'setPrice'; key: string; price: number | null }
  | { action: 'resetPrices' }
  | { action: 'newRound'; title?: string };

const priceKeys = new Set(editablePrices().map((p) => p.key));

export async function runHostAction(input: unknown): Promise<StateResponse> {
  if (typeof input !== 'object' || input === null || typeof (input as { action?: unknown }).action !== 'string') {
    throw new HttpError(400, 'Missing action');
  }
  const body = input as Record<string, unknown> & { action: string };
  const current = await getCurrentRound();

  switch (body.action) {
    case 'verify':
      break;

    case 'setOrder': {
      if (current.status === 'DRAWN') throw new HttpError(409, 'Reset the draw before editing orders');
      const overrides = await getOverrides();
      const parsed = validateOrderBody(
        { person: body.person, noDrink: body.noDrink === true, items: body.items ?? [] },
        overrides,
        { requireDevice: false },
      );
      if (!parsed.ok) throw new HttpError(400, parsed.error);
      await saveOrder({
        roundId: current.id,
        person: parsed.value.person,
        deviceId: null, // keep the device that placed the order
        lines: parsed.value.lines,
        noDrink: parsed.value.noDrink,
      });
      break;
    }

    case 'lock': {
      if (current.status !== 'OPEN') throw new HttpError(409, 'Round is not open');
      // Snapshot priced lines first; OPEN rounds ignore the snapshot, so a failure here is harmless.
      const overrides = await getOverrides();
      const orders = await getOrders(current.id);
      const snapshots = orders
        .filter((o) => !o.no_drink)
        .map((o) => {
          const items = (typeof o.items === 'string' ? JSON.parse(o.items) : o.items) as PricedLine[];
          const priced = items.map(({ linePrice: _old, ...line }) => ({ ...line, linePrice: priceLine(line, overrides) }));
          return { person: o.person, items: JSON.stringify(priced) };
        });
      await saveSnapshot(current.id, snapshots);
      if (!(await transition(current.id, 'OPEN', 'LOCKED'))) throw new HttpError(409, 'Round is not open');
      break;
    }

    case 'unlock':
      if (!(await transition(current.id, 'LOCKED', 'OPEN'))) throw new HttpError(409, 'Round is not locked');
      break;

    case 'draw': {
      if (current.status !== 'LOCKED') throw new HttpError(409, 'Lock the round before drawing');
      const [p1, p2] = pickTwoPayers();
      if (!(await transition(current.id, 'LOCKED', 'DRAWN', { payer1: p1, payer2: p2 }))) {
        throw new HttpError(409, 'Round is not locked');
      }
      break;
    }

    case 'resetDraw':
      if (!(await transition(current.id, 'DRAWN', 'LOCKED'))) throw new HttpError(409, 'No draw to reset');
      break;

    case 'setPrice': {
      if (typeof body.key !== 'string' || !priceKeys.has(body.key)) throw new HttpError(400, 'Unknown price');
      if (body.price === null) {
        await deleteOverride(body.key);
      } else {
        if (typeof body.price !== 'number' || !Number.isInteger(body.price) || body.price < 0 || body.price > 10_000_000) {
          throw new HttpError(400, 'Price must be a whole VND amount');
        }
        await setOverride(body.key, body.price);
      }
      break;
    }

    case 'resetPrices':
      await deleteAllOverrides();
      break;

    case 'newRound': {
      const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 80) : defaultTitle();
      await createRound(title);
      break;
    }

    default:
      throw new HttpError(400, 'Unknown action');
  }
  return loadState(null);
}

