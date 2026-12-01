// Host tools, shown inline when host mode is on: header controls, and drawers for prices, history and editing.
import { useMemo, useState, type FormEvent } from 'react';
import { Lock, Unlock, RotateCcw, Plus, Trash2, Flag, History as HistoryIcon, Tag, LogOut } from 'lucide-react';
import { ApiError, friendlyError, hostAction } from '../lib/api';
import { editablePrices, type EditablePrice } from '../shared/pricing';
import { formatVND } from '../shared/calc';
import { PARTICIPANTS } from '../shared/participants';
import type { OrderLine, RoundView, StateResponse } from '../shared/types';
import OrderEditor from './OrderEditor';
import { Drawer, ErrorBox, Modal } from './ui';

export type HostAct = (body: Record<string, unknown>, okMsg?: string) => Promise<boolean>;

/** PIN prompt. Same server check and rate limit as before. */
export function PinDialog({ onOk, onClose }: { onOk: (pin: string, state: StateResponse) => void; onClose: () => void }) {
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
      setErr(e2 instanceof ApiError && e2.status === 401 ? 'Wrong PIN.' : friendlyError(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Host mode" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="pin" className="block font-semibold">Enter the host PIN</label>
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
        <p className="text-xs text-[#6b6770]">Host mode ends when this tab closes, after 30 idle minutes, or with “Exit host mode”.</p>
        <button className="btn btn-primary min-h-[44px] w-full" disabled={busy || !value.trim()}>
          {busy ? 'Checking…' : 'Unlock host mode'}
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
  const editable = round.current;
  const canStartRace = editable && !round.race && round.status !== 'DRAWN' && round.submitted === PARTICIPANTS.length;
  return (
    <div className="glass flex flex-wrap items-center gap-2 p-3 sm:p-4" aria-label="Host controls">
      <span className="mr-1 text-sm font-bold uppercase tracking-wide text-[#c93a31]">Host</span>
      {editable && round.status === 'OPEN' && (
        <button className="btn min-h-[44px]" disabled={busy} onClick={() => act({ action: 'lock' }, 'Round locked')}>
          <Lock className="mr-1 size-4" aria-hidden="true" />Lock orders
        </button>
      )}
      {editable && round.status === 'LOCKED' && (
        <button className="btn min-h-[44px]" disabled={busy} onClick={() => act({ action: 'unlock' }, 'Orders unlocked')}>
          <Unlock className="mr-1 size-4" aria-hidden="true" />Unlock orders
        </button>
      )}
      {editable && (
        <button className="btn btn-primary min-h-[44px]" disabled={busy || !canStartRace} onClick={startRace}>
          <Flag className="mr-1 size-4" aria-hidden="true" />Start race
        </button>
      )}
      {round.race && (
        <button
          className="btn min-h-[44px]"
          disabled={busy}
          onClick={() => {
            if (window.confirm('Reset the race? The race and the payers will be cleared, and the round goes back to LOCKED so a new race can be started.')) {
              void act({ action: 'resetRace' }, 'Race reset');
            }
          }}
        >
          <RotateCcw className="mr-1 size-4" aria-hidden="true" />Reset race
        </button>
      )}
      {editable && (
        <button
          className="btn min-h-[44px]"
          disabled={busy}
          onClick={() => {
            if (window.confirm('Start a new round? The current round will stay in History (read-only).')) {
              void act({ action: 'newRound' }, 'New round started');
            }
          }}
        >
          <Plus className="mr-1 size-4" aria-hidden="true" />New round
        </button>
      )}
      <button className="btn min-h-[44px]" onClick={onPrices}>
        <Tag className="mr-1 size-4" aria-hidden="true" />Edit prices
      </button>
      <button className="btn min-h-[44px]" onClick={onHistory}>
        <HistoryIcon className="mr-1 size-4" aria-hidden="true" />History
      </button>
      <button className="btn min-h-[44px] ml-auto" onClick={onExit}>
        <LogOut className="mr-1 size-4" aria-hidden="true" />Exit host mode
      </button>
    </div>
  );
}

export function EditPersonDrawer({ round, name, busy, act, onClose }: {
  round: RoundView; name: string; busy: boolean; act: HostAct; onClose: () => void;
}) {
  const person = round.people.find((p) => p.name === name)!;
  const initialLines: OrderLine[] = useMemo(() => person.lines.map(({ linePrice: _p, ...l }) => l), [person]);
  return (
    <Drawer title={`Edit order – ${name}`} onClose={onClose}>
      <OrderEditor
        lines={initialLines}
        noDrink={person.status === 'nodrink'}
        overrides={round.overrides}
        busy={busy}
        allowEmpty
        submitLabel={`Save for ${name}`}
        onSubmit={async (lines, noDrink) => {
          const ok = await act({ action: 'setOrder', person: name, items: lines, noDrink }, `Saved ${name}`);
          if (ok) onClose();
        }}
        extraActions={
          <button type="button" className="btn min-h-[44px] w-full" disabled={busy} onClick={async () => {
            const ok = await act({ action: 'setOrder', person: name, items: [], noDrink: false }, `Removed ${name}'s order`);
            if (ok) onClose();
          }}>
            <Trash2 className="mr-2 inline size-4" aria-hidden="true" />Remove order
          </button>
        }
      />
    </Drawer>
  );
}

export function PricesDrawer({ overrides, disabled, act, onClose }: {
  overrides: Record<string, number>; disabled: boolean; act: HostAct; onClose: () => void;
}) {
  const [filter, setFilter] = useState('');
  const rows = useMemo(() => editablePrices(), []);
  const shown = rows.filter((r) => r.label.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, 200);
  const overrideCount = Object.keys(overrides).length;

  return (
    <Drawer title={`Edit prices (${overrideCount} changed)`} onClose={onClose}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="Search menu items"
            placeholder="Search menu item"
            className="min-h-[44px] min-w-0 flex-1 px-4"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button
            className="btn min-h-[44px]"
            disabled={disabled || overrideCount === 0}
            onClick={() => {
              if (window.confirm('Reset ALL prices to the official menu?')) void act({ action: 'resetPrices' }, 'Prices reset to official menu');
            }}
          >
            Reset to official menu
          </button>
        </div>
        <div className="space-y-2">
          {shown.map((row) => (
            <PriceRow key={row.key} row={row} current={overrides[row.key]} disabled={disabled} act={act} />
          ))}
        </div>
        <p className="text-xs text-[#6b6770]">Menu prices from Starbucks Vietnam printed menu — verify at store.</p>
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
  const effective = current ?? row.defaultPrice;
  const [value, setValue] = useState(String(effective));
  const changed = value !== String(effective);
  const valid = /^\d+$/.test(value) && Number(value) <= 10_000_000;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2">
      <span className="min-w-[10rem] flex-1 text-sm">{row.label}</span>
      <input
        aria-label={`Price for ${row.label}`}
        inputMode="numeric"
        className="min-h-[44px] w-32 px-3 text-right"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
      />
      <button className="btn min-h-[44px]" disabled={disabled || !changed || !valid} onClick={() => void act({ action: 'setPrice', key: row.key, price: Number(value) }, 'Price saved')}>
        Save
      </button>
      {current !== undefined && (
        <button className="btn min-h-[44px]" disabled={disabled} onClick={() => void act({ action: 'setPrice', key: row.key, price: null }, 'Price reset')}>
          Reset ({formatVND(row.defaultPrice)})
        </button>
      )}
    </div>
  );
}

export function HistoryDrawer({ state, currentId, onView, onClose }: {
  state: StateResponse; currentId: string; onView: (id: string) => void; onClose: () => void;
}) {
  return (
    <Drawer title="History" onClose={onClose}>
      <ul className="space-y-2">
        {state.history.map((h) => (
          <li key={h.id}>
            <button
              className={`btn w-full justify-between text-left ${h.id === currentId ? 'bg-[#262329] text-white' : ''}`}
              onClick={() => { onView(h.id); onClose(); }}
            >
              <span className="min-w-0 truncate">{h.title}</span>
              <span className="shrink-0 text-sm opacity-80">
                {h.status}{h.payers ? ` · ${h.payers.join(' & ')}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}
