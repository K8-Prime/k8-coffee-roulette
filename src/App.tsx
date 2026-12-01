import { useEffect, useRef, useState } from 'react';
import { Coffee, Lock, Unlock } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import MenuPage from './components/MenuPage';
import { Background, ErrorBox, Reveal, EASE } from './components/ui';
import Board from './components/Board';
import OrderDrawer from './components/OrderDrawer';
import RaceCard from './components/RaceCard';
import Receipt from './components/Receipt';
import SectionNav from './components/SectionNav';
import LanguageSwitch from './components/LanguageSwitch';
import { EditPersonDrawer, HistoryDrawer, HostBar, PinDialog, PricesDrawer, type HostAct } from './components/HostPanel';
import { ApiError, hostAction, startRace, submitOrder } from './lib/api';
import { errorText } from './lib/errors';
import { getDeviceId, saveDraft } from './lib/storage';
import { usePolledState } from './lib/usePolledState';
import { useLang } from './i18n/react';
import type { RaceOptions } from './shared/eligibility';
import type { RoundView, SizeKey } from './shared/types';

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

/** A section heading that fades and rises into view once. */
function SectionTitle({ a, b, id }: { a: string; b: string; id?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.h2
      id={id}
      className="mb-3 text-[length:var(--fs-title)] font-extrabold tracking-tight"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.6 }}
      transition={{ duration: 0.6, ease: EASE }}
    >
      {a} <span className="text-[#2B79B5]">{b}</span>
    </motion.h2>
  );
}

