// Mini-game draw. Uniform random integers via Web Crypto (rejection sampling, no modulo bias).
import { POOL } from '../src/shared/participants.js';

export type RandomInt = (n: number) => number;

export function cryptoRandomInt(n: number): number {
  if (!Number.isInteger(n) || n < 1) throw new Error('n must be a positive integer');
  const range = 0x100000000;
  const limit = range - (range % n);
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

/** Picks 2 distinct names from the pool (Mr. Kim is never in the pool). */
export function pickTwoPayers(pool: readonly string[] = POOL, randomInt: RandomInt = cryptoRandomInt): [string, string] {
  if (pool.length < 2) throw new Error('Need at least 2 people in the pool');
  const remaining = [...pool];
  const first = remaining.splice(randomInt(remaining.length), 1)[0];
  const second = remaining[randomInt(remaining.length)];
  return [first, second];
}
