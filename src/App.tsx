import { useEffect, useRef, useState } from 'react';
import { Coffee, Lock, Unlock } from 'lucide-react';
import { Background, ErrorBox, Reveal } from './components/ui';
import Board from './components/Board';
import OrderDrawer from './components/OrderDrawer';
import RaceCard from './components/RaceCard';
import Receipt from './components/Receipt';
import SectionNav from './components/SectionNav';
import { EditPersonDrawer, HistoryDrawer, HostBar, PinDialog, PricesDrawer, type HostAct } from './components/HostPanel';
import { ApiError, friendlyError, hostAction, startRace, submitOrder } from './lib/api';
import { getDeviceId, getMyName, saveDraft, setMyName } from './lib/storage';
import { usePolledState } from './lib/usePolledState';
import { PARTICIPANTS } from './shared/participants';
import type { RaceOptions } from './shared/eligibility';
import type { RoundView } from './shared/types';

const HOST_KEY = 'k8-host-pin';
/** Host mode ends after this long without any interaction. */
const IDLE_MS = 30 * 60 * 1000;

function readPin(): string | null {
  try {
    return sessionStorage.getItem(HOST_KEY);
  } catch {
    return null;
  }
}
function storePin(pin: string | null) {
  try {
    if (pin) sessionStorage.setItem(HOST_KEY, pin);
    else sessionStorage.removeItem(HOST_KEY);
  } catch {
    /* storage blocked: host mode simply needs the PIN again after a reload */
  }
}

type OpenDrawer = { kind: 'edit'; name: string } | { kind: 'prices' } | { kind: 'history' } | null;

const isHostPath = () => window.location.pathname.replace(/\/+$/, '') === '/host';

