import type { RaceScript } from './race.js';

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
  /** Full finishing order, index 0 = Payer 1, index 1 = Payer 2. */
  finishOrder: string[];
  script: RaceScript;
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
}

export interface StateResponse {
  serverTime: string;
  round: RoundView;
  history: { id: string; title: string; status: RoundStatus; createdAt: string; payers: [string, string] | null }[];
}
