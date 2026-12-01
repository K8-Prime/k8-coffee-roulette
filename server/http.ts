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

/** Error body: the English message stays as `error`; `code` (and `count`) let the browser translate it. */
export interface ErrorBody {
  error: string;
  code?: string;
  count?: number;
}

export function errorBody(err: { message: string; code?: string; count?: number }): ErrorBody {
  const body: ErrorBody = { error: err.message };
  if (err.code) body.code = err.code;
  if (err.count !== undefined) body.count = err.count;
  return body;
}

/** Logs the real error on the server; the browser only gets a friendly message. */
export function serverError(where: string, err: unknown): Response {
  console.error(`[${where}]`, err);
  return json({ error: 'Something went wrong on the server. Please try again.' }, 500);
}
