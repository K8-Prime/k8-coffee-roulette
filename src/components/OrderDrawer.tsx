import { useMemo, useState } from 'react';
import { submitOrder } from '../lib/api';
import { errorText } from '../lib/errors';
import { loadDraft, saveDraft, type Draft } from '../lib/storage';
import { submitAndClose } from '../lib/saveFlow';
import { useLang } from '../i18n/react';
import type { OrderLine, RoundView, SizeKey, StateResponse } from '../shared/types';
import { formatVND } from '../shared/calc';
import OrderEditor from './OrderEditor';
import { CountUp, Drawer, ErrorBox } from './ui';

export type SaveKind = 'order' | 'nodrink';

interface Props {
  state: StateResponse;
  /** The person whose order is being placed or edited (anyone can order for anyone). */
  person: string;
  deviceId: string;
  /** Called once the save succeeded and the check state has shown. The parent closes the drawer and shows the toast. */
  onSaved: (s: StateResponse, kind: SaveKind) => void;
  onClose: () => void;
  /** Drink and size to start with (from the menu). */
  preselect?: { drinkId: string; size: SizeKey };
}

/**
 * Order drawer (bottom sheet on phones): the existing editor. The draft is kept on this device until the save succeeds.
 * On success the drawer closes by itself (after a short check state). On error it stays open with the draft.
 */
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
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const editable = round.status === 'OPEN' && round.current;
  const dirty = JSON.stringify(draft.lines) !== JSON.stringify(serverLines) || draft.noDrink !== serverNoDrink;

  const handleChange = (lines: OrderLine[], noDrink: boolean) => {
    const next = { lines, noDrink };
    setDraft(next);
    saveDraft(round.id, person, next);
  };

  const submit = (lines: OrderLine[], noDrink: boolean) => {
    if (busy || done) return; // no double submit
    setBusy(true);
    setErr(null);
    void submitAndClose(
      () => submitOrder({ person, deviceId, items: lines, noDrink, roundId: round.id }),
      {
        onSucceeded: () => {
          setBusy(false);
          setDone(true);
        },
        onSaved: (next) => {
          // Only reached after a successful save: the draft is cleared here, never on error.
          saveDraft(round.id, person, null);
          onSaved(next, noDrink ? 'nodrink' : 'order');
        },
        onError: (e) => {
          setBusy(false);
          setErr(errorText(e, lang));
        },
      },
    );
  };

  return (
    <Drawer title={t('orderFor', { name: person })} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-baseline justify-between gap-2 rounded-2xl bg-[#EAF4FC] px-4 py-3">
          <span className="text-[14px] font-semibold text-[#5B6B80]">{t('subtotal')}</span>
          <span className="text-[length:var(--fs-card)] font-extrabold tabular-nums"><CountUp value={current.subtotal} format={formatVND} /></span>
        </div>

        {!editable && <p className="font-semibold text-[#5B6B80]">{t('lockedNote')}</p>}
        {err && <ErrorBox>{err}. {t('errDraftKept')}</ErrorBox>}

        <OrderEditor
          lines={draft.lines}
          noDrink={draft.noDrink}
          overrides={round.overrides}
          disabled={!editable}
          busy={busy}
          done={done}
          submitLabel={done ? t('orderSaved') : t('submitOrder')}
          onChange={handleChange}
          onSubmit={submit}
          preselect={preselect}
        />
        {!done && (
          <p className="text-center text-[14px] text-[#5B6B80]" aria-live="polite">
            {dirty ? t('unsavedChanges') : current.status === 'waiting' ? t('notSubmittedYet') : ''}
          </p>
        )}
      </div>
    </Drawer>
  );
}
