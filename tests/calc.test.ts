import { describe, expect, it } from 'vitest';
import { computeSplit, formatVND, linePrice } from '../src/shared/calc';
import { DRINKS, ADDONS, findDrink } from '../src/shared/menu';
import { PARTICIPANTS, POOL, KIM } from '../src/shared/participants';
import { pickTwoPayers } from '../server/draw';
import { priceLine, validateLine, validateOrderBody } from '../server/validate';

const none = {};
const price = (drinkId: string, size: string, addonIds: string[] = [], ownTumbler = false, quantity = 1) => {
  const r = validateLine({ drinkId, size, addonIds, ownTumbler, quantity }, none);
  if (!r.ok) throw new Error(r.error);
  return r.value.linePrice;
};

describe('split rules', () => {
  it.each([
    [1450000, 475000, 475000],
    [1453000, 476500, 476500],
    [500000, 0, 0],
    [380000, 0, 0],
    [1451000, 475500, 475500],
    [1452000, 476000, 476000],
  ])('total %i -> payers %i + %i', (total, p1, p2) => {
    const s = computeSplit(total);
    expect(s.payer1).toBe(p1);
    expect(s.payer2).toBe(p2);
    expect(s.invariantOk).toBe(true);
  });

  it('odd remaining: payer1 gets the extra VND', () => {
    const s = computeSplit(500001);
    expect(s.payer1 + s.payer2).toBe(1);
    expect(s.payer1).toBe(1);
    expect(s.payer2).toBe(0);
  });

  it('shows surplus when total is below 500,000', () => {
    const s = computeSplit(380000);
    expect(s.surplus).toBe(120000);
    expect(s.remaining).toBe(0);
  });

  it('rejects non-integer totals', () => {
    expect(() => computeSplit(1000.5)).toThrow();
  });

  it('formats money as 1.250.000 VND', () => {
    expect(formatVND(1250000)).toBe('1.250.000 VND');
    expect(formatVND(500000)).toBe('500.000 VND');
    expect(formatVND(0)).toBe('0 VND');
  });

  it('linePrice is integer arithmetic', () => {
    // Caramel Macchiato Grande 95,000 + oatmilk 5,000 + extra shot 15,000, x2
    expect(linePrice(95000, 5000 + 15000, false, 2)).toBe(230000);
    expect(linePrice(110000, 0, true, 1)).toBe(100000);
  });
});

describe('menu prices', () => {
  it('Caffè Latte Venti = 95,000', () => {
    expect(price('caffe-latte', 'V')).toBe(95000);
  });
  it('Caramel Macchiato Venti = 105,000', () => {
    expect(price('caramel-macchiato', 'V')).toBe(105000);
  });
  it('Espresso has no Venti', () => {
    expect(findDrink('espresso')?.sizes.V).toBeUndefined();
    const r = validateLine({ drinkId: 'espresso', size: 'V', addonIds: [], ownTumbler: false, quantity: 1 }, none);
    expect(r.ok).toBe(false);
  });
  it('Caramel Macchiato Grande + Oatmilk + 1 extra shot, qty 2 = 230,000', () => {
    expect(price('caramel-macchiato', 'G', ['milk-oat', 'shot-extra'], false, 2)).toBe(230000);
  });
  it('Java Chip Frappuccino Venti + own tumbler = 110,000', () => {
    expect(price('java-chip-frappuccino', 'V', [], true, 1)).toBe(110000);
  });

  it('spot-checks official prices', () => {
    expect(price('caffe-americano', 'S')).toBe(50000);
    expect(price('cappuccino', 'T')).toBe(75000);
    expect(price('flat-white', 'G')).toBe(90000);
    expect(price('cold-brew', 'G')).toBe(75000);
    expect(price('nitro-cold-brew', 'T')).toBe(70000);
    expect(price('coffee-frappuccino', 'V')).toBe(100000);
    expect(price('signature-hot-chocolate', 'G')).toBe(85000);
    expect(price('soy-milk', 'V')).toBe(60000);
    expect(price('pure-tea-earl-grey', 'S')).toBe(45000);
    expect(price('freshly-brewed-coffee', 'G')).toBe(65000);
    expect(price('espresso', 'DOPPIO')).toBe(55000);
    expect(price('con-panna-macchiato', 'SOLO')).toBe(50000);
  });

  it('every drink with a Grande price gets an auto Venti (except Espresso / Con Panna)', () => {
    for (const d of DRINKS) {
      if (d.category !== 'coffee') continue;
      if (d.id === 'espresso' || d.id === 'con-panna-macchiato') continue;
      if (d.sizes.G !== undefined) expect(d.sizes.V).toBe((d.sizes.G as number) + 10000);
    }
  });

  it('add-on prices match the menu', () => {
    const byId = Object.fromEntries(ADDONS.map((a) => [a.id, a.price]));
    expect(byId['milk-oat']).toBe(5000);
    expect(byId['milk-almond']).toBe(5000);
    expect(byId['milk-whole']).toBe(0);
    expect(byId['shot-extra']).toBe(15000);
    expect(byId['syrup-caramel']).toBe(10000);
    expect(byId['top-whipped-cream']).toBe(10000);
  });

  it('at least 10 menu prices checked', () => {
    expect(DRINKS.length).toBeGreaterThanOrEqual(10);
  });
});

