import { useEffect, useMemo, useState } from 'react';
import { Coffee } from 'lucide-react';
import { Background, Card, ErrorBox, StatusBanner } from './components/ui';
import NamePicker from './components/NamePicker';
import OrderEditor from './components/OrderEditor';
import Board from './components/Board';
import Result from './components/Result';
import Wheel from './components/Wheel';
import HostPage from './components/HostPage';
import { friendlyError, submitOrder } from './lib/api';
import { getDeviceId, getMyName, setMyName, loadDraft, saveDraft, hasPlayed, markPlayed, type Draft } from './lib/storage';
import { usePolledState } from './lib/usePolledState';
import { PARTICIPANTS } from './shared/participants';
import { computeSplit, formatVND } from './shared/calc';
import type { OrderLine, RoundView, StateResponse } from './shared/types';

type Tab = 'order' | 'board' | 'result';

const isHostPath = () => window.location.pathname.replace(/\/+$/, '') === '/host';

export default function App() {
  if (isHostPath()) return <HostPage />;
  return <Participant />;
}

function Participant() {
  const [deviceId] = useState(() => getDeviceId());
  const [me, setMe] = useState<string | null>(() => {
    const saved = getMyName();
    return saved && (PARTICIPANTS as readonly string[]).includes(saved) ? saved : null;
  });
  const [tab, setTab] = useState<Tab>('order');
  const { state, setState, error, retry } = usePolledState(deviceId, null);
  const [reveal, setReveal] = useState(false);

  const round = state?.round ?? null;

  // Show the draw animation once per browser per draw; reloading shows the result directly.
  useEffect(() => {
    if (round?.status === 'DRAWN' && round.drawnAt && round.payers && !hasPlayed(round.id, round.drawnAt)) {
      setReveal(true);
    }
  }, [round?.id, round?.status, round?.drawnAt, round?.payers]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (name: string) => {
    setMyName(name);
    setMe(name);
  };

  return (
    <>
      <Background />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6">
        <header className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-white/15" aria-hidden="true">
            <Coffee className="size-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight">K8 Coffee Roulette</h1>
            {round && <p className="truncate text-sm text-white/85">{round.title}</p>}
          </div>
        </header>

        <StatusBanner status={round?.status ?? null} error={error} onRetry={retry} />

        {!round && !error && <Card>Loading the current round…</Card>}
        {!round && error && <ErrorBox>{error}</ErrorBox>}

        {round && !me && <NamePicker round={round} onPick={choose} />}

        {round && me && (
          <>
            <Card className="flex flex-wrap items-center justify-between gap-2 py-3">
              <p>Ordering as <strong>{me}</strong></p>
              <button className="btn min-h-[44px]" onClick={() => { setMyName(null); setMe(null); }}>Change name</button>
            </Card>

            <nav aria-label="Sections" className="glass grid grid-cols-3 gap-1 p-1">
              {(['order', 'board', 'result'] as Tab[]).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  className={`min-h-[44px] rounded-2xl text-sm font-semibold sm:text-base ${tab === t ? 'bg-amber-300 text-[#2b1a0c]' : 'text-white hover:bg-white/10'}`}
                  onClick={() => setTab(t)}
                >
                  {t === 'order' ? 'My order' : t === 'board' ? 'Live board' : 'Result'}
                </button>
              ))}
            </nav>

            {tab === 'order' && (
              <MyOrder key={`${round.id}:${me}`} state={state!} me={me} deviceId={deviceId} onSaved={setState} />
            )}
            {tab === 'board' && <Board round={round} />}
            {tab === 'result' &&
              (round.status === 'DRAWN' && round.payers ? (
                <Result round={round} />
              ) : (
                <Card>
                  <p className="font-semibold">Payers have not been drawn yet.</p>
                  <p className="text-white/85">
                    Total so far: {formatVND(round.total)} · {round.submitted}/11 submitted
                  </p>
                  <p className="text-white/85">Remaining after Mr. Kim: {formatVND(computeSplit(round.total).remaining)}</p>
                </Card>
              ))}
          </>
        )}

        <footer className="pt-4 text-center text-xs text-white/80">
          Menu prices from Starbucks Vietnam printed menu — verify at store.
        </footer>
      </main>

      {reveal && round?.payers && round.drawnAt && (
        <Wheel
          payers={round.payers}
          amounts={[computeSplit(round.total).payer1, computeSplit(round.total).payer2]}
          onDone={() => {
            markPlayed(round.id, round.drawnAt!);
            setReveal(false);
            setTab('result');
          }}
        />
      )}
    </>
  );
}

function MyOrder({ state, me, deviceId, onSaved }: {
  state: StateResponse; me: string; deviceId: string; onSaved: (s: StateResponse) => void;
}) {
  const round: RoundView = state.round;
  const mine = round.people.find((p) => p.name === me)!;
  const serverLines: OrderLine[] = useMemo(
    () => mine.lines.map(({ linePrice: _p, ...l }) => l),
    [mine.lines],
  );
  const serverNoDrink = mine.status === 'nodrink';

  // Draft starts from local draft if any, otherwise from the saved order.
  const [initial] = useState<Draft>(() => loadDraft(round.id, me) ?? { lines: serverLines, noDrink: serverNoDrink });
  const [draft, setDraft] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const editable = round.status === 'OPEN' && round.current;
  const dirty =
    JSON.stringify(draft.lines) !== JSON.stringify(serverLines) || draft.noDrink !== serverNoDrink;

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
    <div className="space-y-4">
      {!editable && (
        <Card>
          <p className="font-semibold">Orders are locked for this round.</p>
          <p className="text-white/85">Your order is shown below.</p>
        </Card>
      )}
      {err && <ErrorBox>{err}. Your draft is kept on this device — tap submit to try again.</ErrorBox>}
      <Card className="space-y-4">
        <OrderEditor
          lines={draft.lines}
          noDrink={draft.noDrink}
          overrides={state.round.overrides}
          disabled={!editable}
          busy={busy}
          submitLabel={dirty ? 'Submit order' : saved ? 'Order submitted' : 'Submit order'}
          onChange={handleChange}
          onSubmit={submit}
        />
        <p className="text-center text-sm text-white/85" aria-live="polite">
          {saved ?? (dirty ? 'Unsaved changes (draft kept on this device)' : mine.status === 'waiting' ? 'Not submitted yet' : '')}
        </p>
      </Card>
    </div>
  );
}
