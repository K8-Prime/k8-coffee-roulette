// Use-cases shared by the /api handlers. Keeps handlers thin.
import { getCurrentRound, getOrders, getOverrides, getRound, getRace, claimRace, resetRace, getPreviousPayers, setRaceOptions, isUuid, listRounds, saveOrder, saveSnapshot, transition, createRound, defaultTitle, setOverride, deleteOverride, deleteAllOverrides } from './db.js';
import { buildRoundView } from './view.js';
import { validateOrderBody } from './validate.js';
import { buildSnapshots, setRaceOptionsCore, startRaceCore, type RaceStore } from './race.js';
import type { RaceOptions } from '../src/shared/eligibility.js';
import { editablePrices } from '../src/shared/pricing.js';
import type { StateResponse } from '../src/shared/types.js';

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string, public count?: number) {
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
  const [orders, overrides, rounds, race, previous] = await Promise.all([
    getOrders(round.id),
    getOverrides(),
    listRounds(),
    getRace(round.id),
    getPreviousPayers(round.id, round.created_at),
  ]);
  return {
    serverTime: new Date().toISOString(),
    round: buildRoundView(round, orders, overrides, deviceId, round.id === current.id, race, previous),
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
    throw new HttpError(409, 'This round has changed. Reload the page.', 'ROUND_CHANGED');
  }
  if (current.status !== 'OPEN') throw new HttpError(409, 'Orders are locked for this round', 'ORDERS_LOCKED');
  await saveOrder({
    roundId: current.id,
    person: parsed.value.person,
    deviceId: parsed.value.deviceId,
    lines: parsed.value.lines,
    noDrink: parsed.value.noDrink,
  });
  return loadState(parsed.value.deviceId);
}

const raceStore: RaceStore = {
  getCurrentRound,
  getRace,
  getOrders,
  getOverrides,
  getPreviousPayers: (round) => getPreviousPayers(round.id, round.created_at),
  setRaceOptions,
  claimRace,
};

/** Any participant can start the race. Returns the existing race if there is one. */
export async function startRace(body: unknown): Promise<StateResponse> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as { roundId?: unknown; deviceId?: unknown };
  const roundId = typeof b.roundId === 'string' ? b.roundId : null;
  const deviceId = typeof b.deviceId === 'string' ? b.deviceId : null;
  const result = await startRaceCore(raceStore, { roundId });
  if (!result.ok) throw new HttpError(result.status, result.error, result.code, result.count);
  return loadState(deviceId);
}

export type HostAction =
  | { action: 'verify' }
  | { action: 'setOrder'; person: string; noDrink?: boolean; items?: unknown }
  | { action: 'lock' }
  | { action: 'unlock' }
  | { action: 'resetRace' }
  | { action: 'setRaceOptions'; excludeNoDrink: boolean; excludeLastPayers: boolean }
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
      if (current.status === 'DRAWN') throw new HttpError(409, 'Reset the draw before editing orders', 'EDIT_LOCKED');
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
      if (current.status !== 'OPEN') throw new HttpError(409, 'Round is not open', 'ROUND_NOT_OPEN');
      // Snapshot priced lines first; OPEN rounds ignore the snapshot, so a failure here is harmless.
      const overrides = await getOverrides();
      const orders = await getOrders(current.id);
      await saveSnapshot(current.id, buildSnapshots(orders, overrides));
      if (!(await transition(current.id, 'OPEN', 'LOCKED'))) throw new HttpError(409, 'Round is not open', 'ROUND_NOT_OPEN');
      break;
    }

    case 'unlock':
      if (!(await transition(current.id, 'LOCKED', 'OPEN'))) throw new HttpError(409, 'Round is not locked', 'ROUND_NOT_LOCKED');
      break;

    case 'resetRace':
      if (!(await resetRace(current.id))) throw new HttpError(409, 'No race to reset', 'NO_RACE_TO_RESET');
      break;

    case 'setRaceOptions': {
      if (typeof body.excludeNoDrink !== 'boolean' || typeof body.excludeLastPayers !== 'boolean') {
        throw new HttpError(400, 'Race options must be on or off', 'RACE_OPTIONS_INVALID');
      }
      const options: RaceOptions = { excludeNoDrink: body.excludeNoDrink, excludeLastPayers: body.excludeLastPayers };
      const result = await setRaceOptionsCore(raceStore, options);
      if (!result.ok) throw new HttpError(result.status, result.error, result.code);
      break;
    }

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