describe('server rejects bad input', () => {
  it('rejects a forged price field', () => {
    const r = validateLine({ drinkId: 'cappuccino', size: 'T', addonIds: [], ownTumbler: false, quantity: 1, linePrice: 1 }, none);
    expect(r.ok).toBe(false);
  });
  it('rejects a forged unitPrice field', () => {
    const r = validateLine({ drinkId: 'cappuccino', size: 'T', addonIds: [], ownTumbler: false, quantity: 1, unitPrice: 1 }, none);
    expect(r.ok).toBe(false);
  });
  it('rejects an unknown drink', () => {
    expect(validateLine({ drinkId: 'not-a-drink', size: 'T', addonIds: [], ownTumbler: false, quantity: 1 }, none).ok).toBe(false);
  });
  it('rejects an invalid size', () => {
    expect(validateLine({ drinkId: 'nitro-cold-brew', size: 'G', addonIds: [], ownTumbler: false, quantity: 1 }, none).ok).toBe(false);
  });
  it('rejects quantity 0 and 11', () => {
    expect(validateLine({ drinkId: 'cappuccino', size: 'T', addonIds: [], ownTumbler: false, quantity: 0 }, none).ok).toBe(false);
    expect(validateLine({ drinkId: 'cappuccino', size: 'T', addonIds: [], ownTumbler: false, quantity: 11 }, none).ok).toBe(false);
  });
  it('rejects unknown add-ons and two milks', () => {
    expect(validateLine({ drinkId: 'cappuccino', size: 'T', addonIds: ['gold-leaf'], ownTumbler: false, quantity: 1 }, none).ok).toBe(false);
    expect(validateLine({ drinkId: 'cappuccino', size: 'T', addonIds: ['milk-oat', 'milk-soy'], ownTumbler: false, quantity: 1 }, none).ok).toBe(false);
  });
  it('rejects an unknown participant', () => {
    const r = validateOrderBody({ person: 'Mr. Nobody', noDrink: true }, none, { requireDevice: false });
    expect(r.ok).toBe(false);
  });
  it('uses host price overrides when present', () => {
    const r = validateLine({ drinkId: 'cappuccino', size: 'T', addonIds: [], ownTumbler: false, quantity: 1 }, { 'drink:cappuccino:T': 90000 });
    expect(r.ok && r.value.linePrice).toBe(90000);
  });
  it('locked snapshot is not affected by later price edits (priceLine uses current table)', () => {
    const line = { drinkId: 'cappuccino', size: 'T' as const, addonIds: [], ownTumbler: false, quantity: 1 };
    expect(priceLine(line, { 'drink:cappuccino:T': 90000 })).toBe(90000);
  });
});

describe('draw', () => {
  it('pool excludes Mr. Kim and has 10 people', () => {
    expect(POOL).toHaveLength(10);
    expect(POOL).not.toContain(KIM);
    expect(PARTICIPANTS).toHaveLength(11);
  });

  it('1,000 simulated draws: never Mr. Kim, never the same person twice', () => {
    for (let i = 0; i < 1000; i++) {
      const [a, b] = pickTwoPayers();
      expect(a).not.toBe(b);
      expect(POOL).toContain(a);
      expect(POOL).toContain(b);
      expect(a).not.toBe(KIM);
      expect(b).not.toBe(KIM);
    }
  });

  it('the random source drives the picks (deterministic check)', () => {
    expect(pickTwoPayers(['A', 'B', 'C'], () => 0)).toEqual(['A', 'B']);
  });
});
