import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Flag, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { PARTICIPANTS } from '../shared/participants';
import { buildRaceScript, RACERS, type RaceScript } from '../shared/race';
import { carColorFor, racingNumbers } from '../shared/animals';
import { formatVND } from '../shared/calc';
import { eligibleRacers, MIN_RACERS, type RaceOptions } from '../shared/eligibility';
import type { RoundView, StateResponse } from '../shared/types';
import { startRace } from '../lib/api';
import { errorText } from '../lib/errors';
import { useLang } from '../i18n/react';
import { ErrorBox, Card } from './ui';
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
  const { t, lang } = useLang();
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
    const timer = window.setTimeout(() => setToast(false), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!celebrate) return;
    const timer = window.setTimeout(() => setCelebrate(false), 3000);
    return () => window.clearTimeout(timer);
  }, [celebrate]);

  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      onStarted(await startRace({ roundId: round.id, deviceId }));
    } catch (e) {
      setErr(errorText(e, lang));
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
  const numbers = racingNumbers(finishedRanking.map((l) => l.name));
  const excluded = race ? race.excluded : preview.excluded;

  const statusLine =
    mode === 'playing'
      ? t('raceOn')
      : mode === 'finished'
        ? t('raceFinishedText')
        : ready
          ? preview.racers.length >= MIN_RACERS
            ? t('raceReady')
            : t('needRacers', { count: MIN_RACERS })
          : missing > 0
            ? t(missing === 1 ? 'waitingOne' : 'waitingMany', { count: missing })
            : t('raceClosed');

  const chip = (label: string, on: boolean, next: RaceOptions) => (
    <button
      type="button"
      className="chip min-h-[44px]"
      aria-pressed={on}
      disabled={optionsLocked || !onSetOptions || busy}
      onClick={() => onSetOptions?.(next)}
      title={optionsLocked ? t('optLocked') : onSetOptions ? t('optHostHint') : undefined}
    >
      {on ? '✓ ' : ''}{label}
    </button>
  );

  return (
    <section ref={cardRef} className="glass scroll-mt-24 space-y-4 p-4 sm:p-6" aria-label={t('raceAria')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#EAF4FC] text-[#2B79B5]" aria-hidden="true">
            <Flag className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[length:var(--fs-title)] font-extrabold tracking-tight">{t('raceTitleA')} <span className="text-[#2B79B5]">{t('raceTitleB')}</span></p>
            <p className="text-[14px] text-[#5B6B80]" aria-live="polite">{statusLine}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'waiting' && (
            <button type="button" className="btn btn-primary min-h-[44px]" disabled={!canStart || busy} onClick={start}>
              {t('startRace')}
            </button>
          )}
          {mode === 'finished' && !reduce && (
            <button type="button" className="btn btn-dark min-h-[44px]" onClick={replay}>
              <RotateCcw className="mr-2 inline size-4" aria-hidden="true" />{t('replayRace')}
            </button>
          )}
          {!reduce && (
            <button
              type="button"
              className="btn min-h-[44px] min-w-[44px] px-3"
              aria-pressed={!muted}
              aria-label={muted ? t('soundOn') : t('soundOff')}
              onClick={() => setMuted((m) => !m)}
            >
              {muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('optsAria')}>
        {chip(t('optNoDrink'), options.excludeNoDrink, { excludeNoDrink: !options.excludeNoDrink, excludeLastPayers: options.excludeLastPayers })}
        {chip(t('optLastPayers'), options.excludeLastPayers, { excludeNoDrink: options.excludeNoDrink, excludeLastPayers: !options.excludeLastPayers })}
        <span className="text-[14px] text-[#5B6B80]">
          {optionsLocked ? t('optLocked') : onSetOptions ? t('optHostHint') : ''}
          {!race && options.excludeLastPayers && !round.previousPayers ? ` ${t('optNoEarlier')}` : ''}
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
              <div key={lane.name} className="space-y-1 rounded-[24px] bg-[#15283D] p-4 text-center text-white shadow-[0_12px_28px_rgba(21,40,61,0.25)]">
                <p className="text-[14px] text-white/80">{i === 0 ? t('first') : t('second')}</p>
                <div className="flex justify-center">
                  <ChibiHead name={lane.name} expression="crying" accent={carColorFor(lane.name)} size={64} />
                </div>
                <div className="flex justify-center">
                  <CarIcon color={carColorFor(lane.name)} number={numbers.get(lane.name) ?? 0} size={44} />
                </div>
                <p className="text-[18px] font-bold">{lane.name}</p>
                <span className="inline-block rounded-full bg-[#E8A33D] px-2.5 py-0.5 text-[14px] font-extrabold text-[#3B2A0B]">{t('pays')}</span>
                <p className="text-[length:var(--fs-big)] font-extrabold tabular-nums">
                  {formatVND(i === 0 ? round.bill.payer1 : round.bill.payer2)}
                </p>
              </div>
            ))}
          </div>

          <Card text className="p-3 sm:p-4">
            <h3 className="mb-2 text-[14px] font-bold text-[#22344A]">{t('finalRanking')}</h3>
            <ol className="space-y-1 text-[17px]">
              {finishedRanking.map((lane, rank) => (
                <motion.li key={lane.name} layout={!reduce} className="flex items-center gap-2">
                  <span className="w-6 tabular-nums text-[#5B6B80]">{rank + 1}.</span>
                  <ChibiHead name={lane.name} expression={payers.includes(lane.name) ? 'crying' : 'happy'} accent={carColorFor(lane.name)} size={30} />
                  <CarIcon color={carColorFor(lane.name)} number={numbers.get(lane.name) ?? 0} size={28} />
                  <span className="min-w-0 flex-1 break-words font-semibold">{lane.name}</span>
                  {rank < 2 && <span className="rounded-full bg-[#E8A33D] px-2 py-0.5 text-[14px] font-extrabold text-[#3B2A0B]">{t('pays')}</span>}
                </motion.li>
              ))}
            </ol>
            {excluded.length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-[#b9c4d1]/60 pt-3 text-[14px] text-[#5B6B80]">
                {excluded.map((e) => (
                  <li key={e.name}>
                    {e.name}: {e.reason === 'no_drink' ? t('notRacingNoDrink') : t('notRacingPaid')}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {celebrate && <Confetti show />}
      {toast && createPortal(
        <div
          role="status"
          className="glass-bar fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-3 text-[14px] font-semibold"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}
        >
          <span>{t('raceStarted')}</span>
          <button
            type="button"
            className="btn btn-primary min-h-[44px]"
            onClick={() => {
              setToast(false);
              cardRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
            }}
          >
            {t('watch')}
          </button>
        </div>,
        document.body,
      )}
    </section>
  );
}
