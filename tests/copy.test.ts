import { describe, expect, it } from 'vitest';
import { PARTICIPANTS } from '../src/shared/participants';
import { buildReceipt, buildReceiptText } from '../src/shared/receipt';
import type { PersonView, PricedLine, RoundView } from '../src/shared/types';
import type { Lang } from '../src/i18n';

const ln = (drinkId: string, size: PricedLine['size'], addonIds: string[], ownTumbler: boolean, quantity: number, linePrice: number): PricedLine =>
  ({ drinkId, size, addonIds, ownTumbler, quantity, linePrice });

/** Total 1.185.000: Mr. Thanh has three lines; Mr. Nam has no drink. */
function round(): RoundView {
  const lines: Record<string, PricedLine[]> = {
    'Mr. Thanh': [
      ln('caffe-mocha', 'V', ['milk-almond'], false, 2, 210000),
      ln('cappuccino', 'G', [], true, 3, 225000),
      ln('caffe-americano', 'G', [], false, 10, 750000),
    ],
  };
  const people: PersonView[] = PARTICIPANTS.map((name) => {
    const ls = lines[name] ?? [];
    const status: PersonView['status'] = name === 'Mr. Nam' ? 'nodrink' : ls.length ? 'ordered' : 'waiting';
    return { name, status, lines: ls, subtotal: ls.reduce((s, l) => s + l.linePrice, 0), updatedAt: null, claimedByOther: false };
  });
  const total = people.reduce((s, p) => s + p.subtotal, 0);
  return {
    id: '9c2b7d44-f1bf-44d2-9458-935f65f0b342', title: 'Coffee run 01/12/2026', status: 'DRAWN',
    createdAt: '2026-12-01T02:21:00Z', lockedAt: null, drawnAt: null,
    payers: ['Mr. Thanh', 'Mr. Nam'], current: true, people, submitted: people.filter((p) => p.status !== 'waiting').length,
    total, bill: { total, kimPays: 500000, remaining: 685000, payer1: 342500, payer2: 342500, surplus: 0, invariantOk: true },
    overrides: {},
    race: { createdAt: '2026-12-01T02:30:00Z', finishOrder: ['Mr. Thanh', 'Mr. Nam'], script: { seed: 1, lanes: [], totalMs: 0 }, options: { excludeNoDrink: true, excludeLastPayers: false }, excluded: [] },
    raceOptions: { excludeNoDrink: true, excludeLastPayers: false },
    previousPayers: null,
  } as RoundView;
}

describe('copy summary in all three languages', () => {
  const langs: Lang[] = ['en', 'vi', 'ko'];

  it.each(langs)('renders the right numbers in %s', (lang) => {
    const text = buildReceiptText(buildReceipt(round(), lang));
    expect(text).toContain('1.185.000 VND');
    expect(text).toContain('342.500 VND');
    expect(text).toContain('500.000 VND');
    expect(text).toContain('= 1.185.000 VND');
    expect(text).toContain('Mr. Thanh');
    expect(text).toContain('Mr. Kim');
  });

  it('uses translated labels for Vietnamese and Korean', () => {
    const vi = buildReceiptText(buildReceipt(round(), 'vi'));
    const ko = buildReceiptText(buildReceipt(round(), 'ko'));
    expect(vi).toContain('TỔNG CỘNG');
    expect(vi).not.toContain('TOTAL:');
    expect(ko).toContain('총합계');
    expect(ko).not.toContain('TOTAL:');
  });

  it('English text is unchanged from before the translations', () => {
    const text = buildReceiptText(buildReceipt(round(), 'en'));
    expect(text).toContain('TOTAL: 1.185.000 VND');
    expect(text).toContain('Payer 1: Mr. Thanh – 342.500 VND');
    expect(text).toContain('Check: 500.000 + 342.500 + 342.500 = 1.185.000 VND ✓');
  });
});
