// Official Starbucks Vietnam printed menu prices (VND). Verify at store.
import type { SizeKey } from './types.js';

export const SIZE_LABEL: Record<SizeKey, string> = {
  S: 'Short', T: 'Tall', G: 'Grande', V: 'Venti', SOLO: 'Solo', DOPPIO: 'Doppio',
};

export type CategoryId = 'coffee' | 'tea' | 'frappe';
export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'coffee', label: 'Espresso & Coffee' },
  { id: 'tea', label: 'Tea & Refreshment' },
  { id: 'frappe', label: 'Frappuccino & More' },
];

export interface Drink {
  id: string;
  name: string;
  category: CategoryId;
  sizes: Partial<Record<SizeKey, number>>;
}

export type AddonGroup = 'milk' | 'sweet' | 'shot' | 'syrup' | 'topping';
export interface Addon {
  id: string;
  label: string;
  price: number;
  group: AddonGroup;
}

const VENTI_STEP = 10000;
const slug = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/** Espresso & Coffee drinks: Venti = Grande + 10,000 (auto) unless excluded. */
function coffee(name: string, sizes: Partial<Record<SizeKey, number>>, noVenti = false): Drink {
  const s = { ...sizes };
  if (!noVenti && s.G !== undefined) s.V = s.G + VENTI_STEP;
  return { id: slug(name), name, category: 'coffee', sizes: s };
}
function tea(name: string, sizes: Partial<Record<SizeKey, number>>): Drink {
  return { id: slug(name), name, category: 'tea', sizes };
}
function frappe(name: string, t: number, g: number, v: number): Drink {
  return { id: slug(name), name, category: 'frappe', sizes: { T: t, G: g, V: v } };
}

export const DRINKS: Drink[] = [
  // Espresso & Coffee
  coffee('Caffè Latte', { S: 65000, T: 75000, G: 85000 }),
  coffee('Cappuccino', { S: 65000, T: 75000, G: 85000 }),
  coffee('Flat White', { S: 70000, T: 80000, G: 90000 }),
  coffee('Almondmilk Hazelnut Latte', { S: 70000, T: 80000, G: 90000 }),
  coffee('Caffè Mocha', { S: 70000, T: 80000, G: 90000 }),
  coffee('Caramel Macchiato', { S: 75000, T: 85000, G: 95000 }),
  coffee('Brown Sugar Oatmilk Iced Shaken Espresso', { T: 90000, G: 100000 }),
  coffee('Cold Foam Iced Espresso', { T: 65000, G: 75000 }),
  coffee('Caffè Americano', { S: 50000, T: 60000, G: 70000 }),
  coffee('Asian Dolce Latte', { S: 70000, T: 80000, G: 90000 }),
  coffee('Espresso', { SOLO: 40000, DOPPIO: 55000 }, true),
  coffee('Con Panna / Macchiato', { SOLO: 50000, DOPPIO: 60000 }, true),
  coffee('Cold Brew', { T: 65000, G: 75000 }),
  coffee('Vanilla Sweet Cream Cold Brew', { T: 75000, G: 85000 }),
  coffee('Honey Ruby Grapefruit Cold Brew', { T: 80000, G: 90000 }),
  coffee('Nitro Cold Brew', { T: 70000 }),
  coffee('Nitro Cold Brew with Vanilla Sweet Cream', { T: 80000 }),
  coffee('Freshly Brewed Coffee', { S: 45000, T: 55000, G: 65000 }),
  coffee('Iced Dolce Misto', { T: 60000, G: 70000 }),
  // Tea & Refreshment (no Venti)
  tea('Strawberry Açaí with Lemonade', { T: 75000, G: 85000 }),
  tea('Pink Drink with Strawberry Açaí', { T: 80000, G: 90000 }),
  // VERIFY: the printed menu shows a stray 60,000 next to this item; 65/70/80 used here.
  tea('Teavana Tea Latte – English Breakfast / Earl Grey', { S: 65000, T: 70000, G: 80000 }),
  tea('Teavana Tea Latte – Chai', { S: 70000, T: 75000, G: 85000 }),
  tea('Pure Matcha Latte', { T: 80000, G: 90000 }),
  tea('Pure Matcha & Espresso Fusion', { T: 80000, G: 90000 }),
  tea('Ruby Grapefruit & Honey Black Tea', { S: 65000, T: 75000, G: 85000 }),
  tea('Iced Pomegranate Pearls Hibiscus', { S: 65000, T: 75000, G: 85000 }),
  tea('Iced Strawberry Green Tea Lemonade', { S: 65000, T: 75000, G: 85000 }),
  tea('Iced Tea Lemonade – Black Tea', { T: 65000, G: 75000 }),
  tea('Iced Tea Lemonade – Green Tea', { T: 65000, G: 75000 }),
  tea('Iced Tea Lemonade – Hibiscus', { T: 65000, G: 75000 }),
  tea('Pure Tea – Earl Grey', { S: 45000, T: 55000, G: 65000 }),
  tea('Pure Tea – English Breakfast', { S: 45000, T: 55000, G: 65000 }),
  tea('Pure Tea – Mint Citrus', { S: 45000, T: 55000, G: 65000 }),
  tea('Pure Tea – Hibiscus', { S: 45000, T: 55000, G: 65000 }),
  tea('Pure Tea – Chamomile', { S: 45000, T: 55000, G: 65000 }),
  // Frappuccino & More (T/G/V)
  frappe('Coffee Frappuccino', 80000, 90000, 100000),
  frappe('Caramel Frappuccino', 90000, 100000, 110000),
  frappe('Mocha Frappuccino', 90000, 100000, 110000),
  frappe('Espresso Frappuccino', 90000, 100000, 110000),
  frappe('Almondmilk Hazelnut Frappuccino', 90000, 100000, 110000),
  frappe('Java Chip Frappuccino', 100000, 110000, 120000),
  frappe('Brown Sugar Cocoa Oatmilk Frappuccino', 100000, 110000, 120000),
  frappe('Vanilla Cream Frappuccino', 90000, 100000, 110000),
  frappe('Caramel Cream Frappuccino', 90000, 100000, 110000),
  frappe('Strawberries & Cream Frappuccino', 90000, 100000, 110000),
  frappe('Almondmilk Hazelnut Cream Frappuccino', 90000, 100000, 110000),
  frappe('Green Tea Cream Frappuccino', 100000, 110000, 120000),
  frappe('Chocolate Chip Cream Frappuccino', 100000, 110000, 120000),
  frappe('Blended Juice – Mango Passion Fruit', 80000, 90000, 100000),
  frappe('Blended Juice – Raspberry Black Currant', 80000, 90000, 100000),
  frappe('Signature Hot Chocolate', 75000, 85000, 95000),
  frappe('Steamed Milk', 40000, 50000, 60000),
  frappe('Soy Milk', 40000, 50000, 60000),
];

