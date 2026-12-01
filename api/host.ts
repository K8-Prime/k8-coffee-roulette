// POST /api/host  header: X-Host-Pin  body: { action, ... }
import { HttpError, runHostAction } from '../server/service.js';
import { errorBody, json, readJson, serverError } from '../server/http.js';
import { env } from '../server/env.js';
import { isBlocked, recordWrongAttempt } from '../server/rateLimit.js';

export async function POST(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';

  if (isBlocked(ip)) return json({ error: 'Too many wrong PIN attempts. Wait 1 minute and try again.', code: 'RATE_LIMITED' }, 429);

  const expected = env('HOST_PIN');
  if (!expected) return json({ error: 'HOST_PIN is not configured on the server' }, 500);

  const pin = request.headers.get('x-host-pin') ?? '';
  if (pin !== expected) {
    recordWrongAttempt(ip);
    return json({ error: 'Wrong PIN', code: 'WRONG_PIN' }, 401);
  }

  try {
    const body = await readJson(request);
    if (body === undefined) return json({ error: 'Body must be valid JSON' }, 400);
    return json(await runHostAction(body));
  } catch (err) {
    if (err instanceof HttpError) return json(errorBody(err), err.status);
    return serverError('host', err);
  }
}
