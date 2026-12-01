// The race track, rendered inline inside the race card. Positions come only from the stored script (progress 0..1),
// mapped onto the current track width, so every screen shows the same order and timing. Waiting mode parks the cars.
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { RACERS, progressAt, type RaceLane, type RaceScript } from '../shared/race';
import { carColorFor, racingNumbers } from '../shared/animals';
import { useLang } from '../i18n/react';
import { RacerCar, CAR_W, type Puff } from './RaceCar';
import type { Expression } from './ChibiHead';

export type RaceMode = 'waiting' | 'playing' | 'finished';

const COUNTDOWN_MS = 3000;
const GO_FLASH_MS = 700;
/** Frame steps longer than this (tab switch, GC) are clamped, so the race never jumps. */
const MAX_FRAME_MS = 100;
const SLOW_SCALE = 0.4;
const SHOCK_MS = 800;
const COMIC_MS = 900;

// Track geometry (px). The world is as wide as the card (never narrower than MIN_WORLD_W, so phones can pan).
const MIN_WORLD_W = 960;
/** Space after the finish line: the coast-out room the cars need. Nothing else sits after the finish. */
const COAST_PX = 40;
const START_X = 96;
/** Lane height fits a whole car (name, driver, body) without clipping. */
const LANE_H = 76;
const TOP_PAD = 52;
const DECEL_PX = 30;
const DECEL_TAU = 220;

const LANE_COLORS = ['#E9EFF6', '#DFE8F2'];
const DIRT_DOTS = 'radial-gradient(rgba(21,40,61,0.06) 1px, transparent 1.5px)';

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
  opacity: 0.8 * (1 - age / 900),
  color: '#b8bec8',
});
const dustPuff = (age: number): Puff => ({
  x: -2 - age * 0.05,
  y: 28,
  r: 2 + age * 0.008,
  opacity: 0.6 * (1 - age / 500),
  color: '#C9D6E3',
});
const idleSmoke = (age: number): Puff => ({
  x: -3 - age * 0.012,
  y: 12 - age * 0.018,
  r: 1.8 + age * 0.004,
  opacity: 0.5 * (1 - age / 1000),
  color: '#c4c9d1',
});

/** Anticipation: a small dip back at GO, before the launch. Visual only. */
function dip(clk: number): number {
  return clk >= 0 && clk < 260 ? -3 * Math.sin((Math.PI * clk) / 260) : 0;
}

/** Car left edge (px). Progress from the script is mapped onto `span`; dip and settle are visual only. */
function carX(lane: RaceLane, clk: number, span: number): number {
  const base = START_X + progressAt(lane, Math.max(clk, 0)) * span;
  let over = 0;
  if (clk > lane.finishMs) {
    const a = clk - lane.finishMs;
    over = DECEL_PX * (1 - Math.exp(-a / DECEL_TAU) * (1 + a / DECEL_TAU));
  }
  return base + over + dip(clk);
}