export default function App() {
  const { t, lang } = useLang();
  const [deviceId] = useState(() => getDeviceId());
  const [orderFor, setOrderFor] = useState<string | null>(null);
  // Drink and size chosen on the menu, for the order drawer to start with.
  const [orderPre, setOrderPre] = useState<{ drinkId: string; size: SizeKey } | null>(null);
  // Two pages: the Coffee run (default) and the Menu, which has its own URL hash so it can be shared.
  const reduce = useReducedMotion();
  const [page, setPage] = useState<'run' | 'menu'>(() => (window.location.hash === '#menu' ? 'menu' : 'run'));
  useEffect(() => {
    const sync = () => setPage(window.location.hash === '#menu' ? 'menu' : 'run');
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);
  const goPage = (next: 'run' | 'menu') => {
    if (next === 'menu') window.location.hash = 'menu';
    else window.history.pushState(null, '', window.location.pathname);
    setPage(next);
  };
  const pickFromMenu = (name: string, drinkId: string, size: SizeKey) => {
    setOrderPre({ drinkId, size });
    setOrderFor(name);
  };
  const [orderErr, setOrderErr] = useState<string | null>(null);
  const [orderBusy, setOrderBusy] = useState(false);
  // Toast after a successful save, and the soft glow on that person's card.
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [flash, setFlash] = useState<{ id: number; name: string } | null>(null);
  const announce = (kind: 'order' | 'nodrink', name: string) => {
    const id = Date.now();
    setToast({ id, text: kind === 'nodrink' ? t('toastNoDrinkSaved', { name }) : t('toastOrderSaved', { name }) });
    setFlash({ id, name });
    // Bring the card into view if it is off-screen (no scroll animation under reduced motion).
    window.setTimeout(() => {
      const el = document.querySelector(`[data-person="${CSS.escape(name)}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    }, 350);
  };
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 1200);
    return () => window.clearTimeout(timer);
  }, [flash]);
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
      if (Date.now() - lastActive.current > IDLE_MS) exitHost('idle');
    }, 30_000);
    return () => {
      events.forEach((ev) => document.removeEventListener(ev, touch));
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  /** Leaving host mode. `reason` 'idle' shows the idle notice; otherwise nothing extra is shown. */
  function exitHost(reason: 'idle' | 'expired' | null) {
    storePin(null);
    setPin(null);
    setDrawer(null);
    setHostErr(null);
    setNotice(reason === 'idle' ? t('msgIdle') : reason === 'expired' ? t('msgPinExpired') : null);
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
      if (e instanceof ApiError && e.status === 401) exitHost('expired');
      else setHostErr(errorText(e, lang));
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
      setNotice(t('msgRaceStarted'));
    } catch (e) {
      setHostErr(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  };

  const setRaceOptions = (o: RaceOptions) => {
    void runHost(
      { action: 'setRaceOptions', excludeNoDrink: o.excludeNoDrink, excludeLastPayers: o.excludeLastPayers },
      t('msgOptionsSaved'),
    );
  };

  /** "No drink" on a person's card: saved straight away, same endpoint as the order editor. */
  const quickNoDrink = async (name: string) => {
    if (!round) return;
    setOrderBusy(true);
    setOrderErr(null);
    try {
      const next = await submitOrder({ person: name, deviceId, items: [], noDrink: true, roundId: round.id });
      saveDraft(round.id, name, null);
      setState(next);
      announce('nodrink', name);
    } catch (e) {
      setOrderErr(errorText(e, lang));
    } finally {
      setOrderBusy(false);
    }
  };

  const pillText = !round
    ? t('pillLoading')
    : round.race
      ? t('pillFinished')
      : round.status === 'OPEN'
        ? t('pillOpen')
        : round.status === 'LOCKED'
          ? t('pillLocked')
          : t('pillFinished');

  const line = hostErr ? { kind: 'err' as const, text: hostErr } : notice ? { kind: 'ok' as const, text: notice } : null;

  return (
    <>
      <Background />
      <div className="mx-auto w-[min(92vw,1680px)] min-[1680px]:w-[min(94vw,2240px)] pb-[calc(env(safe-area-inset-bottom)+104px)] pt-4 md:pb-10">
        <header className="glass-bar sticky top-3 z-30 mb-5 flex flex-wrap items-center gap-3 rounded-[28px] p-3 sm:p-4">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#214A75] text-white" aria-hidden="true">
            <Coffee className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[length:var(--fs-app)] font-extrabold tracking-tight">
              {t('titleK8')} <span className="text-[#2B79B5]">{t('titleCoffee')}</span> {t('titleRoulette')}
            </h1>
            {round && <p className="truncate text-[14px] text-[#5B6B80]">{round.title}</p>}
          </div>
          <div role="tablist" aria-label={t('tabRun')} className="glass-bar inline-flex gap-1 rounded-full p-1">
            {(['run', 'menu'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={page === p}
                className={`min-h-[44px] rounded-full px-4 text-[14px] font-semibold transition-colors ${page === p ? 'bg-[#15283D] text-white' : 'text-[#22344A] hover:bg-white/80'}`}
                onClick={() => goPage(p)}
              >
                {p === 'run' ? t('tabRun') : t('tabMenu')}
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#15283D] px-4 py-2 text-[14px] font-semibold text-white" role="status" aria-live="polite">
            <span className="size-2 rounded-full bg-[#66AEDC]" aria-hidden="true" />
            {pillText}
          </span>
          <LanguageSwitch />
          <button
            type="button"
            className="btn size-11 min-h-[44px] min-w-[44px] px-0"
            aria-label={pin ? t('hostExit') : t('hostEnter')}
            title={pin ? t('hostExit') : t('hostTitle')}
            onClick={() => (pin ? exitHost(null) : setPinOpen(true))}
          >
            {pin ? <Unlock className="size-5" aria-hidden="true" /> : <Lock className="size-5" aria-hidden="true" />}
          </button>
        </header>

        {!round && !error && <div className="glass p-5">{t('loadingRound')}</div>}
        {!round && error && <ErrorBox>{error}</ErrorBox>}
        {round && error && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-[14px] text-[#8f2a23]">
            <span>{error}</span>
            <button className="btn min-h-[44px]" onClick={retry}>{t('retry')}</button>
          </div>
        )}

        <AnimatePresence mode="wait">
        {page === 'run' && round && (
          <motion.div key="run" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: reduce ? 0 : 0.3 }}>
          <>
            {viewId && (
              <div className="glass mb-4 flex flex-wrap items-center justify-between gap-2 p-4">
                <p className="font-semibold">{t('pastRound', { title: round.title })}</p>
                <button className="btn min-h-[44px]" onClick={() => setViewId(null)}>{t('backToCurrent')}</button>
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
                  <p role={line.kind === 'err' ? 'alert' : 'status'} className={`px-2 text-[14px] font-semibold ${line.kind === 'err' ? 'text-[#8f2a23]' : 'text-[#5B6B80]'}`}>
                    {line.text}
                  </p>
                )}
              </Reveal>
            )}

            {/* Layout: race on top; then the order board and the receipt (about 70 / 30 on wide screens). */}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,64fr)_minmax(0,36fr)] min-[1920px]:grid-cols-[minmax(0,1fr)_520px]">
              <Reveal i={0} id="section-race" className="md:col-span-2 xl:col-span-2">
                <RaceCard
                  round={round}
                  deviceId={deviceId}
                  onStarted={setState}
                  onSetOptions={pin && viewingCurrent ? setRaceOptions : undefined}
                />
              </Reveal>

              <Reveal i={1} id="section-board" className="md:col-span-2 xl:col-span-1">
                <SectionTitle a={t('boardTitleA')} b={t('boardTitleB')} />
                {orderErr && <ErrorBox>{orderErr}</ErrorBox>}
                <Board
                  round={round}
                  canOrder={round.status === 'OPEN' && round.current}
                  busy={orderBusy}
                  onOrder={(name) => { setOrderPre(null); setOrderFor(name); }}
                  onNoDrink={(name) => void quickNoDrink(name)}
                  flashName={reduce ? null : flash?.name ?? null}
                  host={pin && round.current ? {
                    canEdit: round.status !== 'DRAWN',
                    busy,
                    onEdit: (name) => setDrawer({ kind: 'edit', name }),
                    onNoDrink: (name) => void runHost({ action: 'setOrder', person: name, noDrink: true, items: [] }, t('msgMarkedNoDrink', { name })),
                    onRemove: (name) => void runHost({ action: 'setOrder', person: name, noDrink: false, items: [] }, t('msgRemovedOrder', { name })),
                  } : undefined}
                />
              </Reveal>

              <Reveal i={2} id="section-receipt" className="md:col-span-2 xl:col-span-1 min-[1920px]:col-span-1 min-[1920px]:col-start-2 xl:sticky xl:top-28 xl:self-start">
                <Receipt round={round} />
              </Reveal>
            </div>
          </>
          </motion.div>
        )}
        {page === 'menu' && (round ? (
          <MenuPage key="menu" round={round} canOrder={round.status === 'OPEN' && round.current} onPick={pickFromMenu} />
        ) : (
          <div key="menu-loading" className="glass p-5">{t('loadingRound')}</div>
        ))}
        </AnimatePresence>

        <footer className="pt-8 text-center text-[14px] text-[#5B6B80]">{t('footerPrices')}</footer>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="glass-bar fixed left-1/2 z-40 max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-full px-5 py-3 text-[16px] font-semibold text-[#15283D]"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}
        >
          {toast.text}
        </div>
      )}

      {round && <SectionNav />}

      {orderFor && state && round && (
        <OrderDrawer
          key={`${orderFor}:${orderPre ? orderPre.drinkId + orderPre.size : ''}`}
          state={state}
          person={orderFor}
          deviceId={deviceId}
          onSaved={(s, kind) => {
            setState(s);
            setOrderFor(null);
            setOrderPre(null);
            announce(kind, orderFor);
          }}
          onClose={() => { setOrderFor(null); setOrderPre(null); }}
          preselect={orderPre ?? undefined}
        />
      )}

      {pinOpen && !pin && (
        <PinDialog
          onOk={(p, s) => {
            storePin(p);
            setPin(p);
            setState(s);
            setPinOpen(false);
            setNotice(t('msgHostOn'));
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
