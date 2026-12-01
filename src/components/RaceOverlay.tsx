import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { formatVND } from '../shared/calc';
import { RACERS, progressAt, type RaceLane, type RaceScript } from '../shared/race';
import { carColorFor, raceNumberFor } from '../shared/animals';
import type { RaceView } from '../shared/types';
import Confetti from './Confetti';
import { CarIcon, RacerCar, CAR_W, type Puff } from './RaceCar';
import ChibiHead, { type Expression } from './ChibiHead';

const COUNTDOWN_MS = 3000;
const GO_FLASH_MS = 700;
/** Frame steps longer than this (tab switch, GC) are clamped, so the race never jumps. */
const MAX_FRAME_MS = 100;
const SLOW_SCALE = 0.4; // time scale for the final 10% of the race
const SHOCK_MS = 800;
const COMIC_MS = 900;

// Track geometry (world px). The track is wider than a phone: the camera pans to follow the leaders.
const WORLD_W = 1000;
const START_X = 96;
const FINISH_X = 940;
const SPAN = FINISH_X - START_X - CAR_W; // car left edge goes from START_X to FINISH_X - CAR_W
const LANE_H = 70;
const TOP_PAD = 52; // ruler and FINISH banner above the lanes
const DECEL_PX = 30; // cars coast a little past the line
const DECEL_TAU = 220; // ms: critically damped settle, so the car never moves backwards

const DIRT_DOTS = 'radial-gradient(rgba(60,35,10,0.18) 1px, transparent 1.5px)';

/** Puffs on a fixed time grid, so they are a pure function of the clock. At most `count` per lane. */
function emit(clk: number, interval: number, life: number, count: number, make: (age: number) => Puff): Puff[] {
  const out: Puff[] = [];
  const newest = Math.floor(clk / interval) * interval;
  for (let k = 0; k < count; k++) {
    const spawn = newest - k * interval;
    const age = clk - spawn;
    if (spawn < 0 || age < 0 || age > life) continue;
    out.push(make(age));
  }
  return out;
}

const smokePuff = (age: number): Puff => ({
  x: -4 - age * 0.035,
  y: 14 - age * 0.02,
  r: 2.6 + age * 0.006,
  opacity: 0.85 * (1 - age / 900),
  color: '#e5e7eb',
});
const dustPuff = (age: number): Puff => ({
  x: -2 - age * 0.05,
  y: 28,
  r: 2 + age * 0.008,
  opacity: 0.55 * (1 - age / 500),
  color: '#d2a86e',
});

/** Anticipation: a small dip back at GO, before the launch. Visual only. */
function dip(clk: number): number {
  return clk >= 0 && clk < 260 ? -3 * Math.sin((Math.PI * clk) / 260) : 0;
}

/** Car left edge (world px). Position comes from the stored script; the dip and settle are visual only. */
function carX(lane: RaceLane, clk: number): number {
  const base = START_X + progressAt(lane, Math.max(clk, 0)) * SPAN;
  let over = 0;
  if (clk > lane.finishMs) {
    const a = clk - lane.finishMs;
    over = DECEL_PX * (1 - Math.exp(-a / DECEL_TAU) * (1 + a / DECEL_TAU));
  }
  return base + over + dip(clk);
}