function speedAt(lane: RaceLane, clk: number, span: number): number {
  return (carX(lane, clk + 10, span) - carX(lane, clk - 10, span)) / 20;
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

const COMIC_OUTLINE = '-2px -2px 0 #15283D, 2px -2px 0 #15283D, -2px 2px 0 #15283D, 2px 2px 0 #15283D, 0 4px 0 #15283D';

interface Props {
  /** Stored race script; for the waiting state, the racer preview (all cars on the grid). */
  script: RaceScript;
  mode: RaceMode;
  /** Changes each time a race is played, so the animation starts once per play. */
  playKey: number;
  reduce: boolean;
  muted: boolean;
  onFinished: () => void;
}

export default function RaceTrack({ script, mode, playKey, reduce, muted, onFinished }: Props) {
  const { t } = useLang();
  // A finished race (e.g. after a reload) starts at its end position, so there is no flash at the grid.
  const [clock, setClock] = useState(() => (mode === 'finished' ? script.totalMs : -COUNTDOWN_MS));
  const [idleT, setIdleT] = useState(0);
  const [comic, setComic] = useState<{ id: number; text: string } | null>(null);
  const [flashId, setFlashId] = useState(0);
  const [vw, setVw] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const camRef = useRef(0);
  const viewWRef = useRef(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  // Track geometry for this width (recomputed when the card is resized).
  const worldW = Math.max(vw, MIN_WORLD_W);
  const finishX = worldW - COAST_PX;
  const span = finishX - START_X - CAR_W;
  const spanRef = useRef(span);
  spanRef.current = span;
  const worldWRef = useRef(worldW);
  worldWRef.current = worldW;

  // Event bookkeeping lives in refs: it changes every frame, but only rare events re-render through state.
  const shockedRef = useRef(new Map<string, number>());
  const sparksRef = useRef<{ id: number; name: string; clk: number }[]>([]);
  const prevRankRef = useRef<Map<string, number> | null>(null);
  const comicUntilRef = useRef(0);
  const flashedRef = useRef(false);
  const goRef = useRef(false);
  const vroomRef = useRef(false);
  const lastSparkRef = useRef(-1e9);
  const eventIdRef = useRef(0);

  const slowFrom = script.totalMs * 0.9;
  // Racing numbers: 1..N in participant order, from the racer list this script was built from.
  const numbers = racingNumbers(script.lanes.map((l) => l.name));

  const zoomAt = (clk: number) => {
    if (reduce) return 1;
    const u = clamp((clk - slowFrom) / (script.totalMs - slowFrom), 0, 1);
    return 1 + 0.12 * u * u * (3 - 2 * u);
  };

  // Camera pans inside the card only. Written straight to the DOM.
  const panTo = (clk: number, snap: boolean) => {
    const z = zoomAt(clk);
    const sp = spanRef.current;
    const leadX = Math.max(...script.lanes.map((l) => carX(l, clk, sp)));
    const maxCam = Math.max(0, worldWRef.current * z - viewWRef.current);
    const target = clamp(leadX * z - viewWRef.current * 0.4, 0, maxCam);
    camRef.current = snap ? target : camRef.current + (target - camRef.current) * 0.1;
    if (worldRef.current) worldRef.current.style.transform = `translate3d(${-camRef.current}px,0,0) scale(${z})`;
  };

  const showComic = (text: string, clk: number) => {
    if (reduce || clk < comicUntilRef.current) return; // at most one comic on screen
    comicUntilRef.current = clk + COMIC_MS;
    eventIdRef.current += 1;
    setComic({ id: eventIdRef.current, text });
  };

  const resetFx = () => {
    shockedRef.current = new Map();
    sparksRef.current = [];
    prevRankRef.current = null;
    comicUntilRef.current = 0;
    flashedRef.current = false;
    goRef.current = false;
    vroomRef.current = false;
    lastSparkRef.current = -1e9;
    setComic(null);
  };

  // Measure the viewport: its width sets the track width and how much track is visible.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      viewWRef.current = el.clientWidth;
      setVw(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Re-place the camera when the width changes (no animation).
  useEffect(() => {
    panTo(clock, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldW]);

  // Waiting: cars parked on the grid. Finished: cars parked just past the line. Both are static.
  useEffect(() => {
    if (mode === 'waiting') {
      resetFx();
      setClock(-COUNTDOWN_MS);
      panTo(-COUNTDOWN_MS, true);
    } else if (mode === 'finished') {
      resetFx();
      setClock(script.totalMs);
      panTo(script.totalMs, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, script.totalMs]);

  // Playing: countdown, race, finish. Advances only while frames run, so it pauses when the tab is hidden.
  useEffect(() => {
    if (mode !== 'playing') return;
    resetFx();
    let frame = 0;
    let last = performance.now();
    let clk = -COUNTDOWN_MS;
    const firstFinish = script.lanes[0].finishMs;
    setClock(clk);
    panTo(clk, true);

    const tick = (now: number) => {
      const dt = Math.min(now - last, MAX_FRAME_MS);
      last = now;
      clk = Math.min(clk + dt * (clk > slowFrom ? SLOW_SCALE : 1), script.totalMs);
      setClock(clk);
      panTo(clk, false);

      if (clk >= 0 && !goRef.current) {
        goRef.current = true;
        showComic(t('comicGo'), clk);
      }
      if (clk >= 4000 && !vroomRef.current) {
        vroomRef.current = true;
        showComic(t('comicVroom'), clk);
      }
      if (clk >= firstFinish && !flashedRef.current) {
        flashedRef.current = true;
        setFlashId((n) => n + 1);
      }
      if (clk >= 0 && clk < firstFinish) {
        const sp = spanRef.current;
        const rankNow = new Map<string, number>();
        [...script.lanes]
          .sort((a, b) => carX(b, clk, sp) - carX(a, clk, sp))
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
                  showComic(t('comicZoom'), clk);
                }
              }
            }
          }
        }
        prevRankRef.current = rankNow;
      }

      if (clk < script.totalMs) frame = requestAnimationFrame(tick);
      else onFinishedRef.current();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Keyed on playKey: the parent re-creates the script object on every poll, which must not restart the race.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, playKey]);

  // Waiting: a slow idle clock for the engine bounce and exhaust puffs.
  useEffect(() => {
    if (mode !== 'waiting' || reduce) return;
    let frame = 0;
    const start = performance.now();
    let lastSet = 0;
    const tick = (now: number) => {
      if (now - lastSet > 40) {
        lastSet = now;
        setIdleT(now - start);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [mode, reduce]);

  const playing = mode === 'playing';
  const step = clock < 0 ? Math.ceil(-clock / 1000) : clock < GO_FLASH_MS ? 0 : -1;
  const finishedCount = script.lanes.filter((l) => clock >= l.finishMs).length;
  // Traffic light: only while racing. Red on 3, amber on 2 and 1, green on GO.
  const light: 'red' | 'yellow' | 'green' | null = !playing
    ? null
    : step === 3 ? 'red' : step === 2 || step === 1 ? 'yellow' : clock >= 0 ? 'green' : null;

  useEffect(() => {
    if (playing && !mutedRef.current && step >= 0) beep(step === 0 ? 880 : 440);
  }, [step, playing]);

  useEffect(() => {
    if (playing && !mutedRef.current && finishedCount > 0) beep(660);
  }, [finishedCount, playing]);

  // Render-time derived values (cheap: 10 lanes).
  const xs = new Map(script.lanes.map((l) => [l.name, carX(l, clock, span)]));
  const orderNow = [...script.lanes].sort((a, b) => xs.get(b.name)! - xs.get(a.name)!);
  const rankOf = new Map(orderNow.map((l, r) => [l.name, r]));
  const leaderSpeed = Math.max(0, ...script.lanes.map((l) => speedAt(l, clock, span)));
  const speedFactor = !playing || reduce ? 0 : clamp(leaderSpeed / 0.12, 0, 1);

  const laneRows = [...script.lanes].sort((a, b) => RACERS.indexOf(a.name) - RACERS.indexOf(b.name));
  const payerNames = script.lanes.slice(0, 2).map((l) => l.name);
  const trackH = TOP_PAD + script.lanes.length * LANE_H;
  const gold = script.lanes[0]?.name;
  const silver = script.lanes[1]?.name;
  const finished = mode === 'finished';
  const markerLeft = (k: number) => START_X + (k * span) / 4;

  const expressionFor = (lane: RaceLane, rank: number): Expression => {
    if (!playing && !finished) return 'determined';
    if (clock >= lane.finishMs) return payerNames.includes(lane.name) ? 'crying' : 'happy';
    if ((shockedRef.current.get(lane.name) ?? -1) > clock) return 'shocked';
    if (rank >= 6) return 'sweating';
    return 'determined';
  };

  const comicVisible = comic && clock < comicUntilRef.current;
  const idleOn = mode === 'waiting' && !reduce;

  return (
    <div
      ref={viewportRef}
      aria-hidden="true"
      className="relative overflow-hidden rounded-2xl border border-[#b9c4d1]/60 bg-[#E9EFF6]"
      style={{ height: trackH + 8 }}
    >
      {/* speed lines: soft sky, brighter with the leader's speed */}
      {playing && !reduce &&
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const pos = ((((i * 37 - clock * 0.04) % 140) + 140) % 140) - 40;
          return (
            <span
              key={i}
              className="absolute left-0 h-[2px] w-[30%] rounded-full bg-[#66AEDC]"
              style={{ top: `${8 + i * 11}%`, opacity: speedFactor * 0.35, transform: `translate3d(${pos}%, 0, 0)` }}
            />
          );
        })}

      <div ref={worldRef} className="absolute left-0 top-0 will-change-transform" style={{ width: worldW, height: trackH, transformOrigin: '0 0' }}>
        {/* ruler band with distance markers, each step is 50 m of the 200 m race */}
        <div className="absolute left-0 top-0 bg-[#F4F8FC]" style={{ width: worldW, height: TOP_PAD }} />
        {[1, 2, 3].map((k) => (
          <span key={k} className="absolute top-[30px] text-[14px] font-bold text-[#5B6B80]" style={{ left: markerLeft(k) }}>
            {k * 50} m
          </span>
        ))}

        {/* lanes: light asphalt tones, white lane lines, start grid box with the racing number */}
        {laneRows.map((lane, i) => (
          <div
            key={lane.name}
            className="absolute left-0 border-b-2 border-white"
            style={{
              top: TOP_PAD + i * LANE_H,
              width: worldW,
              height: LANE_H,
              background: `${DIRT_DOTS} 0 0 / 12px 12px, ${LANE_COLORS[i % 2]}`,
            }}
          >
            <span className="absolute left-[8px] top-1/2 grid h-[24px] w-[38px] -translate-y-1/2 place-items-center rounded-sm bg-[#15283D] text-[15px] font-bold text-white">
              {numbers.get(lane.name)}
            </span>
          </div>
        ))}

        <div className="absolute w-[3px] bg-white" style={{ left: START_X - 6, top: TOP_PAD, height: script.lanes.length * LANE_H }} />

        {/* checkered finish line in navy and white, right next to the coast-out room */}
        <div
          className="absolute"
          style={{
            left: finishX,
            top: TOP_PAD,
            width: 14,
            height: script.lanes.length * LANE_H,
            backgroundImage: 'repeating-conic-gradient(#15283D 0% 25%, #fff 0% 50%)',
            backgroundSize: '14px 14px',
          }}
        />
        <div
          className="absolute grid h-[28px] w-[160px] place-items-center rounded-md bg-gradient-to-br from-[#214A75] to-[#3A78B5] text-[15px] font-extrabold tracking-widest text-white shadow"
          style={{ left: finishX + 7 - 80, top: 10 }}
        >
          FINISH
        </div>

        {/* traffic light above the start grid (navy housing) */}
        <div className="absolute left-[8px] top-[2px] flex w-[22px] flex-col items-center gap-[3px] rounded-md bg-[#15283D] py-[4px]">
          {(['red', 'yellow', 'green'] as const).map((c) => {
            const colour = c === 'red' ? '#ff3b30' : c === 'yellow' ? '#ffb300' : '#34c759';
            return (
              <span
                key={c}
                className="block size-[12px] rounded-full"
                style={{ background: colour, opacity: light === c ? 1 : 0.25, boxShadow: light === c ? `0 0 8px ${colour}` : 'none' }}
              />
            );
          })}
        </div>

        {/* sparkles on the overtaker */}
        {playing && !reduce &&
          sparksRef.current
            .filter((s) => clock >= s.clk && clock - s.clk < 500 && xs.has(s.name))
            .map((s) => {
              const age = clock - s.clk;
              const row = laneRows.findIndex((l) => l.name === s.name);
              return (
                <span
                  key={s.id}
                  aria-hidden="true"
                  className="absolute text-[16px] text-[#E8A33D]"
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
          const racing = playing && clock > 0 && clock < lane.finishMs;
          const p = progressAt(lane, Math.max(clock, 0));
          const x = xs.get(lane.name)!;
          const accel = clamp((speedAt(lane, clock + 30, span) - speedAt(lane, clock, span)) / 0.02, -1, 1);
          const speedN = clamp(speedAt(lane, clock, span) / 0.12, 0, 1);
          const puffs = racing
            ? [...emit(clock, 150, 900, 2, smokePuff), ...emit(clock, 90, 500, 2, dustPuff)]
            : idleOn
              ? emit(idleT, 300, 1000, 2, idleSmoke)
              : [];
          const bounce = idleOn
            ? Math.sin(idleT * 0.012 + i * 1.7) * 0.9
            : playing && !reduce ? Math.sin(clock * 0.03 + i * 1.7) * 1.5 : 0;
          const glow = finished ? (lane.name === gold ? '#E8A33D' : lane.name === silver ? '#B0BEC5' : undefined) : undefined;
          const rank = rankOf.get(lane.name) ?? 0;
          return (
            <div key={lane.name} className="absolute left-0" style={{ top: TOP_PAD + i * LANE_H, width: worldW, height: LANE_H }}>
              <RacerCar
                name={lane.name}
                x={x}
                bounce={bounce}
                lean={racing ? 2.5 * (1 - p) : 0}
                scaleX={reduce || !playing ? 1 : 1 + 0.04 * accel}
                scaleY={reduce || !playing ? 1 : 1 - 0.025 * accel}
                expression={expressionFor(lane, rank)}
                earAngle={reduce || !playing ? 0 : -accel * 22 + Math.sin(clock * 0.012 + i) * 5}
                scarfAngle={reduce || !playing ? 0 : -speedN * 35}
                color={carColorFor(lane.name)}
                number={numbers.get(lane.name) ?? 0}
                wheelAngle={(x / 6) * (180 / Math.PI)}
                puffs={puffs}
                glow={glow}
              />
            </div>
          );
        })}
      </div>

      {/* white flash when the first car crosses the line */}
      {playing && !reduce && flashId > 0 && (
        <motion.div
          key={flashId}
          className="pointer-events-none absolute inset-0 bg-white"
          initial={{ opacity: 0.7 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.45 }}
        />
      )}

      {/* comic text: one at a time, pops in with an outline */}
      {comicVisible && (
        <motion.div
          key={comic!.id}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 top-[38%] text-center text-[length:var(--fs-big)] font-black italic tracking-wide text-white"
          style={{ textShadow: COMIC_OUTLINE }}
          initial={{ scale: 0.3, opacity: 0, rotate: -6 }}
          animate={{ scale: 1, opacity: 1, rotate: -3 }}
          transition={{ type: 'spring', stiffness: 380, damping: 14 }}
        >
          {comic!.text}
        </motion.div>
      )}
    </div>
  );
}
