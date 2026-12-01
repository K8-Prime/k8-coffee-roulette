import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { formatVND } from '../shared/calc';
import { RACERS, progressAt, type RaceScript } from '../shared/race';
import { animalFor } from '../shared/animals';
import type { RaceView } from '../shared/types';
import Confetti from './Confetti';

const COUNTDOWN_MS = 3000;
const GO_FLASH_MS = 700;

// Sound is optional and off by default. Created lazily on the first unmute (a user gesture).
let audioCtx: AudioContext | null = null;
function beep(freq: number) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audioCtx ??= new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    gain.gain.value = 0.05;
    osc.frequency.value = freq;
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.12);
  } catch {
    /* sound is a nice-to-have */
  }
}

interface Props {
  race: RaceView;
  /** Payer 1 and Payer 2 amounts (same order as finishOrder[0..1]). */
  amounts: [number, number];
  onDone: () => void;
}

/**
 * Replays the stored race script. Pure playback: the finish order is the stored one by construction,
 * so every device shows the same race.
 */
export default function RaceOverlay({ race, amounts, onDone }: Props) {
  const reduce = useReducedMotion();
  const script: RaceScript = race.script;
  // clock: ms relative to GO. Starts 3 s before GO (countdown). Reduced motion jumps to the finish.
  const [clock, setClock] = useState(reduce ? script.totalMs : -COUNTDOWN_MS);
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    if (reduce) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(now - start - COUNTDOWN_MS, script.totalMs);
      setClock(t);
      if (t < script.totalMs) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduce, script.totalMs]);

  const phase: 'countdown' | 'race' | 'done' = clock < 0 ? 'countdown' : clock < script.totalMs ? 'race' : 'done';
  // 3, 2, 1 during the countdown, 0 for the GO flash, -1 otherwise.
  const step = clock < 0 ? Math.ceil(-clock / 1000) : clock < GO_FLASH_MS ? 0 : -1;
  const crossed = script.lanes.filter((l) => clock >= l.finishMs);
  const finishedCount = crossed.length;

  useEffect(() => {
    if (!mutedRef.current && step >= 0) beep(step === 0 ? 880 : 440);
  }, [step]);

  useEffect(() => {
    if (!mutedRef.current && finishedCount > 0) beep(660);
  }, [finishedCount]);

  // Lanes keep a fixed row per racer (participant order); the ranking list follows the finish order.
  const laneRows = [...script.lanes].sort((a, b) => RACERS.indexOf(a.name) - RACERS.indexOf(b.name));
  const podium = script.lanes.slice(0, 2);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#0b3d2e]/90 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Animal race"
    >
      {!reduce && <Confetti show={phase === 'done'} />}
      <div className="mx-auto w-full max-w-md space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold" aria-live="polite">
            {phase === 'countdown' ? (step === 0 ? 'GO!' : step) : phase === 'race' ? 'Race on!' : 'Finished!'}
          </h2>
          <button
            type="button"
            className="btn min-h-[44px] px-3"
            aria-pressed={!muted}
            aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
            onClick={() => setMuted((m) => !m)}
          >
            {muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
          </button>
        </div>

        <ol aria-label="Race track" className="glass relative overflow-hidden rounded-2xl py-1">
          {laneRows.map((lane) => {
            const p = progressAt(lane, Math.max(clock, 0));
            return (
              <li key={lane.name} className="relative h-[54px] border-b border-white/10 last:border-b-0">
                <span aria-hidden="true" className="absolute right-1 top-1/2 -translate-y-1/2 text-lg">🏁</span>
                <div
                  className="absolute top-0 flex w-[44px] flex-col items-center"
                  style={{ left: `calc(${p} * (100% - 56px))` }}
                >
                  <span className="max-w-[88px] truncate whitespace-nowrap rounded bg-black/45 px-1 text-[10px] font-bold leading-tight" title={lane.name}>
                    {lane.name}
                  </span>
                  <span aria-hidden="true" className="text-[22px] leading-none">{animalFor(lane.name)}</span>
                  <span aria-hidden="true" className="h-[7px] w-[30px] rounded-b-md bg-rose-500 shadow" />
                </div>
              </li>
            );
          })}
        </ol>

        {phase === 'done' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {podium.map((lane, i) => (
                <div key={lane.name} className="glass space-y-1 p-3 text-center">
                  <p className="text-sm text-white/85">{i === 0 ? '1st' : '2nd'}</p>
                  <p className="text-3xl" aria-hidden="true">{animalFor(lane.name)}</p>
                  <p className="font-bold">{lane.name}</p>
                  <span className="inline-block rounded-full bg-amber-300 px-2 py-0.5 text-xs font-extrabold text-[#2b1a0c]">PAYS</span>
                  <p className="font-extrabold tabular-nums">{formatVND(amounts[i])}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <section aria-label="Ranking" className="glass p-3">
          <h3 className="mb-2 text-sm font-bold text-white/90">
            {phase === 'done' ? 'Final ranking' : 'Crossed the line'}
          </h3>
          {crossed.length === 0 ? (
            <p className="text-sm text-white/85">Nobody has crossed the line yet.</p>
          ) : (
            <ol className="space-y-1">
              {crossed.map((lane, rank) => (
                <li key={lane.name} className="flex items-center gap-2 text-sm">
                  <span className="w-6 tabular-nums text-white/85">{rank + 1}.</span>
                  <span aria-hidden="true">{animalFor(lane.name)}</span>
                  <span className="flex-1 truncate">{lane.name}</span>
                  {rank < 2 && <span className="text-xs font-bold text-amber-200">PAYS</span>}
                </li>
              ))}
            </ol>
          )}
        </section>

        {phase === 'done' && (
          <button type="button" className="btn btn-primary min-h-[48px] w-full" onClick={onDone}>
            See the result
          </button>
        )}
      </div>
    </div>
  );
}
