// Price lookups that honour host overrides. Shared by the server and the UI.
import { ADDONS, DRINKS, findAddon, findDrink } from './menu.js';
import type { SizeKey } from './types.js';

export type Overrides = Record<string, number>;

export const drinkKey = (drinkId: string, size: SizeKey) => `drink:${drinkId}:${size}`;
export const addonKey = (addonId: string) => `addon:${addonId}`;

export interface EditablePrice {
  key: string;
  label: string;
  defaultPrice: number;
  group: string;
}

/** Every price key the host may edit, with its official default. */
export function editablePrices(): EditablePrice[] {
  const rows: EditablePrice[] = [];
  for (const d of DRINKS) {
    for (const [size, price] of Object.entries(d.sizes) as [SizeKey, number][]) {
      rows.push({ key: drinkKey(d.id, size), label: `${d.name} – ${size}`, defaultPrice: price, group: d.name });
    }
  }
  for (const a of ADDONS) {
    rows.push({ key: addonKey(a.id), label: a.label, defaultPrice: a.price, group: 'Customizations' });
  }
  return rows;
}

export function basePrice(drinkId: string, size: SizeKey, overrides: Overrides): number | undefined {
  const official = findDrink(drinkId)?.sizes[size];
  if (official === undefined) return undefined;
  return overrides[drinkKey(drinkId, size)] ?? official;
}

export function addonPrice(addonId: string, overrides: Overrides): number | undefined {
  const a = findAddon(addonId);
  if (!a) return undefined;
  return overrides[addonKey(addonId)] ?? a.price;
}
