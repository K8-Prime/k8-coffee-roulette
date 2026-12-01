// Host PIN brute-force guard: max 5 wrong attempts per minute per IP.
// Note: kept in memory per serverless instance, so it is best-effort (not a global limit).
const WINDOW_MS = 60_000;
const MAX_WRONG = 5;
const wrong = new Map<string, number[]>();

function recent(ip: string, now: number): number[] {
  const list = (wrong.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) wrong.set(ip, list);
  else wrong.delete(ip);
  return list;
}

export function isBlocked(ip: string, now = Date.now()): boolean {
  return recent(ip, now).length >= MAX_WRONG;
}

export function recordWrongAttempt(ip: string, now = Date.now()): void {
  const list = recent(ip, now);
  list.push(now);
  wrong.set(ip, list);
}
