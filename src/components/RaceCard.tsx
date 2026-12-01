import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReducedMotion } from 'framer-motion';
import { Flag, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { PARTICIPANTS } from '../shared/participants';
import { buildRaceScript, RACERS, type RaceScript } from '../shared/race';
import { carColorFor, raceNumberFor } from '../shared/animals';
import { formatVND } from '../shared/calc';
import { eligibleRacers, MIN_RACERS, type RaceOptions } from '../shared/eligibility';
import type { RoundView, StateResponse } from '../shared/types';
import { friendlyError, startRace } from '../lib/api';
import { ErrorBox } from './ui';
import RaceTrack, { type RaceMode } from './RaceTrack';
import { CarIcon } from './RaceCar';
import ChibiHead from './ChibiHead';
import Confetti from './Confetti';

/** Parked script for the waiting state when the racer list is not known yet: every car sits on the grid. */
const PARKED: RaceScript = buildRaceScript(RACERS, 1);

interface Props {
  round: RoundView;
  deviceId: string;
  onStarted: (state: StateResponse) => void;
  /** Only in host mode: changes the race options. Undefined for participants (read-only chips). */
  onSetOptions?: (options: RaceOptions) => void;
}

const isTyping = () => {
  const a = document.activeElement;
  return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement;
};

/**
 * Inline race card, full width on the dashboard. Three states in the same card:
 * waiting (racer preview on the grid, Start race), playing (once per appearance), finished (podium and ranking).
 */
export default function RaceCard({ round, deviceId, onStarted, onSetOptions }: Props) {
  const race = round.race;
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<RaceMode>(race ? 'finished' : 'waiting');
  const [playKey, setPlayKey] = useState(0);
  const [muted, setMuted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  // True while this card has been showing the waiting state: a race that then appears is played inline.
  // A race already present at load (reload) is shown finished, with no automatic replay.
  const sawWaiting = useRef(!race);
  const cardRef = useRef<HTMLElement>(null);
  const createdAt = race?.createdAt ?? null;

  const missing = PARTICIPANTS.length - round.submitted;
  const ready = missing === 0 && round.current && round.status !== 'DRAWN';

  // Racer preview before the race: the same rule the server applies when the race starts.
  const noDrink = round.people.filter((p) => p.status === 'nodrink').map((p) => p.name);
  const preview = eligibleRacers({ noDrink, lastPayers: round.previousPayers, options: round.raceOptions });
  const canStart = ready && preview.racers.length >= MIN_RACERS;
  const options = race ? race.options : round.raceOptions;
  const optionsLocked = !!race || round.status === 'DRAWN';

  const bringIntoView = () => {
    const el = cardRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) return; // already on screen
    if (isTyping()) setToast(true); // do not scroll away from a field being typed in
    else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  };

  useEffect(() => {
    if (!race) {
      sawWaiting.current = true;
      setMode('waiting');
      return;
    }
    if (!sawWaiting.current || reduce) {
      // Loaded after the race, or reduced motion: show the finished state directly.
      sawWaiting.current = false;
      setMode('finished');
      return;
    }
    sawWaiting.current = false;
    setPlayKey((k) => k + 1);
    setMode('playing');
    bringIntoView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdAt]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(false), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!celebrate) return;
    const t = window.setTimeout(() => setCelebrate(false), 3000);
    return () => window.clearTimeout(t);
  }, [celebrate]);

  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      onStarted(await startRace({ roundId: round.id, deviceId }));
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const replay = () => {
    setPlayKey((k) => k + 1);
    setMode('playing');
  };

  const onFinished = () => {
    setMode('finished');
    setCelebrate(true);
  };

  // The track shows only the racing lanes: the stored racers once the race exists, the preview before it.
  const script: RaceScript = race
    ? race.script
    : preview.racers.length >= MIN_RACERS
      ? buildRaceScript(preview.racers, 1)
      : PARKED;
  const payers = race ? race.finishOrder.slice(0, 2) : [];
  const finishedRanking = race ? race.script.lanes : [];
  const excluded = race ? race.excluded : preview.excluded;

  const statusLine =
    mode === 'playing'
      ? 'Race on!'
      : mode === 'finished'
        ? 'Finished. The first two to cross pay. Mr. Kim always pays 500.000 VND.'
        : ready
          ? preview.racers.length >= MIN_RACERS
            ? 'Everyone has submitted. Anyone can start the race.'
            : `Need at least ${MIN_RACERS} racers`
          : missing > 0
            ? `Waiting for ${missing} more ${missing === 1 ? 'person' : 'people'}`
            : 'This round is no longer open for a race.';

  const chip = (label: string, on: boolean, next: RaceOptions) => (
    <button
      type="button"
      className="chip min-h-[44px]"
      aria-pressed={on}
      disabled={optionsLocked || !onSetOptions || busy}
      onClick={() => onSetOptions?.(next)}
      title={optionsLocked ? 'Locked once the race has started' : onSetOptions ? 'Host: change this option' : undefined}
    >
      {on ? '✓ ' : ''}{label}
    </button>
  );

  return (
    <section ref={cardRef} className="glass scroll-mt-4 space-y-4 p-4 sm:p-5" aria-label="Animal race">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#fdd4d2] text-[#c93a31]" aria-hidden="true">
            <Flag className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xl font-extrabold tracking-tight">Animal <span className="text-[#c93a31]">race</span></p>
            <p className="text-sm text-[#6b6770]" aria-live="polite">{statusLine}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'waiting' && (
            <button type="button" className="btn btn-primary min-h-[44px]" disabled={!canStart || busy} onClick={start}>
              Start race
            </button>
          )}
          {mode === 'finished' && !reduce && (
            <button type="button" className="btn btn-dark min-h-[44px]" onClick={replay}>
              <RotateCcw className="mr-2 inline size-4" aria-hidden="true" />Replay race
            </button>
          )}
          {!reduce && (
            <button
              type="button"
              className="btn min-h-[44px] min-w-[44px] px-3"
              aria-pressed={!muted}
              aria-label={muted ? 'Turn race sound on' : 'Turn race sound off'}
              onClick={() => setMuted((m) => !m)}
            >
              {muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Race options">
        {chip('Exclude non-drinkers', options.excludeNoDrink, { excludeNoDrink: !options.excludeNoDrink, excludeLastPayers: options.excludeLastPayers })}
        {chip("Exclude last round's payers", options.excludeLastPayers, { excludeNoDrink: options.excludeNoDrink, excludeLastPayers: !options.excludeLastPayers })}
        <span className="text-xs text-[#6b6770]">
          {optionsLocked ? 'Locked: the race has started.' : onSetOptions ? 'Host can change these until the race starts.' : ''}
          {!race && options.excludeLastPayers && !round.previousPayers ? ' No earlier race yet, so nobody is excluded for that.' : ''}
        </span>
      </div>

      {err && <ErrorBox>{err}</ErrorBox>}

      <RaceTrack
        script={script}
        mode={mode}
        playKey={playKey}
        reduce={!!reduce}
        muted={muted}
        onFinished={onFinished}
      />

      {mode === 'finished' && race && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {race.script.lanes.slice(0, 2).map((lane, i) => (
              <div key={lane.name} className="space-y-1 rounded-[20px] bg-[#262329] p-4 text-center text-white">
                <p className="text-sm text-white/80">{i === 0 ? '1st' : '2nd'}</p>
                <div className="flex justify-center">
                  <ChibiHead name={lane.name} expression="crying" accent={carColorFor(lane.name)} size={64} />
                </div>
                <div className="flex justify-center">
                  <CarIcon color={carColorFor(lane.name)} number={raceNumberFor(lane.name)} size={44} />
                </div>
                <p className="font-bold">{lane.name}</p>
                <span className="inline-block rounded-full bg-[#d9443a] px-2.5 py-0.5 text-xs font-extrabold text-white">PAYS</span>
                <p className="text-lg font-extrabold tabular-nums">
                  {formatVND(i === 0 ? round.bill.payer1 : round.bill.payer2)}
                </p>
              </div>
            ))}
          </div>

          <section aria-label="Final ranking" className="rounded-[20px] bg-white p-3 text-[#262329] sm:p-4">
            <h3 className="mb-2 text-sm font-bold text-[#262329]">Final ranking</h3>
            <ol className="space-y-1">
              {finishedRanking.map((lane, rank) => (
                <li key={lane.name} className="flex items-center gap-2 text-sm">
                  <span className="w-6 tabular-nums text-[#6b6770]">{rank + 1}.</span>
                  <ChibiHead name={lane.name} expression={payers.includes(lane.name) ? 'crying' : 'happy'} accent={carColorFor(lane.name)} size={30} />
                  <CarIcon color={carColorFor(lane.name)} number={raceNumberFor(lane.name)} size={28} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{lane.name}</span>
                  {rank < 2 && <span className="text-xs font-bold text-[#c93a31]">PAYS</span>}
                </li>
              ))}
            </ol>
            {excluded.length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-[#262329]/10 pt-3 text-sm text-[#6b6770]">
                {excluded.map((e) => (
                  <li key={e.name}>
                    {e.name}: {e.reason === 'no_drink' ? 'Not racing (no drink)' : 'Not racing (paid last round)'}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {celebrate && <Confetti show />}
      {toast && createPortal(
        <div
          role="status"
          className="glass fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 px-4 py-3 text-sm font-semibold"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}
        >
          <span>Race started!</span>
          <button
            type="button"
            className="btn btn-primary min-h-[44px]"
            onClick={() => {
              setToast(false);
              cardRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
            }}
          >
            Watch
          </button>
        </div>,
        document.body,
      )}
    </section>
  );
}
