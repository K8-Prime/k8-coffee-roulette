// Small response helpers for the Web-standard Request/Response handlers.
export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function readJson(request: Request): Promise<unknown | undefined> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/** Logs the real error on the server; the browser only gets a friendly message. */
export function serverError(where: string, err: unknown): Response {
  console.error(`[${where}]`, err);
  return json({ error: 'Something went wrong on the server. Please try again.' }, 500);
}
