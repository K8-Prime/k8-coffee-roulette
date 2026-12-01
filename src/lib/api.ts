import type { OrderLine, StateResponse } from '../shared/types';

/** An API failure. `message` is the server's English text; `code` (when present) lets the UI translate it. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public count?: number) {
    super(message);
  }
}

/** English fallback text (used when no translation is available). */
export const friendlyError = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Something went wrong. Please try again.';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { cache: 'no-store', ...init });
  } catch {
    throw new ApiError(0, 'Network problem. Check your connection and tap retry.', 'NETWORK');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string; count?: number };
  if (!res.ok) {
    throw new ApiError(res.status, data.error ?? 'Something went wrong. Please try again.', data.code, data.count);
  }
  return data as T;
}

const JSON_HEADERS = { 'content-type': 'application/json' };

export function fetchState(deviceId: string | null, roundId: string | null): Promise<StateResponse> {
  const params = new URLSearchParams();
  if (deviceId) params.set('deviceId', deviceId);
  if (roundId) params.set('roundId', roundId);
  return request<StateResponse>(`/api/state?${params.toString()}`);
}

export function submitOrder(body: { person: string; deviceId: string; items: OrderLine[]; noDrink: boolean; roundId: string }) {
  // Only the five allowed fields per line are ever sent; the server prices everything.
  const items = body.items.map(({ drinkId, size, addonIds, ownTumbler, quantity }) => ({
    drinkId, size, addonIds, ownTumbler, quantity,
  }));
  return request<StateResponse>('/api/order', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ ...body, items }),
  });
}

export function hostAction(pin: string, body: Record<string, unknown>) {
  return request<StateResponse>('/api/host', {
    method: 'POST',
    headers: { ...JSON_HEADERS, 'x-host-pin': pin },
    body: JSON.stringify(body),
  });
}

/** Starts the race (any participant). The server returns the existing race if one was already started. */
export function startRace(body: { roundId: string; deviceId: string }) {
  return request<StateResponse>('/api/race', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}
