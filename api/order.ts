// POST /api/order  body: { person, deviceId, items: [{drinkId,size,addonIds,ownTumbler,quantity}], noDrink? }
import { HttpError, submitOrder } from '../server/service.js';
import { json, readJson, serverError } from '../server/http.js';

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const body = await readJson(request);
    if (body === undefined) return json({ error: 'Body must be valid JSON' }, 400);
    return json(await submitOrder(body));
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    return serverError('order', err);
  }
}
