import { describe, expect, it } from 'vitest';
import { DRINKS, ADDONS, TUMBLER_DISCOUNT } from '../src/shared/menu';
import { addonKey, addonPrice, basePrice, drinkKey, type Overrides } from '../src/shared/pricing';
import { buildMenuView, defaultSize, matchesQuery, SIZE_ORDER } from '../src/shared/menuView';

const overrides: Overrides = {
  [drinkKey('caffe-latte', 'V')]: 111000,
  [drinkKey('cappuccino', 'G')]: 80000,
  [addonKey('shot-extra')]: 20000,
};

describe('menu view', () => {
  it('every drink appears exactly once', () => {
    const view = buildMenuView({});
    const ids = view.categories.flatMap((c) => c.rows.map((r) => r.drinkId));
    expect(ids).toHaveLength(DRINKS.length);
    expect(new Set(ids).size).toBe(DRINKS.length);
    expect([...ids].sort()).toEqual(DRINKS.map((d) => d.id).sort());
  });

  it('every size price matches pricing, including overrides', () => {
    const view = buildMenuView(overrides);
    for (const cat of view.categories) {
      for (const row of cat.rows) {
        for (const size of SIZE_ORDER) {
          const cell = row.cells[size];
          if (cell === undefined) {
            expect(DRINKS.find((d) => d.id === row.drinkId)!.sizes[size], `${row.drinkId} ${size}`).toBeUndefined();
            continue;
          }
          expect(cell.price, `${row.drinkId} ${size}`).toBe(basePrice(row.drinkId, size, overrides));
        }
      }
    }
  });

  it('auto Venti is flagged on coffee drinks only, and edited prices show the original', () => {
    const view = buildMenuView(overrides);
    const latte = view.categories.flatMap((c) => c.rows).find((r) => r.drinkId === 'caffe-latte')!;
    expect(latte.cells.V).toMatchObject({ price: 111000, original: 95000, edited: true, auto: false });
    expect(latte.cells.G).toMatchObject({ price: 85000, original: 85000, edited: false, auto: false });
    const mocha = view.categories.flatMap((c) => c.rows).find((r) => r.drinkId === 'caffe-mocha')!;
    expect(mocha.cells.V).toMatchObject({ price: 100000, original: 100000, auto: true, edited: false });
    const frap = view.categories.flatMap((c) => c.rows).find((r) => r.drinkId === 'caramel-frappuccino')!;
    expect(frap.cells.V?.auto).toBe(false);
  });

  it('add-on prices and the tumbler discount come from pricing', () => {
    const view = buildMenuView(overrides);
    for (const a of ADDONS) {
      const row = view.addons.find((x) => x.id === a.id)!;
      expect(row.price).toBe(addonPrice(a.id, overrides));
      expect(row.original).toBe(a.price);
    }
    expect(view.addons.find((x) => x.id === 'shot-extra')).toMatchObject({ price: 20000, edited: true });
    expect(view.tumblerDiscount).toBe(TUMBLER_DISCOUNT);
  });

  it('the default size is Tall when it exists, else the first available size', () => {
    expect(defaultSize('caffe-latte')).toBe('T');
    expect(defaultSize('espresso')).toBe('SOLO');
    expect(defaultSize('nope')).toBeNull();
  });
});

describe('menu search', () => {
  it('finds "latte" in "Caffè Latte"', () => {
    expect(matchesQuery('Caffè Latte', 'latte')).toBe(true);
    expect(matchesQuery('Caffè Latte', 'LATTE')).toBe(true);
  });

  it('works without accents, both ways', () => {
    expect(matchesQuery('Caffè Latte', 'caffe')).toBe(true);
    expect(matchesQuery('Caffè Latte', 'caffé')).toBe(true);
    expect(matchesQuery('Caffe Latte', 'caffè')).toBe(true);
  });

  it('an empty query matches everything; a non-match does not', () => {
    expect(matchesQuery('Flat White', '')).toBe(true);
    expect(matchesQuery('Flat White', 'latte')).toBe(false);
  });
});
