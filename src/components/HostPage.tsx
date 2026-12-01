import { useMemo, useState, type FormEvent } from 'react';
import { Lock, Unlock, Shuffle, RotateCcw, Plus, Trash2 } from 'lucide-react';
import { Background, Card, ErrorBox, Modal, StatusBanner } from './ui';
import Board from './Board';
import OrderEditor from './OrderEditor';
import Wheel from './Wheel';
import { ApiError, friendlyError, hostAction } from '../lib/api';
import { usePolledState } from '../lib/usePolledState';
import { editablePrices, type EditablePrice } from '../shared/pricing';
import { computeSplit, formatVND } from '../shared/calc';
import type { OrderLine, RoundView, StateResponse } from '../shared/types';

const PIN_KEY = 'k8-host-pin';
const readPin = () => {
  try {
    return sessionStorage.getItem(PIN_KEY);
  } catch {
    return null;
  }
};
const storePin = (pin: string | null) => {
  try {
    if (pin) sessionStorage.setItem(PIN_KEY, pin);
    else sessionStorage.removeItem(PIN_KEY);
  } catch {
    /* storage blocked: the host simply re-enters the PIN */
  }
};

export default function HostPage() {
  const [pin, setPin] = useState<string | null>(readPin);
  const [viewId, setViewId] = useState<string | null>(null);
  const { state, setState, error, retry } = usePolledState(null, viewId);

  return (
    <>
      <Background />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6">
        <header>
          <h1 className="text-2xl font-extrabold tracking-tight">Host console</h1>
          <p className="text-white/85">K8 Coffee Roulette · organizer only</p>
        </header>
        {!pin || !state ? (
          <PinGate
            onOk={(p, s) => {
              storePin(p);
              setPin(p);
              setState(s);
            }}
          />
        ) : (
          <Console
            pin={pin}
            state={state}
            setState={setState}
            setViewId={setViewId}
            error={error}
            retry={retry}
            onAuthLost={() => {
              storePin(null);
              setPin(null);
            }}
          />
        )}
      </main>
    </>
  );
}

