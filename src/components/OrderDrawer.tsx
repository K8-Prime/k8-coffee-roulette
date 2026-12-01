import { useMemo, useState } from 'react';
import { submitOrder } from '../lib/api';
import { errorText } from '../lib/errors';
import { loadDraft, saveDraft, type Draft } from '../lib/storage';
import { useLang } from '../i18n/react';
import type { OrderLine, RoundView, SizeKey, StateResponse } from '../shared/types';
import { formatVND } from '../shared/calc';
import OrderEditor from './OrderEditor';
import { CountUp, Drawer, ErrorBox } from './ui';

interface Props {
  state: StateResponse;
  /** The person whose order is being placed or edited (anyone can order for anyone). */
  person: string;
  deviceId: string;
  onSaved: (s: StateResponse) => void;
  onClose: () => void;
  /** Drink and size to start with (from the menu). */
  preselect?: { drinkId: string; size: SizeKey };
}

/** Order drawer (bottom sheet on phones): the existing editor. The draft is kept on this device until submitted. */
export default function OrderDrawer({ state, person, deviceId, onSaved, onClose, preselect }: Props) {
  const { t, lang } = useLang();
  const round: RoundView = state.round;
  const current = round.people.find((p) => p.name === person)!;
  const serverLines: OrderLine[] = useMemo(
    () => current.lines.map(({ linePrice: _p, ...l }) => l),
    [current.lines],
  );
  const serverNoDrink = current.status === 'nodrink';

  // Draft starts from the local draft if any, otherwise from the saved order.
  const [initial] = useState<Draft>(() => loadDraft(round.id, person) ?? { lines: serverLines, noDrink: serverNoDrink });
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
    saveDraft(round.id, person, next);
  };

  const submit = async (lines: OrderLine[], noDrink: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      const next = await submitOrder({ person, deviceId, items: lines, noDrink, roundId: round.id });
      saveDraft(round.id, person, null);
      onSaved(next);
      setSaved(t('orderSaved'));
    } catch (e) {
      setErr(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title={t('orderFor', { name: person })} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-baseline justify-between gap-2 rounded-2xl bg-[#EAF4FC] px-4 py-3">
          <span className="text-sm font-semibold text-[#5B6B80]">{t('subtotal')}</span>
          <span className="text-xl font-extrabold tabular-nums"><CountUp value={current.subtotal} format={formatVND} /></span>
        </div>

        {!editable && <p className="font-semibold text-[#5B6B80]">{t('lockedNote')}</p>}
        {err && <ErrorBox>{err}. {t('errDraftKept')}</ErrorBox>}

        <OrderEditor
          lines={draft.lines}
          noDrink={draft.noDrink}
          overrides={round.overrides}
          disabled={!editable}
          busy={busy}
          submitLabel={dirty ? t('submitOrder') : saved ? t('orderSubmitted') : t('submitOrder')}
          onChange={handleChange}
          onSubmit={submit}
          preselect={preselect}
        />
        <p className="text-center text-sm text-[#5B6B80]" aria-live="polite">
          {saved ?? (dirty ? t('unsavedChanges') : current.status === 'waiting' ? t('notSubmittedYet') : '')}
        </p>
      </div>
    </Drawer>
  );
}
