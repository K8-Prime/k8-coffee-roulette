// Who races: the 10 non-Kim participants, minus the optional exclusions. Pure, shared by server and browser.
import { RACERS } from './race.js';

export interface RaceOptions {
  /** Exclude people marked "No drink". Default: on. */
  excludeNoDrink: boolean;
  /** Exclude the two payers of the most recent earlier round that has a race result. Default: off. */
  excludeLastPayers: boolean;
}

export const DEFAULT_RACE_OPTIONS: RaceOptions = { excludeNoDrink: true, excludeLastPayers: false };

export type ExcludeReason = 'no_drink' | 'paid_last_round';

export interface Excluded {
  name: string;
  reason: ExcludeReason;
}

export interface Eligibility {
  /** Racers in pool order (the server shuffles them into a finishing order). */
  racers: string[];
  /** Everyone not racing, with the reason. Mr. Kim is never listed here or in racers. */
  excluded: Excluded[];
}

export interface EligibilityInput {
  noDrink: readonly string[];
  /** Payers of the most recent earlier round with a race result, or null if there is none. */
  lastPayers: readonly string[] | null;
  options: RaceOptions;
}

/** Each pool member is either racing or excluded. A no-drink exclusion takes precedence over the last-payers one. */
export function eligibleRacers(input: EligibilityInput): Eligibility {
  const racers: string[] = [];
  const excluded: Excluded[] = [];
  for (const name of RACERS) {
    if (input.options.excludeNoDrink && input.noDrink.includes(name)) {
      excluded.push({ name, reason: 'no_drink' });
    } else if (input.options.excludeLastPayers && input.lastPayers?.includes(name)) {
      excluded.push({ name, reason: 'paid_last_round' });
    } else {
      racers.push(name);
    }
  }
  return { racers, excluded };
}

/** A race can only start with at least two racers. */
export const MIN_RACERS = 2;
