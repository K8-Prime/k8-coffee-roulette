// One fixed, unique animal per participant. Plain emoji, no characters from other games or brands.
import { PARTICIPANTS } from './participants.js';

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
