import { describe, expect, it } from 'vitest';
import { submitAndClose } from '../src/lib/saveFlow';

/** Records what happened, in order. A wait that resolves at once keeps the tests fast. */
function recorder() {
  const log: string[] = [];
  const drafts = { cleared: 0 };
  const handlers = {
    onSucceeded: () => log.push('succeeded'),
    onSaved: (v: string) => {
      log.push(`saved:${v}`);
      drafts.cleared += 1; // the draft is cleared only here
    },
    onError: (e: unknown) => log.push(`error:${(e as Error).message}`),
  };
  const instant = async () => {};
  return { log, drafts, handlers, opts: { delay: 600, wait: instant } };
}

describe('order drawer save flow', () => {
  it('closes only after a successful save: success is reported, then the save is applied', async () => {
    const r = recorder();
    const ok = await submitAndClose(async () => 'state-1', r.handlers, r.opts);
    expect(ok).toBe(true);
    expect(r.log).toEqual(['succeeded', 'saved:state-1']);
    expect(r.drafts.cleared).toBe(1);
  });

  it('waits the check-state delay between success and closing', async () => {
    const waited: number[] = [];
    const r = recorder();
    await submitAndClose(async () => 'ok', r.handlers, { delay: 600, wait: async (ms) => { waited.push(ms); } });
    expect(waited).toEqual([600]);
  });

  it('on error the drawer stays open: no save, no close, no draft clearing', async () => {
    const r = recorder();
    const ok = await submitAndClose(async () => { throw new Error('Network problem'); }, r.handlers, r.opts);
    expect(ok).toBe(false);
    expect(r.log).toEqual(['error:Network problem']);
    expect(r.drafts.cleared).toBe(0);
  });

  it('a round that is locked is an error too, and the draft is kept', async () => {
    const r = recorder();
    await submitAndClose(async () => { throw new Error('Orders are locked for this round'); }, r.handlers, r.opts);
    expect(r.log.at(-1)).toBe('error:Orders are locked for this round');
    expect(r.drafts.cleared).toBe(0);
  });

  it('"No drink this time" uses the same save path', async () => {
    const r = recorder();
    const ok = await submitAndClose(async () => 'nodrink-state', r.handlers, r.opts);
    expect(ok).toBe(true);
    expect(r.log).toContain('saved:nodrink-state');
  });
});
