// POST /api/race  body: { roundId?, deviceId? } — starts the Animal Race once everyone has submitted (or returns the existing one)
import { HttpError, startRace } from '../server/service.js';
import { json, readJson, serverError } from '../server/http.js';

export async function POST(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const body = (await readJson(request)) ?? {};
    return json(await startRace(body));
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    return serverError('race', err);
  }
}