/** Customizations (optional per line). Milk and sweetness are single-choice. */
export const ADDONS: Addon[] = [
  { id: 'milk-whole', label: 'Whole milk', price: 0, group: 'milk' },
  { id: 'milk-low-fat', label: 'Low fat milk', price: 0, group: 'milk' },
  { id: 'milk-soy', label: 'Soy milk', price: 0, group: 'milk' },
  { id: 'milk-almond', label: 'Almondmilk', price: 5000, group: 'milk' },
  { id: 'milk-oat', label: 'Oatmilk', price: 5000, group: 'milk' },
  { id: 'sweet-not', label: 'Not sweet', price: 0, group: 'sweet' },
  { id: 'sweet-less', label: 'Less sweet', price: 0, group: 'sweet' },
  { id: 'sweet-regular', label: 'Regular sweet', price: 0, group: 'sweet' },
  { id: 'shot-extra', label: 'Extra espresso shot', price: 15000, group: 'shot' },
  { id: 'shot-decaf', label: 'Decaf espresso shot', price: 15000, group: 'shot' },
  { id: 'syrup-caramel', label: 'Caramel syrup', price: 10000, group: 'syrup' },
  { id: 'syrup-hazelnut', label: 'Hazelnut syrup', price: 10000, group: 'syrup' },
  { id: 'syrup-vanilla', label: 'Vanilla syrup', price: 10000, group: 'syrup' },
  { id: 'syrup-brown-sugar', label: 'Brown sugar syrup', price: 10000, group: 'syrup' },
  { id: 'top-caramel-drizzle', label: 'Caramel drizzle', price: 10000, group: 'topping' },
  { id: 'top-whipped-cream', label: 'Whipped cream', price: 10000, group: 'topping' },
  { id: 'top-matcha-powder', label: 'Pure matcha powder', price: 10000, group: 'topping' },
];

/** "Own tumbler" discount per drink (fixed, not editable). */
export const TUMBLER_DISCOUNT = 10000;

export const findDrink = (id: string) => DRINKS.find((d) => d.id === id);
export const findAddon = (id: string) => ADDONS.find((a) => a.id === id);
