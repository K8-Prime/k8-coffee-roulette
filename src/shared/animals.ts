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
export const CAR_COLORS = ['#F5645A', '#262329', '#4FC3F7', '#5ED3A5', '#F5B841', '#8E6CEF', '#F06292', '#1FA4A0', '#C9A77C', '#6B7A8F'] as const;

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
