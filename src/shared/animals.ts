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

/** Ten distinct car body colours for the light theme (navy, sky, teal, mint, amber, violet, slate, steel, sand, rose). */
export const CAR_COLORS = ['#1F3F66', '#66AEDC', '#1FA4A0', '#6FD6A8', '#E8A33D', '#8E6CEF', '#5E6E82', '#3E7FC4', '#C9A77C', '#E07A9A'] as const;

/** Stable colour per person: the position in RACERS decides it, so it never changes with exclusions. */
export function carColorFor(name: string): string {
  const i = RACERS.indexOf(name);
  return i >= 0 ? CAR_COLORS[i] : '#9e9e9e';
}

/**
 * Racing numbers for a racer list: 1..N in participant order, no gaps, whatever the exclusions.
 * Anyone not in the list gets no number (use the result as `numbers.get(name)`).
 */
export function racingNumbers(racers: readonly string[]): Map<string, number> {
  const ordered = PARTICIPANTS.filter((p) => racers.includes(p));
  return new Map(ordered.map((name, i) => [name, i + 1]));
}
