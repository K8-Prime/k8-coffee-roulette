import type { RaceScript } from './race.js';
import type { Excluded, RaceOptions } from './eligibility.js';

export type SizeKey = 'S' | 'T' | 'G' | 'V' | 'SOLO' | 'DOPPIO';
export type RoundStatus = 'OPEN' | 'LOCKED' | 'DRAWN';
export type PersonStatus = 'waiting' | 'ordered' | 'nodrink';

export interface OrderLine {
  drinkId: string;
  size: SizeKey;
  addonIds: string[];
  ownTumbler: boolean;
  quantity: number;
}

/** A line as stored/returned by the server (server computes linePrice). */
export interface PricedLine extends OrderLine {
  linePrice: number;
}

export interface PersonView {
  name: string;
  status: PersonStatus;
  lines: PricedLine[];
  subtotal: number;
  updatedAt: string | null;
  /** true when this order was last saved from a different device than the one asking */
  claimedByOther: boolean;
}

export interface BillView {
  total: number;
  kimPays: number;
  remaining: number;
  payer1: number;
  payer2: number;
  surplus: number;
  invariantOk: boolean;
}

export interface RaceView {
  createdAt: string;
  /** Finishing order of the racers only, index 0 = Payer 1, index 1 = Payer 2. */
  finishOrder: string[];
  script: RaceScript;
  /** Option values used when the race started. */
  options: RaceOptions;
  /** Everyone who did not race, with the reason. */
  excluded: Excluded[];
}

export interface RoundView {
  id: string;
  title: string;
  status: RoundStatus;
  createdAt: string;
  lockedAt: string | null;
  drawnAt: string | null;
  payers: [string, string] | null;
  current: boolean;
  people: PersonView[];
  submitted: number;
  total: number;
  bill: BillView;
  overrides: Record<string, number>;
  race: RaceView | null;
  /** Current race options (changeable by the host until the race starts). */
  raceOptions: RaceOptions;
  /** Payers of the most recent earlier round with a race result (for the "exclude last payers" option). */
  previousPayers: [string, string] | null;
}

export interface StateResponse {
  serverTime: string;
  round: RoundView;
  history: { id: string; title: string; status: RoundStatus; createdAt: string; payers: [string, string] | null }[];
}
