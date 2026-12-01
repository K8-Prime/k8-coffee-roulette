// POST /api/host  header: X-Host-Pin  body: { action, ... }
import { HttpError, runHostAction } from '../server/service';
import { json, readJson, serverError } from '../server/http';
import { env } from '../server/env';
import { isBlocked, recordWrongAttempt } from '../server/rateLimit';

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';

  if (isBlocked(ip)) return json({ error: 'Too many wrong PIN attempts. Wait 1 minute and try again.' }, 429);

  const expected = env('HOST_PIN');
  if (!expected) return json({ error: 'HOST_PIN is not configured on the server' }, 500);

  const pin = request.headers.get('x-host-pin') ?? '';
  if (pin !== expected) {
    recordWrongAttempt(ip);
    return json({ error: 'Wrong PIN' }, 401);
  }

  try {
    const body = await readJson(request);
    if (body === undefined) return json({ error: 'Body must be valid JSON' }, 400);
    return json(await runHostAction(body));
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    return serverError('host', err);
  }
}
