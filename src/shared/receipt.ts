// Receipt data for the bill. Pure: the UI and the copy text both read from here, and every number comes from calc.ts.
import { computeSplit, formatAmount, formatVND, KIM_FIXED_VND, type Split } from './calc.js';
import { KIM } from './participants.js';
import { findAddon, findDrink, SIZE_LABEL, TUMBLER_DISCOUNT } from './menu.js';
import type { PricedLine, RoundView } from './types.js';

const TZ = 'Asia/Ho_Chi_Minh';

export interface ReceiptLine {
  title: string;
  qty: number;
  /** Unit price = base + add-ons − own-tumbler discount (exact: linePrice / quantity). */
  unit: number;
  amount: number;
  /** Add-on labels, plus "Own tumbler". Null when there is nothing extra. */
  detail: string | null;
}

export interface ReceiptPerson {
  name: string;
  status: 'ordered' | 'nodrink' | 'waiting';
  lines: ReceiptLine[];
  subtotal: number;
}

export interface ReceiptData {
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

function lineFrom(line: PricedLine): ReceiptLine {
  const drink = findDrink(line.drinkId);
  const size = SIZE_LABEL[line.size] ?? line.size;
  const title = `${drink?.name ?? line.drinkId} (${size})`;
  const unit = line.linePrice / line.quantity;
  const extras = line.addonIds.map((id) => findAddon(id)?.label ?? id);
  if (line.ownTumbler) extras.push(`Own tumbler -${formatAmount(TUMBLER_DISCOUNT)}`);
  return {
    title,
    qty: line.quantity,
    unit,
    amount: line.linePrice,
    detail: extras.length ? extras.join(', ') : null,
  };
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

/** Builds the receipt from the public round view. */
export function buildReceipt(round: RoundView): ReceiptData {
  const people: ReceiptPerson[] = round.people.map((p) => ({
    name: p.name,
    status: p.status === 'nodrink' ? 'nodrink' : p.status === 'ordered' ? 'ordered' : 'waiting',
    lines: p.lines.map(lineFrom),
    subtotal: p.subtotal,
  }));
  const total = round.total;
  const split = computeSplit(total);
  const payers = round.payers;
  const checkTarget = Math.max(total, KIM_FIXED_VND);
  const checkOk = split.invariantOk && KIM_FIXED_VND + split.payer1 + split.payer2 === checkTarget;
  const d = new Date(round.createdAt);
  return {
    title: round.title,
    roundId: round.id,
    dateText: dateFmt.format(d),
    timeText: timeFmt.format(d),
    submitted: round.submitted,
    people,
    itemCount: people.reduce((s, p) => s + p.lines.reduce((q, l) => q + l.qty, 0), 0),
    total,
    split,
    payers,
    raceDateText: round.race ? dateFmt.format(new Date(round.race.createdAt)) : null,
    kimAmount: KIM_FIXED_VND,
    checkText: `${formatAmount(KIM_FIXED_VND)} + ${formatAmount(split.payer1)} + ${formatAmount(split.payer2)} = ${formatAmount(checkTarget)} VND`,
    checkOk,
  };
}

/** Plain text for Zalo/Kakao: every item, unit prices, amounts, totals, split and surplus. */
export function buildReceiptText(r: ReceiptData): string {
  const out: string[] = [
    'K8 COFFEE ROULETTE',
    'STARBUCKS HANOI · COFFEE RUN',
    r.title,
    `${r.dateText} ${r.timeText} · ${r.submitted}/11 SUBMITTED`,
    '',
  ];
  for (const p of r.people) {
    if (p.status === 'nodrink') out.push(`${p.name}: no drink`);
    else if (p.status === 'waiting') out.push(`${p.name}: not submitted yet`);
    else {
      out.push(p.name);
      for (const l of p.lines) {
        out.push(`  ${l.qty}x ${l.title}: ${formatAmount(l.unit)} x ${l.qty} = ${formatVND(l.amount)}`);
        if (l.detail) out.push(`     ${l.detail}`);
      }
      out.push(`  Subtotal: ${formatVND(p.subtotal)}`);
    }
  }
  out.push('');
  out.push(`ITEMS: ${r.itemCount}`);
  out.push(`TOTAL: ${formatVND(r.total)}`);
  out.push(`${KIM}: ${formatVND(r.kimAmount)}`);
  if (r.payers) {
    out.push(`Payer 1: ${r.payers[0]} – ${formatVND(r.split.payer1)}`);
    out.push(`Payer 2: ${r.payers[1]} – ${formatVND(r.split.payer2)}`);
  } else {
    out.push('PAYERS: TO BE DECIDED BY ANIMAL RACE');
  }
  if (r.split.surplus > 0) out.push(`Surplus from ${KIM}: ${formatVND(r.split.surplus)}`);
  out.push(`Check: ${r.checkText} ✓`);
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
