// One fixed, unique animal per participant. Plain emoji, no characters from other games or brands.
import { PARTICIPANTS } from './participants.js';
import { RACERS } from './race.js';

export const ANIMAL_BY_NAME: Record<(typeof PARTICIPANTS)[number], string> = {
  'Mr. Kim': '🦁',
  'Mr. Thanh': '🐯',
  'Mr. Quang': '🐻',
  'Mr. Giang': '🐼',
  'Mr. Nam': '🐨',
  'Mr. Hieu': '🐸',
  'Mr. Thinh': '🦊',
  'Ms. Cuc': '🐰',
  'Ms. Nhung': '🐶',
  'Ms. Kieu Linh': '🐱',
  'Ms. My Linh': '🐵',
};

export function animalFor(name: string): string {
  return (ANIMAL_BY_NAME as Record<string, string>)[name] ?? '🐾';
}

/** Ten distinct, readable car body colours, one per racer (Mr. Kim does not race). */
export const CAR_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#00acc1', '#d81b60', '#6d4c41', '#546e7a'] as const;

/** Stable colour per racer: the position in RACERS decides it. */
export function carColorFor(name: string): string {
  const i = RACERS.indexOf(name);
  return i >= 0 ? CAR_COLORS[i] : '#9e9e9e';
}

/** Racing number 1–10 for each racer, shown on the car's side. 0 for Mr. Kim. */
export function raceNumberFor(name: string): number {
  const i = RACERS.indexOf(name);
  return i >= 0 ? i + 1 : 0;
}
