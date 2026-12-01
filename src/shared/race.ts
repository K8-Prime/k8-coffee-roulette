// Animal Race: pure functions shared by the server (builds and stores the script) and the browser (replays it).
// Nothing here is random at replay time: the stored script fully decides the race.
import { POOL } from './participants.js';

/** Racers are everyone except Mr. Kim (he always pays the fixed amount). */
export const RACERS: readonly string[] = POOL;

const BASE_FINISH_MS = 7600;
const RANK_STEP_MS = 130;
const JITTER_MS = 50; // < RANK_STEP_MS, so finish times stay strictly ordered by rank
const TAIL_MS = 400;

export interface RaceLane {
  name: string;
  /** Time after GO (ms) when this racer crosses the finish line. */
  finishMs: number;
  /** Speed-curve exponent: below 1 starts fast, above 1 saves energy for the end. Makes overtakes happen. */
  shape: number;
}

export interface RaceScript {
  seed: number;
  /** Lanes in finishing order: index 0 is the winner. */
  lanes: RaceLane[];
  /** Replay length (ms after GO) once the last racer has crossed the line. */
  totalMs: number;
}

/** Small deterministic PRNG (mulberry32). Same seed, same sequence on every device. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when `order` lists every racer exactly once. */
export function isPermutation(order: readonly string[], pool: readonly string[] = RACERS): boolean {
  if (order.length !== pool.length) return false;
  const set = new Set(order);
  return set.size === pool.length && pool.every((name) => set.has(name));
}

/** A race needs 2 to 10 distinct racers, all of them from the racer pool (never Mr. Kim). */
export function isValidRacerList(order: readonly string[]): boolean {
  if (order.length < 2 || order.length > RACERS.length) return false;
  const set = new Set(order);
  return set.size === order.length && order.every((name) => RACERS.includes(name));
}

/** Builds the race script for a finishing order (2–10 racers). Pure: same inputs always give the same script. */
export function buildRaceScript(order: readonly string[], seed: number): RaceScript {
  if (!isValidRacerList(order)) throw new Error('Race order must list 2 to 10 distinct racers from the pool');
  const rng = mulberry32(seed);
  const lanes: RaceLane[] = order.map((name, rank) => ({
    name,
    finishMs: BASE_FINISH_MS + rank * RANK_STEP_MS + Math.floor(rng() * JITTER_MS),
    shape: 0.6 + rng() * 0.9,
  }));
  const totalMs = Math.max(...lanes.map((l) => l.finishMs)) + TAIL_MS;
  return { seed: seed >>> 0, lanes, totalMs };
}

/** Track progress in [0, 1] for one lane at `elapsedMs` after GO. Monotonic, and exactly 1 at the finish. */
export function progressAt(lane: RaceLane, elapsedMs: number): number {
  const u = Math.min(Math.max(elapsedMs / lane.finishMs, 0), 1);
  return u ** lane.shape;
}
