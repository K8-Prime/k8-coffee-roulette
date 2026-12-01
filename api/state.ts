// GET /api/state?deviceId=...&roundId=...  (public, polled every 3 s by every browser)
import { HttpError, loadState } from '../server/service.js';
import { json, serverError } from '../server/http.js';

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  try {
    const url = new URL(request.url);
    const deviceId = url.searchParams.get('deviceId');
    const roundId = url.searchParams.get('roundId');
    const safeDevice = deviceId && deviceId.length >= 8 && deviceId.length <= 100 ? deviceId : null;
    return json(await loadState(safeDevice, roundId));
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    return serverError('state', err);
  }
}
