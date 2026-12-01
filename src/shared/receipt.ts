// Receipt data for the bill. Pure: the UI and the copy text both read from here, and every number comes from calc.ts.
// Labels come from the translation dictionaries; English is the default so the plain-text output is unchanged.
import { computeSplit, formatAmount, formatVND, KIM_FIXED_VND, type Split } from './calc.js';
import { KIM } from './participants.js';
import { findAddon, findDrink, SIZE_LABEL, TUMBLER_DISCOUNT } from './menu.js';
import type { PricedLine, RoundView } from './types.js';
import { formatDate, formatTime, translate, type Lang, type Params } from '../i18n/index.js';

export interface ReceiptLine {
  title: string;
  qty: number;
  /** Unit price = base + add-ons − own-tumbler discount (exact: linePrice / quantity). */
  unit: number;
  amount: number;
  /** Add-on labels, plus the own-tumbler tag. Null when there is nothing extra. */
  detail: string | null;
}

export interface ReceiptPerson {
  name: string;
  status: 'ordered' | 'nodrink' | 'waiting';
  lines: ReceiptLine[];
  subtotal: number;
}

export interface ReceiptData {
  lang: Lang;
  title: string;
  roundId: string;
  dateText: string;
  timeText: string;
  submitted: number;
  people: ReceiptPerson[];
  itemCount: number;
  total: number;
  split: Split;
  /** Set only after the race. */
  payers: [string, string] | null;
  /** Date of the race (set only after the race). */
  raceDateText: string | null;
  kimAmount: number;
  checkText: string;
  checkOk: boolean;
}

function lineFrom(line: PricedLine, tumblerTag: string): ReceiptLine {
  const drink = findDrink(line.drinkId);
  const size = SIZE_LABEL[line.size] ?? line.size;
  const title = `${drink?.name ?? line.drinkId} (${size})`;
  const unit = line.linePrice / line.quantity;
  const extras = line.addonIds.map((id) => findAddon(id)?.label ?? id);
  if (line.ownTumbler) extras.push(`${tumblerTag} -${formatAmount(TUMBLER_DISCOUNT)}`);
  return {
    title,
    qty: line.quantity,
    unit,
    amount: line.linePrice,
    detail: extras.length ? extras.join(', ') : null,
  };
}

/** Builds the receipt from the public round view, in the given language. */
export function buildReceipt(round: RoundView, lang: Lang = 'en'): ReceiptData {
  const tr = (key: Parameters<typeof translate>[1], params?: Params) => translate(lang, key, params);
  const people: ReceiptPerson[] = round.people.map((p) => ({
    name: p.name,
    status: p.status === 'nodrink' ? 'nodrink' : p.status === 'ordered' ? 'ordered' : 'waiting',
    lines: p.lines.map((l) => lineFrom(l, tr('tumblerTag'))),
    subtotal: p.subtotal,
  }));
  const total = round.total;
  const split = computeSplit(total);
  const payers = round.payers;
  const checkTarget = Math.max(total, KIM_FIXED_VND);
  const checkOk = split.invariantOk && KIM_FIXED_VND + split.payer1 + split.payer2 === checkTarget;
  return {
    lang,
    title: round.title,
    roundId: round.id,
    dateText: formatDate(round.createdAt, lang),
    timeText: formatTime(round.createdAt, lang),
    submitted: round.submitted,
    people,
    itemCount: people.reduce((s, p) => s + p.lines.reduce((q, l) => q + l.qty, 0), 0),
    total,
    split,
    payers,
    raceDateText: round.race ? formatDate(round.race.createdAt, lang) : null,
    kimAmount: KIM_FIXED_VND,
    checkText: `${formatAmount(KIM_FIXED_VND)} + ${formatAmount(split.payer1)} + ${formatAmount(split.payer2)} = ${formatAmount(checkTarget)} VND`,
    checkOk,
  };
}

/** Plain text for Zalo/Kakao: every item, unit prices, amounts, totals, split and surplus. */
export function buildReceiptText(r: ReceiptData): string {
  const tr = (key: Parameters<typeof translate>[1], params?: Params) => translate(r.lang, key, params);
  const out: string[] = [
    tr('rcpBrand'),
    tr('rcpSub'),
    r.title,
    `${r.dateText} ${r.timeText} · ${tr('rcpSubmitted', { count: r.submitted })}`,
    '',
  ];
  for (const p of r.people) {
    if (p.status === 'nodrink') out.push(tr('ctNoDrink', { name: p.name }));
    else if (p.status === 'waiting') out.push(tr('ctNotSubmitted', { name: p.name }));
    else {
      out.push(p.name);
      for (const l of p.lines) {
        out.push(`  ${tr('ctLine', { qty: l.qty, title: l.title, unit: formatAmount(l.unit), amount: formatVND(l.amount) })}`);
        if (l.detail) out.push(`     ${l.detail}`);
      }
      out.push(`  ${tr('ctSubtotal', { amount: formatVND(p.subtotal) })}`);
    }
  }
  out.push('');
  out.push(tr('ctItems', { count: r.itemCount }));
  out.push(tr('ctTotal', { amount: formatVND(r.total) }));
  out.push(tr('ctKim', { kim: KIM, amount: formatVND(r.kimAmount) }));
  if (r.payers) {
    out.push(tr('ctPayer1', { name: r.payers[0], amount: formatVND(r.split.payer1) }));
    out.push(tr('ctPayer2', { name: r.payers[1], amount: formatVND(r.split.payer2) }));
  } else {
    out.push(tr('ctTbd'));
  }
  if (r.split.surplus > 0) out.push(tr('ctSurplus', { kim: KIM, amount: formatVND(r.split.surplus) }));
  out.push(tr('ctCheck', { text: r.checkText }));
  return out.join('\n');
}

/**
 * Decorative bars drawn from the round id (an original pattern, not a barcode standard).
 * Same id, same bars. Returned in a 0..width coordinate space.
 */
export function barcodeBars(roundId: string, width = 200): { x: number; w: number }[] {
  const codes = Array.from(roundId.replace(/-/g, '')).map((c) => c.charCodeAt(0));
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  let i = 0;
  while (x < width) {
    const c = codes[i % codes.length];
    const w = 1 + (c % 3);
    const gap = 1 + ((c >> 2) % 2);
    if (i % 2 === 0) bars.push({ x, w: Math.min(w, width - x) });
    x += w + gap;
    i += 1;
  }
  return bars;
}