function PinGate({ onOk }: { onOk: (pin: string, state: StateResponse) => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const s = await hostAction(value.trim(), { action: 'verify' });
      onOk(value.trim(), s);
    } catch (e2) {
      setErr(e2 instanceof ApiError && e2.status === 401 ? 'Wrong PIN.' : friendlyError(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="pin" className="block font-semibold">Enter the host PIN</label>
        <input
          id="pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          className="min-h-[44px] w-full rounded-2xl border border-white/30 bg-white/10 px-4 text-white placeholder:text-white/60"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {err && <ErrorBox>{err}</ErrorBox>}
        <button className="btn btn-primary min-h-[44px] w-full" disabled={busy || !value.trim()}>
          {busy ? 'Checking…' : 'Unlock'}
        </button>
      </form>
    </Card>
  );
}

function Console({ pin, state, setState, setViewId, error, retry, onAuthLost }: {
  pin: string;
  state: StateResponse;
  setState: (s: StateResponse) => void;
  setViewId: (id: string | null) => void;
  error: string | null;
  retry: () => void;
  onAuthLost: () => void;
}) {
  const round: RoundView = state.round;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [wheelOpen, setWheelOpen] = useState(false);

  const act = async (body: Record<string, unknown>, okMsg?: string): Promise<boolean> => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      setState(await hostAction(pin, body));
      if (okMsg) setMsg(okMsg);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onAuthLost();
      else setErr(friendlyError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const confirmAct = (question: string, body: Record<string, unknown>, okMsg: string) => {
    if (window.confirm(question)) void act(body, okMsg);
  };

  const split = computeSplit(round.total);
  const readOnly = !round.current;

  return (
    <div className="space-y-4">
      <StatusBanner status={round.status} error={error} onRetry={retry} />
      {err && <ErrorBox>{err}</ErrorBox>}
      {msg && <p role="status" className="glass px-4 py-2 text-emerald-100">{msg}</p>}

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{round.title}</h2>
            <p className="text-sm text-white/85">
              {readOnly ? 'Past round (read-only)' : `Status: ${round.status}`} · {round.submitted}/11 submitted · total {formatVND(round.total)}
            </p>
          </div>
          {readOnly && (
            <button className="btn min-h-[44px]" onClick={() => setViewId(null)}>Back to current round</button>
          )}
        </div>

        <p className="rounded-2xl bg-white/10 px-4 py-3">
          {round.payers ? (
            <>
              Payers: <strong>{round.payers[0]}</strong> {formatVND(split.payer1)} · <strong>{round.payers[1]}</strong> {formatVND(split.payer2)}
            </>
          ) : (
            'Payers: not drawn yet'
          )}
          {split.surplus > 0 && (
            <span className="block">Surplus from Mr. Kim: <strong className="tabular-nums">{formatVND(split.surplus)}</strong></span>
          )}
        </p>

        {round.current && (
          <div className="flex flex-wrap gap-2">
            {round.status === 'OPEN' && (
              <button className="btn min-h-[44px]" disabled={busy} onClick={() => act({ action: 'lock' }, 'Round locked')}>
                <Lock className="mr-2 inline size-4" aria-hidden="true" />Lock round
              </button>
            )}
            {round.status === 'LOCKED' && (
              <>
                <button className="btn btn-primary min-h-[44px]" disabled={busy} onClick={() => {
                  void act({ action: 'draw' }, 'Payers drawn').then((ok) => { if (ok) setWheelOpen(true); });
                }}>
                  <Shuffle className="mr-2 inline size-4" aria-hidden="true" />Draw payers
                </button>
                <button className="btn min-h-[44px]" disabled={busy} onClick={() => act({ action: 'unlock' }, 'Round unlocked')}>
                  <Unlock className="mr-2 inline size-4" aria-hidden="true" />Unlock orders
                </button>
              </>
            )}
            {round.status === 'DRAWN' && (
              <button className="btn min-h-[44px]" disabled={busy} onClick={() => confirmAct('Reset the draw? The payers will be cleared and the round goes back to LOCKED.', { action: 'resetDraw' }, 'Draw reset')}>
                <RotateCcw className="mr-2 inline size-4" aria-hidden="true" />Reset draw
              </button>
            )}
            <button className="btn min-h-[44px]" disabled={busy} onClick={() => confirmAct('Start a new round? The current round will stay in History (read-only).', { action: 'newRound' }, 'New round started')}>
              <Plus className="mr-2 inline size-4" aria-hidden="true" />Start new round
            </button>
          </div>
        )}
      </Card>

      <section aria-label="Orders" className="space-y-3">
        <h2 className="text-lg font-bold">Orders</h2>
        <Board
          round={round}
          onEdit={round.current && round.status !== 'DRAWN' ? (name) => setEditing(name) : undefined}
        />
      </section>

      {editing && round.current && (
        <EditPersonModal
          name={editing}
          round={round}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (lines, noDrink) => {
            const ok = await act({ action: 'setOrder', person: editing, items: lines, noDrink }, `Saved ${editing}`);
            if (ok) setEditing(null);
          }}
        />
      )}

      {round.current && <PriceEditor overrides={round.overrides} disabled={busy} act={act} />}

      <Card className="space-y-2">
        <h2 className="text-lg font-bold">History</h2>
        <ul className="space-y-2">
          {state.history.map((h) => (
            <li key={h.id}>
              <button
                className={`btn min-h-[44px] w-full justify-between text-left ${h.id === round.id ? 'bg-white/25' : ''}`}
                onClick={() => setViewId(h.id)}
              >
                <span>{h.title}</span>
                <span className="text-sm text-white/85">
                  {h.status}{h.payers ? ` · ${h.payers.join(' & ')}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      {wheelOpen && round.payers && (
        <Wheel
          payers={round.payers}
          amounts={[split.payer1, split.payer2]}
          onDone={() => setWheelOpen(false)}
        />
      )}
    </div>
  );
}

function EditPersonModal({ name, round, busy, onClose, onSave }: {
  name: string;
  round: RoundView;
  busy: boolean;
  onClose: () => void;
  onSave: (lines: OrderLine[], noDrink: boolean) => void;
}) {
  const person = round.people.find((p) => p.name === name)!;
  const initialLines: OrderLine[] = useMemo(() => person.lines.map(({ linePrice: _p, ...l }) => l), [person]);
  return (
    <Modal title={`Edit order – ${name}`} onClose={onClose}>
      <OrderEditor
        lines={initialLines}
        noDrink={person.status === 'nodrink'}
        overrides={round.overrides}
        busy={busy}
        allowEmpty
        submitLabel={`Save for ${name}`}
        onSubmit={(lines, noDrink) => onSave(lines, noDrink)}
        extraActions={
          <button type="button" className="btn min-h-[44px] w-full" disabled={busy} onClick={() => onSave([], false)}>
            <Trash2 className="mr-2 inline size-4" aria-hidden="true" />Remove order
          </button>
        }
      />
    </Modal>
  );
}

function PriceEditor({ overrides, disabled, act }: {
  overrides: Record<string, number>;
  disabled: boolean;
  act: (body: Record<string, unknown>, okMsg?: string) => Promise<boolean>;
}) {
  const [filter, setFilter] = useState('');
  const rows = useMemo(() => editablePrices(), []);
  const shown = rows.filter((r) => r.label.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, 200);
  const overrideCount = Object.keys(overrides).length;

  return (
    <Card>
      <details>
        <summary className="cursor-pointer text-lg font-bold">Edit prices ({overrideCount} changed)</summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Search menu items"
              placeholder="Search menu item"
              className="min-h-[44px] flex-1 rounded-2xl border border-white/30 bg-white/10 px-4 text-white placeholder:text-white/60"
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
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {shown.map((row) => (
              <PriceRow key={row.key} row={row} current={overrides[row.key]} disabled={disabled} act={act} />
            ))}
          </div>
          <p className="text-xs text-white/85">Menu prices from Starbucks Vietnam printed menu — verify at store.</p>
        </div>
      </details>
    </Card>
  );
}

function PriceRow({ row, current, disabled, act }: {
  row: EditablePrice;
  current: number | undefined;
  disabled: boolean;
  act: (body: Record<string, unknown>, okMsg?: string) => Promise<boolean>;
}) {
  const effective = current ?? row.defaultPrice;
  const [value, setValue] = useState(String(effective));
  const changed = value !== String(effective);
  const valid = /^\d+$/.test(value) && Number(value) <= 10_000_000;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/5 p-2">
      <span className="min-w-[10rem] flex-1 text-sm">{row.label}</span>
      <input
        aria-label={`Price for ${row.label}`}
        inputMode="numeric"
        className="min-h-[44px] w-32 rounded-xl border border-white/30 bg-white/10 px-3 text-right text-white"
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
