// ALL money math lives here. Integers in VND only, never floating point.
export const KIM_FIXED_VND = 500000;

export interface Split {
  total: number;
  kimPays: number;
  remaining: number;
  payer1: number;
  payer2: number;
  surplus: number;
  invariantOk: boolean;
}

function assertInt(name: string, n: number) {
  if (!Number.isSafeInteger(n)) throw new Error(`${name} must be an integer VND amount, got ${n}`);
}

/**
 * linePrice = (base + sum(addons) − (ownTumbler ? 10,000 : 0)) × quantity
 */
export function linePrice(
  base: number,
  addonsTotal: number,
  ownTumbler: boolean,
  quantity: number,
  tumblerDiscount = 10000,
): number {
  assertInt('base', base);
  assertInt('addonsTotal', addonsTotal);
  assertInt('quantity', quantity);
  const unit = base + addonsTotal - (ownTumbler ? tumblerDiscount : 0);
  return unit * quantity;
}

/** Split for a round, given the sum of all line prices. */
export function computeSplit(total: number): Split {
  assertInt('total', total);
  const remaining = Math.max(total - KIM_FIXED_VND, 0);
  const payer1 = Math.ceil(remaining / 2);
  const payer2 = remaining - payer1;
  const surplus = Math.max(KIM_FIXED_VND - total, 0);
  const invariantOk = KIM_FIXED_VND + payer1 + payer2 === Math.max(total, KIM_FIXED_VND);
  return { total, kimPays: KIM_FIXED_VND, remaining, payer1, payer2, surplus, invariantOk };
}

/** 1250000 -> "1.250.000" (no suffix; used in table columns whose header says VND). */
export function formatAmount(n: number): string {
  const sign = n < 0 ? '-' : '';
  const digits = Math.abs(Math.trunc(n)).toString();
  return `${sign}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/** 1250000 -> "1.250.000 VND" */
export function formatVND(n: number): string {
  return `${formatAmount(n)} VND`;
}
