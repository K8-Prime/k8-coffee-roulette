// localStorage wrappers. Storage can be blocked (private mode), so every access is guarded.
import type { OrderLine } from '../shared/types';

function read(store: Storage | undefined, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function write(store: Storage | undefined, key: string, value: string | null) {
  try {
    if (value === null) store?.removeItem(key);
    else store?.setItem(key, value);
  } catch {
    /* ignore: storage unavailable */
  }
}

const local = () => (typeof window !== 'undefined' ? window.localStorage : undefined);

export function getDeviceId(): string {
  let id = read(local(), 'k8-device');
  if (!id) {
    id = globalThis.crypto?.randomUUID?.() ?? `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    write(local(), 'k8-device', id);
  }
  return id;
}

export const getMyName = () => read(local(), 'k8-me');
export const setMyName = (name: string | null) => write(local(), 'k8-me', name);

export interface Draft {
  lines: OrderLine[];
  noDrink: boolean;
}
const draftKey = (roundId: string, person: string) => `k8-draft:${roundId}:${person}`;

export function loadDraft(roundId: string, person: string): Draft | null {
  const raw = read(local(), draftKey(roundId, person));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Draft;
    return Array.isArray(parsed.lines) ? parsed : null;
  } catch {
    return null;
  }
}
export function saveDraft(roundId: string, person: string, draft: Draft | null) {
  write(local(), draftKey(roundId, person), draft ? JSON.stringify(draft) : null);
}

const playedKey = (roundId: string, drawnAt: string) => `k8-played:${roundId}:${drawnAt}`;
export const hasPlayed = (roundId: string, drawnAt: string) => read(local(), playedKey(roundId, drawnAt)) === '1';
export const markPlayed = (roundId: string, drawnAt: string) => write(local(), playedKey(roundId, drawnAt), '1');

// The CONFIRMED stamp animates once per device per race; reloads show it without the animation.
const stampedKey = (roundId: string, raceCreatedAt: string) => `k8-stamped:${roundId}:${raceCreatedAt}`;
export const hasStamped = (roundId: string, raceCreatedAt: string) => read(local(), stampedKey(roundId, raceCreatedAt)) === '1';
export const markStamped = (roundId: string, raceCreatedAt: string) => write(local(), stampedKey(roundId, raceCreatedAt), '1');
