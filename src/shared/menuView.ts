// The Menu page's data: every drink and add-on with its effective price, the original price, and the flags the UI shows.
// Pure: read from menu.ts and pricing.ts, never hard-coded.
import { ADDONS, CATEGORIES, DRINKS, TUMBLER_DISCOUNT, type CategoryId } from './menu.js';
import { addonKey, addonPrice, basePrice, drinkKey, type Overrides } from './pricing.js';
import type { SizeKey } from './types.js';

export const SIZE_ORDER: SizeKey[] = ['S', 'T', 'G', 'V', 'SOLO', 'DOPPIO'];

export interface SizeCell {
  size: SizeKey;
  /** Effective price (official, or the host's override). */
  price: number;
  /** Official menu price. */
  original: number;
  /** Venti calculated as Grande + 10,000 (coffee drinks only). */
  auto: boolean;
  /** The host has changed this price. */
  edited: boolean;
}

export interface DrinkRow {
  drinkId: string;
  name: string;
  category: CategoryId;
  cells: Partial<Record<SizeKey, SizeCell>>;
}

export interface MenuCategory {
  id: CategoryId;
  /** Sizes used by at least one drink in this category, in table order. */
  sizes: SizeKey[];
  rows: DrinkRow[];
}

export interface AddonRow {
  id: string;
  label: string;
  group: string;
  price: number;
  original: number;
  edited: boolean;
}

export interface MenuView {
  categories: MenuCategory[];
  addons: AddonRow[];
  tumblerDiscount: number;
}

export function buildMenuView(overrides: Overrides): MenuView {
  const categories: MenuCategory[] = CATEGORIES.map((cat) => {
    const rows: DrinkRow[] = DRINKS.filter((d) => d.category === cat.id).map((d) => {
      const cells: DrinkRow['cells'] = {};
      for (const size of SIZE_ORDER) {
        const original = d.sizes[size];
        if (original === undefined) continue;
        const price = basePrice(d.id, size, overrides) ?? original;
        const edited = overrides[drinkKey(d.id, size)] !== undefined;
        // Auto only while the price is still the calculated one (an edited price is no longer calculated).
        const auto = !edited && d.category === 'coffee' && size === 'V' && d.sizes.G !== undefined && original === d.sizes.G + 10000;
        cells[size] = { size, price, original, auto, edited };
      }
      return { drinkId: d.id, name: d.name, category: d.category, cells };
    });
    const sizes = SIZE_ORDER.filter((s) => rows.some((r) => r.cells[s] !== undefined));
    return { id: cat.id, sizes, rows };
  });

  const addons: AddonRow[] = ADDONS.map((a) => ({
    id: a.id,
    label: a.label,
    group: a.group,
    price: addonPrice(a.id, overrides) ?? a.price,
    original: a.price,
    edited: overrides[addonKey(a.id)] !== undefined,
  }));

  return { categories, addons, tumblerDiscount: TUMBLER_DISCOUNT };
}

/** Lower-case, accent-free text for search: "Caffè Latte" -> "caffe latte". */
export function normalizeForSearch(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

/** True when the name contains the query, ignoring case and accents. An empty query matches everything. */
export function matchesQuery(name: string, query: string): boolean {
  const q = normalizeForSearch(query.trim());
  return q === '' || normalizeForSearch(name).includes(q);
}

/** The size to preselect when ordering a drink from the menu: Tall if available, else the first available size. */
export function defaultSize(drinkId: string): SizeKey | null {
  const d = DRINKS.find((x) => x.id === drinkId);
  if (!d) return null;
  if (d.sizes.T !== undefined) return 'T';
  return SIZE_ORDER.find((s) => d.sizes[s] !== undefined) ?? null;
}
