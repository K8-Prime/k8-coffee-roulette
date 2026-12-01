import { describe, expect, it } from 'vitest';
import { buildRoundView, type OrderRow, type RoundRow } from '../server/view';
import { computeSplit } from '../src/shared/calc';

const round = (status: RoundRow['status'], payer1: string | null = null, payer2: string | null = null): RoundRow => ({
  id: '11111111-1111-1111-1111-111111111111', title: 'Test', status, created_at: '2026-12-01T00:00:00Z',
  locked_at: null, drawn_at: null, payer1, payer2,
});

const order = (person: string, lines: object[], deviceId = 'device-aaaaaaaa'): OrderRow => ({
  person, device_id: deviceId, items: lines, no_drink: false, updated_at: '2026-12-01T01:00:00Z',
});

const cappuccinoT = { drinkId: 'cappuccino', size: 'T', addonIds: [], ownTumbler: false, quantity: 1 };

describe('round view', () => {
  it('prices OPEN orders with current overrides', () => {
    const v = buildRoundView(round('OPEN'), [order('Mr. Thanh', [cappuccinoT])], { 'drink:cappuccino:T': 90000 }, null, true);
    expect(v.people.find((p) => p.name === 'Mr. Thanh')?.subtotal).toBe(90000);
  });

  it('keeps the locked snapshot when prices change later', () => {
    const snap = { ...cappuccinoT, linePrice: 75000 };
    const v = buildRoundView(round('LOCKED'), [order('Mr. Thanh', [snap])], { 'drink:cappuccino:T': 90000 }, null, true);
    expect(v.people.find((p) => p.name === 'Mr. Thanh')?.subtotal).toBe(75000);
  });

  it('shows payers only when DRAWN', () => {
    const drawn = buildRoundView(round('DRAWN', 'Mr. Thanh', 'Mr. Nam'), [], {}, null, true);
    expect(drawn.payers).toEqual(['Mr. Thanh', 'Mr. Nam']);
    const locked = buildRoundView(round('LOCKED'), [], {}, null, true);
    expect(locked.payers).toBeNull();
  });

  it('marks orders saved from another device', () => {
    const v = buildRoundView(round('OPEN'), [order('Mr. Thanh', [cappuccinoT], 'device-other-1')], {}, 'device-mine-22', true);
    expect(v.people.find((p) => p.name === 'Mr. Thanh')?.claimedByOther).toBe(true);
    const mine = buildRoundView(round('OPEN'), [order('Mr. Thanh', [cappuccinoT], 'device-mine-22')], {}, 'device-mine-22', true);
    expect(mine.people.find((p) => p.name === 'Mr. Thanh')?.claimedByOther).toBe(false);
  });

  it('total and split match the calc rules end to end', () => {
    const big = { ...cappuccinoT, quantity: 10 }; // 750,000 each
    const v = buildRoundView(round('OPEN'), [order('Mr. Thanh', [big]), order('Mr. Nam', [big])], {}, null, true);
    expect(v.total).toBe(1500000);
    expect(v.bill).toEqual({ ...computeSplit(1500000), payer1: 0, payer2: 0 });
  });
});
