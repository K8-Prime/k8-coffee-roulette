import { describe, expect, it } from 'vitest';
import { computeSplit } from '../src/shared/calc';
import { buildReceipt, buildReceiptText } from '../src/shared/receipt';
import type { RoundView } from '../src/shared/types';

const roundWith = (total: number, drawn = false): RoundView =>
  ({
    id: 'r1',
    title: 'Test run',
    status: drawn ? 'DRAWN' : 'LOCKED',
    createdAt: '2026-12-01T00:00:00Z',
    lockedAt: null,
    drawnAt: null,
    payers: drawn ? ['Mr. Thanh', 'Mr. Nam'] : null,
    current: true,
    people: [],
    submitted: 3,
    total,
    bill: { ...computeSplit(total), payer1: 0, payer2: 0 },
    overrides: {},
    race: null,
    raceOptions: { excludeNoDrink: true, excludeLastPayers: false },
    previousPayers: null,
  }) as RoundView;

const textOf = (round: RoundView) => buildReceiptText(buildReceipt(round));

describe('surplus below 500,000', () => {
  it('total 485,000 gives payers 0 + 0 and surplus 15,000', () => {
    const s = computeSplit(485000);
    expect(s.payer1).toBe(0);
    expect(s.payer2).toBe(0);
    expect(s.surplus).toBe(15000);
    expect(s.invariantOk).toBe(true);
  });

  it('no surplus at or above 500,000', () => {
    expect(computeSplit(500000).surplus).toBe(0);
    expect(computeSplit(600000).surplus).toBe(0);
  });
});

describe('copy text (receipt)', () => {
  it('includes the surplus line when total is below 500,000', () => {
    const text = textOf(roundWith(485000));
    expect(text).toContain('Surplus from Mr. Kim: 15.000 VND');
    expect(text).toContain('PAYERS: TO BE DECIDED BY ANIMAL RACE');
  });

  it('has no surplus line at or above 500,000', () => {
    expect(textOf(roundWith(600000))).not.toContain('Surplus');
  });

  it('lists the payers after the draw and keeps the surplus line', () => {
    const text = textOf(roundWith(485000, true));
    expect(text).toContain('Payer 1: Mr. Thanh – 0 VND');
    expect(text).toContain('Payer 2: Mr. Nam – 0 VND');
    expect(text).toContain('Surplus from Mr. Kim: 15.000 VND');
  });
});