/** Speed in world px per ms, from a small central difference. */
function speedAt(lane: RaceLane, clk: number): number {
  return (carX(lane, clk + 10) - carX(lane, clk - 10)) / 20;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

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

const COMIC_OUTLINE = '-2px -2px 0 #111, 2px -2px 0 #111, -2px 2px 0 #111, 2px 2px 0 #111, 0 5px 0 #111';

interface Props {
  race: RaceView;
  /** Payer 1 and Payer 2 amounts (same order as finishOrder[0..1]). */
  amounts: [number, number];
  onDone: () => void;
}

/**
 * Replays the stored race script. Positions come from the stored script, so the visual finish order
 * always equals the stored order. Overtakes, comics and expressions are derived from those positions.
 */
export default function RaceOverlay({ race, amounts, onDone }: Props) {
  const reduce = useReducedMotion();
  const script: RaceScript = race.script;
  const slowFrom = script.totalMs * 0.9;
  // clock: ms relative to GO. Starts 3 s before GO. Reduced motion jumps to the finish.
  const [clock, setClock] = useState(reduce ? script.totalMs : -COUNTDOWN_MS);
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const [comic, setComic] = useState<{ id: number; text: string } | null>(null);
  const [flashId, setFlashId] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const camRef = useRef(0);
  const viewWRef = useRef(0);
  // Event bookkeeping lives in refs: it changes every frame, but only the rare events re-render through state.
  const shockedRef = useRef(new Map<string, number>());
  const sparksRef = useRef<{ id: number; name: string; clk: number }[]>([]);
  const prevRankRef = useRef<Map<string, number> | null>(null);
  const comicUntilRef = useRef(0);
  const flashedRef = useRef(false);
  const goRef = useRef(false);
  const vroomRef = useRef(false);
  const lastSparkRef = useRef(-1e9);
  const eventIdRef = useRef(0);

  const zoomAt = (clk: number) => {
    if (reduce) return 1;
    const t = clamp((clk - slowFrom) / (script.totalMs - slowFrom), 0, 1);
    return 1 + 0.12 * t * t * (3 - 2 * t);
  };

  // Camera: follows the leading car, holds at the finish for the last metres. Written straight to the DOM.
  const panTo = (clk: number, snap: boolean) => {
    const z = zoomAt(clk);
    const leadX = Math.max(...script.lanes.map((l) => carX(l, clk)));
    const maxCam = Math.max(0, WORLD_W * z - viewWRef.current);
    const target = clamp(leadX * z - viewWRef.current * 0.4, 0, maxCam);
    camRef.current = snap ? target : camRef.current + (target - camRef.current) * 0.1;
    if (worldRef.current) {
      worldRef.current.style.transform = `translate3d(${-camRef.current}px,0,0) scale(${z})`;
    }
  };

  const showComic = (text: string, clk: number) => {
    if (reduce || clk < comicUntilRef.current) return; // at most one comic on screen
    comicUntilRef.current = clk + COMIC_MS;
    eventIdRef.current += 1;
    setComic({ id: eventIdRef.current, text });
  };

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      viewWRef.current = el.clientWidth;
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyed on primitives: the parent re-creates the race object on every poll, which must not restart the race.
  useEffect(() => {
    if (reduce) {
      panTo(script.totalMs, true);
      return;
    }
    const firstFinish = script.lanes[0].finishMs;
    let frame = 0;
    let last = performance.now();
    let clk = -COUNTDOWN_MS;

    const tick = (now: number) => {
      // Advances only while frames run, so the race pauses when the tab is hidden.
      const dt = Math.min(now - last, MAX_FRAME_MS);
      last = now;
      clk = Math.min(clk + dt * (clk > slowFrom ? SLOW_SCALE : 1), script.totalMs);
      setClock(clk);
      panTo(clk, false);

      // Events: GO, a mid-race VROOM, overtakes (ZOOM), and the flash when the first car crosses.
      if (clk >= 0 && !goRef.current) {
        goRef.current = true;
        showComic('GO!', clk);
      }
      if (clk >= 4000 && !vroomRef.current) {
        vroomRef.current = true;
        showComic('VROOM!', clk);
      }
      if (clk >= firstFinish && !flashedRef.current) {
        flashedRef.current = true;
        setFlashId((n) => n + 1);
      }
      if (clk >= 0 && clk < firstFinish) {
        const rankNow = new Map<string, number>();
        [...script.lanes]
          .sort((a, b) => carX(b, clk) - carX(a, clk))
          .forEach((l, rank) => rankNow.set(l.name, rank));
        const prev = prevRankRef.current;
        if (prev) {
          for (const a of script.lanes) {
            for (const b of script.lanes) {
              if (a.name === b.name) continue;
              if (prev.get(a.name)! > prev.get(b.name)! && rankNow.get(a.name)! < rankNow.get(b.name)!) {
                shockedRef.current.set(b.name, clk + SHOCK_MS);
                if (clk - lastSparkRef.current > 400) {
                  lastSparkRef.current = clk;
                  eventIdRef.current += 1;
                  sparksRef.current = [...sparksRef.current.slice(-5), { id: eventIdRef.current, name: a.name, clk }];
                  showComic('ZOOM!', clk);
                }
              }
            }
          }
        }
        prevRankRef.current = rankNow;
      }

      if (clk < script.totalMs) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, script.seed, script.totalMs]);

  const phase: 'countdown' | 'race' | 'done' = clock < 0 ? 'countdown' : clock < script.totalMs ? 'race' : 'done';
  // 3, 2, 1 during the countdown, 0 for the GO flash, -1 otherwise.
  const step = clock < 0 ? Math.ceil(-clock / 1000) : clock < GO_FLASH_MS ? 0 : -1;
  const crossed = script.lanes.filter((l) => clock >= l.finishMs);
  const finishedCount = crossed.length;
  // Traffic light: red on 3, yellow on 2 and 1, green on GO.
  const light: 'red' | 'yellow' | 'green' | null =
    step === 3 ? 'red' : step === 2 || step === 1 ? 'yellow' : clock >= 0 ? 'green' : null;

  useEffect(() => {
    if (!mutedRef.current && step >= 0) beep(step === 0 ? 880 : 440);
  }, [step]);

  useEffect(() => {
    if (!mutedRef.current && finishedCount > 0) beep(660);
  }, [finishedCount]);

  // Render-time derived values (cheap: 10 lanes).
  const xs = new Map(script.lanes.map((l) => [l.name, carX(l, clock)]));
  const orderNow = [...script.lanes].sort((a, b) => xs.get(b.name)! - xs.get(a.name)!);
  const rankOf = new Map(orderNow.map((l, r) => [l.name, r]));
  const leaderSpeed = Math.max(0, ...script.lanes.map((l) => speedAt(l, clock)));
  const speedFactor = reduce ? 0 : clamp(leaderSpeed / 0.12, 0, 1);

  // Each racer keeps a fixed lane (participant order); the ranking list follows the finish order.
  const laneRows = [...script.lanes].sort((a, b) => RACERS.indexOf(a.name) - RACERS.indexOf(b.name));
  const payerNames = script.lanes.slice(0, 2).map((l) => l.name);
  const trackH = TOP_PAD + RACERS.length * LANE_H;
  const gold = script.lanes[0]?.name;
  const silver = script.lanes[1]?.name;

  const expressionFor = (lane: RaceLane, rank: number): Expression => {
    if (clock < 0) return 'determined';
    if (clock >= lane.finishMs) return payerNames.includes(lane.name) ? 'crying' : 'happy';
    if ((shockedRef.current.get(lane.name) ?? -1) > clock) return 'shocked';
    if (rank >= 6) return 'sweating';
    return 'determined';
  };

  const comicVisible = comic && clock < comicUntilRef.current;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#0b3d2e]/90 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Animal race"
    >
      {!reduce && <Confetti show={phase === 'done'} />}
      <div className="mx-auto w-full max-w-2xl space-y-4">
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

        <div
          ref={viewportRef}
          aria-hidden="true"
          className="relative overflow-hidden rounded-2xl border border-white/20 bg-[#6b4424] shadow-inner"
          style={{ height: trackH }}
        >
          {/* speed lines: intensify with the leader's speed (opacity and translate only) */}
          {!reduce &&
            [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
              const pos = ((((i * 37 - clock * 0.04) % 140) + 140) % 140) - 40;
              return (
                <span
                  key={i}
                  className="absolute left-0 h-[2px] w-[30%] rounded-full bg-white"
                  style={{
                    top: `${8 + i * 11}%`,
                    opacity: speedFactor * 0.35,
                    transform: `translate3d(${pos}%, 0, 0)`,
                  }}
                />
              );
            })}

          <div ref={worldRef} className="absolute left-0 top-0 will-change-transform" style={{ width: WORLD_W, height: trackH, transformOrigin: '0 0' }}>
            {/* ruler: distance markers, each step is 50 m of the 200 m race */}
            {[1, 2, 3].map((k) => (
              <span key={k} className="absolute top-[30px] text-[11px] font-bold text-white/85" style={{ left: START_X + (k * SPAN) / 4 }}>
                {k * 50} m
              </span>
            ))}

            {/* lanes: alternating dirt tones, white lane lines */}
            {laneRows.map((lane, i) => (
              <div
                key={lane.name}
                className="absolute left-0 border-b-2 border-white/80"
                style={{
                  top: TOP_PAD + i * LANE_H,
                  width: WORLD_W,
                  height: LANE_H,
                  background: `${DIRT_DOTS} 0 0 / 12px 12px, ${i % 2 ? '#8a5a2c' : '#9b6a3a'}`,
                }}
              >
                <span className="absolute left-[8px] top-1/2 grid h-[22px] w-[34px] -translate-y-1/2 place-items-center rounded-sm border border-[#1d1d1d] bg-white text-[12px] font-extrabold text-[#1d1d1d]">
                  {raceNumberFor(lane.name)}
                </span>
              </div>
            ))}

            {/* start line */}
            <div className="absolute w-[3px] bg-white" style={{ left: START_X - 6, top: TOP_PAD, height: RACERS.length * LANE_H }} />

            {/* checkered finish line */}
            <div
              className="absolute"
              style={{
                left: FINISH_X,
                top: TOP_PAD,
                width: 14,
                height: RACERS.length * LANE_H,
                backgroundImage: 'repeating-conic-gradient(#111 0% 25%, #fff 0% 50%)',
                backgroundSize: '14px 14px',
              }}
            />
            <div
              className="absolute grid h-[26px] w-[150px] place-items-center rounded-md bg-[#111] text-[13px] font-extrabold tracking-widest text-white shadow"
              style={{ left: FINISH_X + 7 - 75, top: 10 }}
            >
              FINISH
            </div>

            {/* traffic light above the start grid */}
            <div className="absolute left-[8px] top-[2px] flex w-[22px] flex-col items-center gap-[3px] rounded-md bg-[#1d1d1d] py-[4px]">
              {(['red', 'yellow', 'green'] as const).map((c) => {
                const colour = c === 'red' ? '#ff3b30' : c === 'yellow' ? '#ffcc00' : '#34c759';
                return (
                  <span
                    key={c}
                    className="block size-[12px] rounded-full"
                    style={{ background: colour, opacity: light === c ? 1 : 0.22, boxShadow: light === c ? `0 0 8px ${colour}` : 'none' }}
                  />
                );
              })}
            </div>

            {/* sparkles on the overtaker */}
            {!reduce &&
              sparksRef.current
                .filter((s) => clock >= s.clk && clock - s.clk < 500 && xs.has(s.name))
                .map((s) => {
                  const age = clock - s.clk;
                  const row = laneRows.findIndex((l) => l.name === s.name);
                  return (
                    <span
                      key={s.id}
                      aria-hidden="true"
                      className="absolute text-[16px] text-amber-200"
                      style={{
                        left: 0,
                        top: TOP_PAD + row * LANE_H + 6,
                        opacity: 1 - age / 500,
                        transform: `translate3d(${xs.get(s.name)! + CAR_W - 8 + age * 0.05}px, ${-age * 0.04}px, 0) scale(${1 + age / 400})`,
                      }}
                    >
                      ✦
                    </span>
                  );
                })}

            {/* cars */}
            {laneRows.map((lane, i) => {
              const clkRacing = clock > 0 && clock < lane.finishMs;
              const p = progressAt(lane, Math.max(clock, 0));
              const x = xs.get(lane.name)!;
              const accel = clamp((speedAt(lane, clock + 30) - speedAt(lane, clock)) / 0.02, -1, 1);
              const speedN = clamp(speedAt(lane, clock) / 0.12, 0, 1);
              const puffs = clkRacing
                ? [...emit(clock, 180, 900, 2, smokePuff), ...emit(clock, 90, 500, 2, dustPuff)]
                : [];
              const glow = phase === 'done' ? (lane.name === gold ? '#ffd54a' : lane.name === silver ? '#cfd8dc' : undefined) : undefined;
              const rank = rankOf.get(lane.name) ?? 0;
              return (
                <div key={lane.name} className="absolute left-0" style={{ top: TOP_PAD + i * LANE_H, width: WORLD_W, height: LANE_H }}>
                  <RacerCar
                    name={lane.name}
                    x={x}
                    bounce={reduce ? 0 : Math.sin(clock * 0.03 + i * 1.7) * 1.5}
                    lean={clkRacing ? 2.5 * (1 - p) : 0}
                    scaleX={reduce ? 1 : 1 + 0.04 * accel}
                    scaleY={reduce ? 1 : 1 - 0.025 * accel}
                    expression={expressionFor(lane, rank)}
                    earAngle={reduce ? 0 : -accel * 22 + Math.sin(clock * 0.012 + i) * 5}
                    scarfAngle={reduce ? 0 : -speedN * 35}
                    color={carColorFor(lane.name)}
                    number={raceNumberFor(lane.name)}
                    wheelAngle={(x / 6) * (180 / Math.PI)}
                    puffs={puffs}
                    glow={glow}
                  />
                </div>
              );
            })}
          </div>

          {/* white flash when the first car crosses the line */}
          {!reduce && flashId > 0 && (
            <motion.div
              key={flashId}
              className="pointer-events-none absolute inset-0 bg-white"
              initial={{ opacity: 0.85 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
            />
          )}

          {/* comic text: one at a time, pops in with an outline */}
          {comicVisible && (
            <motion.div
              key={comic!.id}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 top-[38%] text-center text-4xl font-black italic tracking-wide text-white"
              style={{ textShadow: COMIC_OUTLINE }}
              initial={{ scale: 0.3, opacity: 0, rotate: -6 }}
              animate={{ scale: 1, opacity: 1, rotate: -3 }}
              transition={{ type: 'spring', stiffness: 380, damping: 14 }}
            >
              {comic!.text}
            </motion.div>
          )}
        </div>

        {phase === 'done' && (
          <div className="grid grid-cols-2 gap-3">
            {script.lanes.slice(0, 2).map((lane, i) => (
              <div key={lane.name} className="glass space-y-1 p-3 text-center">
                <p className="text-sm text-white/85">{i === 0 ? '1st' : '2nd'}</p>
                <div className="flex justify-center">
                  <ChibiHead name={lane.name} expression="crying" accent={carColorFor(lane.name)} size={72} />
                </div>
                <div className="flex justify-center">
                  <CarIcon color={carColorFor(lane.name)} number={raceNumberFor(lane.name)} size={48} />
                </div>
                <p className="font-bold">{lane.name}</p>
                <span className="inline-block rounded-full bg-amber-300 px-2 py-0.5 text-xs font-extrabold text-[#2b1a0c]">PAYS</span>
                <p className="font-extrabold tabular-nums">{formatVND(amounts[i])}</p>
              </div>
            ))}
          </div>
        )}

        <section aria-label="Ranking" className="glass p-3">
          <h3 className="mb-2 text-sm font-bold text-white/90">{phase === 'done' ? 'Final ranking' : 'Crossed the line'}</h3>
          {crossed.length === 0 ? (
            <p className="text-sm text-white/85">Nobody has crossed the line yet.</p>
          ) : (
            <ol className="space-y-1">
              {crossed.map((lane, rank) => (
                <li key={lane.name} className="flex items-center gap-2 text-sm">
                  <span className="w-6 tabular-nums text-white/85">{rank + 1}.</span>
                  <ChibiHead
                    name={lane.name}
                    expression={payerNames.includes(lane.name) ? 'crying' : 'happy'}
                    accent={carColorFor(lane.name)}
                    size={34}
                  />
                  <CarIcon color={carColorFor(lane.name)} number={raceNumberFor(lane.name)} size={30} />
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
