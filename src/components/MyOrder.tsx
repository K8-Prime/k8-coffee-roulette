import { useMemo, useState } from 'react';
import { submitOrder, friendlyError } from '../lib/api';
import { loadDraft, saveDraft, type Draft } from '../lib/storage';
import type { OrderLine, RoundView, StateResponse } from '../shared/types';
import { formatVND } from '../shared/calc';
import OrderEditor from './OrderEditor';
import { Card, CountUp, ErrorBox } from './ui';

interface Props {
  state: StateResponse;
  me: string;
  deviceId: string;
  onSaved: (s: StateResponse) => void;
  onChangeName: () => void;
}

/** "My order": the draft is kept on this device until submitted. */
export default function MyOrder({ state, me, deviceId, onSaved, onChangeName }: Props) {
  const round: RoundView = state.round;
  const mine = round.people.find((p) => p.name === me)!;
  const serverLines: OrderLine[] = useMemo(
    () => mine.lines.map(({ linePrice: _p, ...l }) => l),
    [mine.lines],
  );
  const serverNoDrink = mine.status === 'nodrink';

  // Draft starts from the local draft if any, otherwise from the saved order.
  const [initial] = useState<Draft>(() => loadDraft(round.id, me) ?? { lines: serverLines, noDrink: serverNoDrink });
  const [draft, setDraft] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const editable = round.status === 'OPEN' && round.current;
  const dirty = JSON.stringify(draft.lines) !== JSON.stringify(serverLines) || draft.noDrink !== serverNoDrink;

  const handleChange = (lines: OrderLine[], noDrink: boolean) => {
    const next = { lines, noDrink };
    setDraft(next);
    setSaved(null);
    saveDraft(round.id, me, next);
  };

  const submit = async (lines: OrderLine[], noDrink: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      const next = await submitOrder({ person: me, deviceId, items: lines, noDrink, roundId: round.id });
      saveDraft(round.id, me, null);
      onSaved(next);
      setSaved('Order saved ✓');
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight">My <span className="text-[#c93a31]">order</span></h2>
          <p className="text-[#6b6770]">Ordering as <strong className="text-[#262329]">{me}</strong></p>
        </div>
        <button className="btn min-h-[44px]" onClick={onChangeName}>Change name</button>
      </div>

      <div className="flex items-baseline justify-between gap-2 rounded-2xl bg-[#f4f3f6] px-4 py-3">
        <span className="text-sm font-semibold text-[#6b6770]">My subtotal</span>
        <span className="text-xl font-extrabold tabular-nums"><CountUp value={mine.subtotal} format={formatVND} /></span>
      </div>

      {err && <ErrorBox>{err}. Your draft is kept on this device — tap submit to try again.</ErrorBox>}

      <OrderEditor
        lines={draft.lines}
        noDrink={draft.noDrink}
        overrides={round.overrides}
        disabled={!editable}
        busy={busy}
        submitLabel={dirty ? 'Submit order' : saved ? 'Order submitted' : 'Submit order'}
        onChange={handleChange}
        onSubmit={submit}
      />
      <p className="text-center text-sm text-[#6b6770]" aria-live="polite">
        {saved ?? (dirty ? 'Unsaved changes (draft kept on this device)' : mine.status === 'waiting' ? 'Not submitted yet' : '')}
      </p>
    </Card>
  );
}