export default function App() {
  const [deviceId] = useState(() => getDeviceId());
  // This device's name: set once by tapping your own card on the order board.
  const [me, setMe] = useState<string | null>(() => {
    const saved = getMyName();
    return saved && (PARTICIPANTS as readonly string[]).includes(saved) ? saved : null;
  });
  const [orderOpen, setOrderOpen] = useState(false);
  const [orderErr, setOrderErr] = useState<string | null>(null);
  const [orderBusy, setOrderBusy] = useState(false);
  // Past rounds are read-only views selected from History.
  const [viewId, setViewId] = useState<string | null>(null);
  const { state, setState, error, retry } = usePolledState(deviceId, viewId);

  // Host mode: PIN lives in sessionStorage only.
  const [pin, setPin] = useState<string | null>(readPin);
  const [pinOpen, setPinOpen] = useState(isHostPath);
  const [drawer, setDrawer] = useState<OpenDrawer>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hostErr, setHostErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lastActive = useRef(Date.now());

  const round: RoundView | null = state?.round ?? null;
  const viewingCurrent = !!round && round.current;

  // /host is no longer a page: it redirects here and opens the PIN prompt.
  useEffect(() => {
    if (isHostPath()) window.history.replaceState(null, '', '/');
  }, []);

  // Host mode ends after 30 idle minutes.
  useEffect(() => {
    if (!pin) return;
    const touch = () => {
      lastActive.current = Date.now();
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((ev) => document.addEventListener(ev, touch, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - lastActive.current > IDLE_MS) exitHost('Host mode ended after 30 idle minutes.');
    }, 30_000);
    return () => {
      events.forEach((ev) => document.removeEventListener(ev, touch));
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  function exitHost(message: string | null) {
    storePin(null);
    setPin(null);
    setDrawer(null);
    setHostErr(null);
    setNotice(message);
  }

  /** Every host action goes through the same endpoint and PIN check as before. */
  const runHost: HostAct = async (body, okMsg) => {
    if (!pin) return false;
    setBusy(true);
    setHostErr(null);
    setNotice(null);
    try {
      setState(await hostAction(pin, body));
      if (okMsg) setNotice(okMsg);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) exitHost('Wrong PIN, or host mode expired. Unlock again.');
      else setHostErr(friendlyError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** Start race from the host bar, same endpoint and rules as the participant button. */
  const hostStartRace = async () => {
    if (!round) return;
    setBusy(true);
    setHostErr(null);
    setNotice(null);
    try {
      setState(await startRace({ roundId: round.id, deviceId }));
      setNotice('Race started');
    } catch (e) {
      setHostErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const setRaceOptions = (o: RaceOptions) => {
    void runHost(
      { action: 'setRaceOptions', excludeNoDrink: o.excludeNoDrink, excludeLastPayers: o.excludeLastPayers },
      'Race options saved',
    );
  };

  /** Tapping your own card's name on the order board: remember it on this device. */
  const claim = (name: string) => {
    setMyName(name);
    setMe(name);
  };

  const changeName = () => {
    setMyName(null);
    setMe(null);
    setOrderOpen(false);
  };

  /** "No drink" on your own card: saved straight away, same endpoint as the order editor. */
  const quickNoDrink = async () => {
    if (!round || !me) return;
    setOrderBusy(true);
    setOrderErr(null);
    try {
      const next = await submitOrder({ person: me, deviceId, items: [], noDrink: true, roundId: round.id });
      saveDraft(round.id, me, null);
      setState(next);
      setNotice(`${me}: no drink saved`);
    } catch (e) {
      setOrderErr(friendlyError(e));
    } finally {
      setOrderBusy(false);
    }
  };

  const pillText = !round
    ? 'Loading…'
    : round.race
      ? 'Race finished'
      : round.status === 'OPEN'
        ? 'Ordering open'
        : round.status === 'LOCKED'
          ? 'Orders locked'
          : 'Race finished';

  const line = hostErr ? { kind: 'err' as const, text: hostErr } : notice ? { kind: 'ok' as const, text: notice } : null;

  return (
    <>
      <Background />
      <main className="mx-auto max-w-[1280px] px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+104px)] sm:px-6 md:pb-10">
        <header className="flex flex-wrap items-center gap-3 pb-5">
          <div className="grid size-12 place-items-center rounded-2xl bg-[#262329] text-white" aria-hidden="true">
            <Coffee className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              K8 <span className="text-[#c93a31]">Coffee</span> Roulette
            </h1>
            {round && (
              <p className="truncate text-sm text-[#6b6770]">
                {round.title}
                {me && (
                  <>
                    {' · '}Ordering as <strong className="text-[#262329]">{me}</strong>{' · '}
                    <button type="button" className="font-semibold text-[#c93a31] underline-offset-4 hover:underline" onClick={changeName}>
                      Not you? Change
                    </button>
                  </>
                )}
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#262329] px-4 py-2 text-sm font-semibold text-white" role="status" aria-live="polite">
            <span className="size-2 rounded-full bg-[#f5645a]" aria-hidden="true" />
            {pillText}
          </span>
          <button
            type="button"
            className="btn size-11 min-h-[44px] min-w-[44px] px-0"
            aria-label={pin ? 'Exit host mode' : 'Enter host mode'}
            title={pin ? 'Exit host mode' : 'Host mode'}
            onClick={() => (pin ? exitHost(null) : setPinOpen(true))}
          >
            {pin ? <Unlock className="size-5" aria-hidden="true" /> : <Lock className="size-5" aria-hidden="true" />}
          </button>
        </header>

        {!round && !error && <div className="glass p-5">Loading the current round…</div>}
        {!round && error && <ErrorBox>{error}</ErrorBox>}
        {round && error && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-[#8f2a23]">
            <span>{error}</span>
            <button className="btn min-h-[44px]" onClick={retry}>Retry</button>
          </div>
        )}

        {round && (
          <>
            {viewId && (
              <div className="glass mb-4 flex flex-wrap items-center justify-between gap-2 p-4">
                <p className="font-semibold">Past round (read-only): {round.title}</p>
                <button className="btn min-h-[44px]" onClick={() => setViewId(null)}>Back to current round</button>
              </div>
            )}

            {pin && (
              <Reveal className="mb-4 space-y-2">
                <HostBar
                  round={round}
                  busy={busy}
                  act={runHost}
                  startRace={hostStartRace}
                  onPrices={() => setDrawer({ kind: 'prices' })}
                  onHistory={() => setDrawer({ kind: 'history' })}
                  onExit={() => exitHost(null)}
                />
                {line && (
                  <p role={line.kind === 'err' ? 'alert' : 'status'} className={`px-2 text-sm font-semibold ${line.kind === 'err' ? 'text-[#8f2a23]' : 'text-[#6b6770]'}`}>
                    {line.text}
                  </p>
                )}
              </Reveal>
            )}

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {/* Race: full-width row on top of the dashboard */}
              <Reveal i={0} id="section-race" className="md:col-span-2 md:col-start-1 md:row-start-1 lg:col-span-3 lg:col-start-1 lg:row-start-1">
                <RaceCard
                  round={round}
                  deviceId={deviceId}
                  onStarted={setState}
                  onSetOptions={pin && viewingCurrent ? setRaceOptions : undefined}
                />
              </Reveal>

              {/* Order board: two thirds on desktop */}
              <Reveal i={1} id="section-board" className="md:col-span-2 md:col-start-1 md:row-start-2 lg:col-span-2 lg:col-start-1 lg:row-start-2">
                <div className="mb-3 flex items-end justify-between gap-2">
                  <h2 className="text-2xl font-extrabold tracking-tight">Order <span className="text-[#c93a31]">board</span></h2>
                </div>
                {orderErr && <ErrorBox>{orderErr}</ErrorBox>}
                <Board
                  round={round}
                  me={me}
                  canOrder={round.status === 'OPEN' && round.current}
                  busy={orderBusy}
                  onClaim={claim}
                  onOrder={() => setOrderOpen(true)}
                  onNoDrink={quickNoDrink}
                  host={pin && round.current ? {
                    canEdit: round.status !== 'DRAWN',
                    busy,
                    onEdit: (name) => setDrawer({ kind: 'edit', name }),
                    onNoDrink: (name) => void runHost({ action: 'setOrder', person: name, noDrink: true, items: [] }, `Marked ${name} as no drink`),
                    onRemove: (name) => void runHost({ action: 'setOrder', person: name, noDrink: false, items: [] }, `Removed ${name}'s order`),
                  } : undefined}
                />
              </Reveal>

              {/* Receipt: one third on desktop */}
              <Reveal i={2} id="section-receipt" className="md:col-span-2 md:col-start-1 md:row-start-3 lg:col-span-1 lg:col-start-3 lg:row-start-2">
                <Receipt round={round} />
              </Reveal>
            </div>
          </>
        )}

        <footer className="pt-8 text-center text-xs text-[#6b6770]">
          Menu prices from Starbucks Vietnam printed menu — verify at store.
        </footer>
      </main>

      {round && me && <SectionNav />}

      {orderOpen && me && state && round && (
        <OrderDrawer state={state} me={me} deviceId={deviceId} onSaved={setState} onClose={() => setOrderOpen(false)} />
      )}

      {pinOpen && !pin && (
        <PinDialog
          onOk={(p, s) => {
            storePin(p);
            setPin(p);
            setState(s);
            setPinOpen(false);
            setNotice('Host mode on');
            lastActive.current = Date.now();
          }}
          onClose={() => setPinOpen(false)}
        />
      )}

      {pin && round && drawer?.kind === 'edit' && round.people.some((p) => p.name === drawer.name) && (
        <EditPersonDrawer round={round} name={drawer.name} busy={busy} act={runHost} onClose={() => setDrawer(null)} />
      )}
      {pin && round && drawer?.kind === 'prices' && (
        <PricesDrawer overrides={round.overrides} disabled={busy || !round.current} act={runHost} onClose={() => setDrawer(null)} />
      )}
      {pin && round && state && drawer?.kind === 'history' && (
        <HistoryDrawer state={state} currentId={round.id} onView={(id) => setViewId(id)} onClose={() => setDrawer(null)} />
      )}
    </>
  );
}
