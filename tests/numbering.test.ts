import { describe, expect, it } from 'vitest';
import { PARTICIPANTS, KIM, POOL } from '../src/shared/participants';
import { racingNumbers, carColorFor, CAR_COLORS } from '../src/shared/animals';
import { eligibleRacers, type RaceOptions } from '../src/shared/eligibility';
import { buildRaceScript, RACERS } from '../src/shared/race';

const combos: RaceOptions[] = [
  { excludeNoDrink: false, excludeLastPayers: false },
  { excludeNoDrink: true, excludeLastPayers: false },
  { excludeNoDrink: false, excludeLastPayers: true },
  { excludeNoDrink: true, excludeLastPayers: true },
];

describe('racing numbers', () => {
  it('are 1..N with no gaps for every exclusion combination', () => {
    const noDrink = ['Mr. Thanh', 'Ms. Cuc'];
    const previous: [string, string] = ['Mr. Nam', 'Mr. Hieu'];
    for (const options of combos) {
      const { racers } = eligibleRacers({ noDrink, lastPayers: previous, options });
      const nums = [...racingNumbers(racers).values()].sort((a, b) => a - b);
      expect(nums).toEqual(Array.from({ length: racers.length }, (_, i) => i + 1));
    }
  });

  it('follow participant order, so numbers close up when others drop out', () => {
    const all = racingNumbers(RACERS);
    const without = racingNumbers(RACERS.filter((n) => n !== 'Mr. Thanh'));
    // Mr. Quang is second in participant order (after Mr. Thanh), so he moves from 2 to 1: no gap is left behind.
    expect(all.get('Mr. Quang')).toBe(2);
    expect(without.get('Mr. Quang')).toBe(1);
    expect(without.has('Mr. Thanh')).toBe(false);
  });

  it('never numbers Mr. Kim, and people not racing get no number', () => {
    const nums = racingNumbers(POOL.slice(0, 4));
    expect(nums.has(KIM)).toBe(false);
    expect(nums.has('Ms. My Linh')).toBe(false);
  });

  it('after a race, the numbers come from the stored racer list (replays match)', () => {
    const racers = eligibleRacers({ noDrink: ['Mr. Quang'], lastPayers: null, options: combos[1] }).racers;
    const script = buildRaceScript(racers, 4242);
    // What a device shows after the race: numbers from the stored lanes.
    const fromStored = racingNumbers(script.lanes.map((l) => l.name));
    expect(fromStored).toEqual(racingNumbers(racers));
    expect([...fromStored.values()].sort((a, b) => a - b)).toEqual(Array.from({ length: racers.length }, (_, i) => i + 1));
  });

  it('car colours stay tied to each person, whatever the racing list', () => {
    expect(new Set(RACERS.map((n) => carColorFor(n))).size).toBe(10);
    expect(CAR_COLORS).toHaveLength(10);
    expect(PARTICIPANTS).toHaveLength(11);
  });
});
