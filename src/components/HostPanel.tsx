// Host tools, shown inline when host mode is on: header controls, and drawers for prices, history and editing.
import { useMemo, useState, type FormEvent } from 'react';
import { Lock, Unlock, RotateCcw, Plus, Trash2, Flag, History as HistoryIcon, Tag, LogOut } from 'lucide-react';
import { ApiError, hostAction } from '../lib/api';
import { errorText } from '../lib/errors';
import { useLang } from '../i18n/react';
import type { Key } from '../i18n/en';
import { editablePrices, type EditablePrice } from '../shared/pricing';
import { formatVND } from '../shared/calc';
import { PARTICIPANTS } from '../shared/participants';
import type { OrderLine, RoundView, StateResponse } from '../shared/types';
import OrderEditor from './OrderEditor';
import { Drawer, ErrorBox, Modal } from './ui';

export type HostAct = (body: Record<string, unknown>, okMsg?: string) => Promise<boolean>;

/** PIN prompt. Same server check and rate limit as before. */
export function PinDialog({ onOk, onClose }: { onOk: (pin: string, state: StateResponse) => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const pin = value.trim();
    if (!pin) return;
    setBusy(true);
    setErr(null);
    try {
      const s = await hostAction(pin, { action: 'verify' });
      onOk(pin, s);
    } catch (e2) {
      setErr(e2 instanceof ApiError && e2.status === 401 ? t('errWrongPin') : errorText(e2, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('hostTitle')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="pin" className="block font-semibold">{t('pinPrompt')}</label>
        <input
          id="pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          className="min-h-[44px] w-full px-4"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {err && <ErrorBox>{err}</ErrorBox>}
        <p className="text-[14px] text-[#5B6B80]">{t('pinHint')}</p>
        <button className="btn btn-primary min-h-[44px] w-full" disabled={busy || !value.trim()}>
          {busy ? t('pinChecking') : t('pinUnlock')}
        </button>
      </form>
    </Modal>
  );
}

/** Host controls row, shown under the header when host mode is on. */
export function HostBar({ round, busy, act, startRace, onPrices, onHistory, onExit }: {
  round: RoundView;
  busy: boolean;
  act: HostAct;
  startRace: () => void;
  onPrices: () => void;
  onHistory: () => void;
  onExit: () => void;
}) {
  const { t } = useLang();
  const editable = round.current;
  const canStartRace = editable && !round.race && round.status !== 'DRAWN' && round.submitted === PARTICIPANTS.length;
  return (
    <div className="glass-bar flex flex-wrap items-center gap-2 rounded-[24px] p-3 sm:p-4" aria-label={t('hostControls')}>
      <span className="mr-1 text-[14px] font-bold uppercase tracking-wide text-[#2B79B5]">{t('hostLabel')}</span>
      {editable && round.status === 'OPEN' && (
        <button className="btn min-h-[44px]" disabled={busy} onClick={() => act({ action: 'lock' }, t('msgRoundLocked'))}>
          <Lock className="mr-1 size-4" aria-hidden="true" />{t('lockOrders')}
        </button>
      )}
      {editable && round.status === 'LOCKED' && (
        <button className="btn min-h-[44px]" disabled={busy} onClick={() => act({ action: 'unlock' }, t('msgUnlocked'))}>
          <Unlock className="mr-1 size-4" aria-hidden="true" />{t('unlockOrders')}
        </button>
      )}
      {editable && (
        <button className="btn btn-primary min-h-[44px]" disabled={busy || !canStartRace} onClick={startRace}>
          <Flag className="mr-1 size-4" aria-hidden="true" />{t('startRace')}
        </button>
      )}
      {round.race && (
        <button
          className="btn min-h-[44px]"
          disabled={busy}
          onClick={() => {
            if (window.confirm(t('confirmResetRace'))) void act({ action: 'resetRace' }, t('msgRaceReset'));
          }}
        >
          <RotateCcw className="mr-1 size-4" aria-hidden="true" />{t('confirmResetRaceShort')}
        </button>
      )}
      {editable && (
        <button
          className="btn min-h-[44px]"
          disabled={busy}
          onClick={() => {
            if (window.confirm(t('confirmNewRound'))) void act({ action: 'newRound' }, t('msgNewRound'));
          }}
        >
          <Plus className="mr-1 size-4" aria-hidden="true" />{t('newRound')}
        </button>
      )}
      <button className="btn min-h-[44px]" onClick={onPrices}>
        <Tag className="mr-1 size-4" aria-hidden="true" />{t('editPrices')}
      </button>
      <button className="btn min-h-[44px]" onClick={onHistory}>
        <HistoryIcon className="mr-1 size-4" aria-hidden="true" />{t('history')}
      </button>
      <button className="btn ml-auto min-h-[44px]" onClick={onExit}>
        <LogOut className="mr-1 size-4" aria-hidden="true" />{t('hostExit')}
      </button>
    </div>
  );
}

export function EditPersonDrawer({ round, name, busy, act, onClose }: {
  round: RoundView; name: string; busy: boolean; act: HostAct; onClose: () => void;
}) {
  const { t } = useLang();
  const person = round.people.find((p) => p.name === name)!;
  const initialLines: OrderLine[] = useMemo(() => person.lines.map(({ linePrice: _p, ...l }) => l), [person]);
  return (
    <Drawer title={t('editOrderTitle', { name })} onClose={onClose}>
      <OrderEditor
        lines={initialLines}
        noDrink={person.status === 'nodrink'}
        overrides={round.overrides}
        busy={busy}
        allowEmpty
        submitLabel={t('saveFor', { name })}
        onSubmit={async (lines, noDrink) => {
          const ok = await act({ action: 'setOrder', person: name, items: lines, noDrink }, t('msgSaved', { name }));
          if (ok) onClose();
        }}
        extraActions={
          <button type="button" className="btn min-h-[44px] w-full" disabled={busy} onClick={async () => {
            const ok = await act({ action: 'setOrder', person: name, items: [], noDrink: false }, t('msgRemovedOrder', { name }));
            if (ok) onClose();
          }}>
            <Trash2 className="mr-2 inline size-4" aria-hidden="true" />{t('removeOrder')}
          </button>
        }
      />
    </Drawer>
  );
}

export function PricesDrawer({ overrides, disabled, act, onClose }: {
  overrides: Record<string, number>; disabled: boolean; act: HostAct; onClose: () => void;
}) {
  const { t } = useLang();
  const [filter, setFilter] = useState('');
  const rows = useMemo(() => editablePrices(), []);
  const shown = rows.filter((r) => r.label.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, 200);
  const overrideCount = Object.keys(overrides).length;

  return (
    <Drawer title={t('pricesTitle', { count: overrideCount })} onClose={onClose}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <input
            aria-label={t('searchMenu')}
            placeholder={t('searchMenu')}
            className="min-h-[44px] min-w-0 flex-1 px-4"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button
            className="btn min-h-[44px]"
            disabled={disabled || overrideCount === 0}
            onClick={() => {
              if (window.confirm(t('confirmResetPrices'))) void act({ action: 'resetPrices' }, t('msgPricesReset'));
            }}
          >
            {t('resetOfficial')}
          </button>
        </div>
        <div className="space-y-2">
          {shown.map((row) => (
            <PriceRow key={row.key} row={row} current={overrides[row.key]} disabled={disabled} act={act} />
          ))}
        </div>
        <p className="text-[14px] text-[#5B6B80]">{t('footerPrices')}</p>
      </div>
    </Drawer>
  );
}

function PriceRow({ row, current, disabled, act }: {
  row: EditablePrice;
  current: number | undefined;
  disabled: boolean;
  act: HostAct;
}) {
  const { t } = useLang();
  const effective = current ?? row.defaultPrice;
  const [value, setValue] = useState(String(effective));
  const changed = value !== String(effective);
  const valid = /^\d+$/.test(value) && Number(value) <= 10_000_000;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2">
      <span className="min-w-[10rem] flex-1 text-[14px]">{row.label}</span>
      <input
        aria-label={t('priceFor', { label: row.label })}
        inputMode="numeric"
        className="min-h-[44px] w-32 px-3 text-right"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
      />
      <button className="btn min-h-[44px]" disabled={disabled || !changed || !valid} onClick={() => void act({ action: 'setPrice', key: row.key, price: Number(value) }, t('msgPriceSaved'))}>
        {t('save')}
      </button>
      {current !== undefined && (
        <button className="btn min-h-[44px]" disabled={disabled} onClick={() => void act({ action: 'setPrice', key: row.key, price: null }, t('msgPriceReset'))}>
          {t('resetPrice', { price: formatVND(row.defaultPrice) })}
        </button>
      )}
    </div>
  );
}

const STATUS_KEY: Record<string, Key> = { OPEN: 'histOpen', LOCKED: 'histLocked', DRAWN: 'histDrawn' };

export function HistoryDrawer({ state, currentId, onView, onClose }: {
  state: StateResponse; currentId: string; onView: (id: string) => void; onClose: () => void;
}) {
  const { t } = useLang();
  return (
    <Drawer title={t('historyTitle')} onClose={onClose}>
      <ul className="space-y-2">
        {state.history.map((h) => (
          <li key={h.id}>
            <button
              className={`btn w-full justify-between text-left ${h.id === currentId ? 'bg-[#15283D] text-white' : ''}`}
              onClick={() => { onView(h.id); onClose(); }}
            >
              <span className="min-w-0 truncate">{h.title}</span>
              <span className="shrink-0 text-[14px] opacity-80">
                {t(STATUS_KEY[h.status] ?? 'histOpen')}{h.payers ? ` · ${h.payers.join(' & ')}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}
