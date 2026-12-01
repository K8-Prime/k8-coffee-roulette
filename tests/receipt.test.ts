import { describe, expect, it } from 'vitest';
import { PARTICIPANTS } from '../src/shared/participants';
import { computeSplit, formatVND } from '../src/shared/calc';
import { barcodeBars, buildReceipt, buildReceiptText } from '../src/shared/receipt';
import type { PersonView, PricedLine, RoundView } from '../src/shared/types';

const ln = (drinkId: string, size: PricedLine['size'], addonIds: string[], ownTumbler: boolean, quantity: number, linePrice: number): PricedLine =>
  ({ drinkId, size, addonIds, ownTumbler, quantity, linePrice });

/** A round where each named person has the given lines (or none). Totals come from the lines, like the server. */
function roundFor(byName: Record<string, PricedLine[] | 'nodrink'>, opts: { drawn?: boolean } = {}): RoundView {
  const people: PersonView[] = PARTICIPANTS.map((name) => {
    const v = byName[name];
    const lines = Array.isArray(v) ? v : [];
    const subtotal = lines.reduce((s, l) => s + l.linePrice, 0);
    const status: PersonView['status'] = v === 'nodrink' ? 'nodrink' : Array.isArray(v) ? 'ordered' : 'waiting';
    return { name, status, lines, subtotal, updatedAt: null, claimedByOther: false };
  });
  const total = people.reduce((s, p) => s + p.subtotal, 0);
  const submitted = people.filter((p) => p.status !== 'waiting').length;
  return {
    id: '9c2b7d44-f1bf-44d2-9458-935f65f0b342',
    title: 'Coffee run 01/12/2026',
    status: opts.drawn ? 'DRAWN' : 'LOCKED',
    createdAt: '2026-12-01T02:21:00Z', // 09:21 in Hanoi
    lockedAt: null,
    drawnAt: null,
    payers: opts.drawn ? ['Mr. Thanh', 'Mr. Nam'] : null,
    current: true,
    people,
    submitted,
    total,
    bill: { ...computeSplit(total), payer1: 0, payer2: 0 },
    overrides: {},
    race: opts.drawn
      ? { createdAt: '2026-12-01T02:30:00Z', finishOrder: ['Mr. Thanh', 'Mr. Nam'], script: { seed: 1, lanes: [], totalMs: 0 } }
      : null,
  } as RoundView;
}

// Total 1.185.000: three lines for Mr. Thanh (2 + 3 + 10 drinks), nothing from the others.
const BIG: Record<string, PricedLine[] | 'nodrink'> = {
  'Mr. Thanh': [
    ln('caffe-mocha', 'V', ['milk-almond'], false, 2, 210000), // unit 105.000
    ln('cappuccino', 'G', [], true, 3, 225000), // unit 75.000 (own tumbler)
    ln('caffe-americano', 'G', [], false, 10, 750000), // unit 75.000
  ],
  'Mr. Nam': 'nodrink',
};

describe('receipt data builder', () => {
  it('lists unit prices, amounts and subtotals that match the stored lines', () => {
    const r = buildReceipt(roundFor(BIG));
    const thanh = r.people.find((p) => p.name === 'Mr. Thanh')!;
    expect(thanh.lines[0]).toMatchObject({ qty: 2, unit: 105000, amount: 210000, title: 'Caffè Mocha (Venti)' });
    expect(thanh.lines[0].detail).toBe('Almondmilk');
    expect(thanh.lines[1]).toMatchObject({ qty: 3, unit: 75000, amount: 225000 });
    expect(thanh.lines[1].detail).toContain('Own tumbler -10.000');
    expect(thanh.subtotal).toBe(1185000);
    expect(r.itemCount).toBe(15);
  });

  it('total 1.185.000 gives Mr. Kim 500.000 and two payers of 342.500 each', () => {
    const r = buildReceipt(roundFor(BIG, { drawn: true }));
    expect(r.total).toBe(1185000);
    expect(r.kimAmount).toBe(500000);
    expect(r.split.payer1).toBe(342500);
    expect(r.split.payer2).toBe(342500);
    expect(r.split.surplus).toBe(0);
    expect(r.checkOk).toBe(true);
    expect(r.checkText).toBe('500.000 + 342.500 + 342.500 = 1.185.000 VND');
    expect(r.payers).toEqual(['Mr. Thanh', 'Mr. Nam']);
  });

  it('surplus case 485.000 gives surplus 15.000 and zero payers', () => {
    const r = buildReceipt(roundFor({ 'Mr. Thanh': [ln('cappuccino', 'G', [], false, 1, 485000)] }, { drawn: true }));
    expect(r.split.surplus).toBe(15000);
    expect(r.split.payer1).toBe(0);
    expect(r.split.payer2).toBe(0);
    expect(r.checkOk).toBe(true);
  });

  it('before the race there are no payers and no race date', () => {
    const r = buildReceipt(roundFor(BIG));
    expect(r.payers).toBeNull();
    expect(r.raceDateText).toBeNull();
  });

  it('shows Hanoi time and no-drink and waiting people in participant order', () => {
    const r = buildReceipt(roundFor(BIG));
    expect(r.dateText).toBe('01/12/2026');
    expect(r.timeText).toBe('09:21');
    expect(r.people.map((p) => p.name)).toEqual([...PARTICIPANTS]);
    expect(r.people.find((p) => p.name === 'Mr. Nam')!.status).toBe('nodrink');
    expect(r.people.find((p) => p.name === 'Ms. My Linh')!.status).toBe('waiting');
  });

  it('plain text copy has the totals, split and check line', () => {
    const text = buildReceiptText(buildReceipt(roundFor(BIG, { drawn: true })));
    expect(text).toContain('TOTAL: 1.185.000 VND');
    expect(text).toContain('Payer 1: Mr. Thanh – 342.500 VND');
    expect(text).toContain('Payer 2: Mr. Nam – 342.500 VND');
    expect(text).toContain('Check: 500.000 + 342.500 + 342.500 = 1.185.000 VND ✓');
    expect(text).not.toContain('Surplus');
  });
});

describe('currency format', () => {
  it('formatVND returns "1.185.000 VND"', () => {
    expect(formatVND(1185000)).toBe('1.185.000 VND');
  });
});

describe('decorative barcode', () => {
  it('is deterministic for a round id and stays inside its width', () => {
    const a = barcodeBars('9c2b7d44-f1bf-44d2-9458-935f65f0b342');
    expect(barcodeBars('9c2b7d44-f1bf-44d2-9458-935f65f0b342')).toEqual(a);
    expect(a.length).toBeGreaterThan(10);
    expect(a.every((b) => b.x >= 0 && b.x + b.w <= 200)).toBe(true);
  });
});
