import { useMemo, useState } from 'react';
import { submitOrder, friendlyError } from '../lib/api';
import { loadDraft, saveDraft, type Draft } from '../lib/storage';
import type { OrderLine, RoundView, StateResponse } from '../shared/types';
import { formatVND } from '../shared/calc';
import OrderEditor from './OrderEditor';
import { CountUp, Drawer, ErrorBox } from './ui';

interface Props {
  state: StateResponse;
  me: string;
  deviceId: string;
  onSaved: (s: StateResponse) => void;
  onClose: () => void;
}

/** Order drawer (bottom sheet on phones): the existing editor. The draft is kept on this device until submitted. */
export default function OrderDrawer({ state, me, deviceId, onSaved, onClose }: Props) {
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
    <Drawer title={`Order for ${me}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-baseline justify-between gap-2 rounded-2xl bg-[#f4f3f6] px-4 py-3">
          <span className="text-sm font-semibold text-[#6b6770]">My subtotal</span>
          <span className="text-xl font-extrabold tabular-nums"><CountUp value={mine.subtotal} format={formatVND} /></span>
        </div>

        {!editable && <p className="font-semibold text-[#6b6770]">Orders are locked for this round.</p>}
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
      </div>
    </Drawer>
  );
}
