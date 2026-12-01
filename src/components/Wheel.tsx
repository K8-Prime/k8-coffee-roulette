import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion, animate } from 'framer-motion';
import { formatVND } from '../shared/calc';
import { POOL } from '../shared/participants';

const COLORS = ['#2fa38f', '#c8854a', '#1d7a6c', '#e0a96d', '#0f5f5a', '#a86b3c', '#4cc2a8', '#7a4a26', '#3d8f7f', '#d59a5b'];

/** Rotation (clockwise degrees) that brings segment `index` under the top pointer. */
export function landingRotation(current: number, index: number, n: number, spins: number): number {
  const seg = 360 / n;
  const centre = index * seg + seg / 2;
  const needed = (360 - centre) % 360;
  const currentMod = ((current % 360) + 360) % 360;
  const delta = (needed - currentMod + 360) % 360;
  return current + delta + spins * 360;
}

interface Props {
  payers: [string, string];
  amounts: [number, number];
  onDone: () => void;
}

/** Spinning wheel that stops exactly on the server's payers: payer #1 first, then payer #2. */
export default function Wheel({ payers, amounts, onDone }: Props) {
  const reduce = useReducedMotion();
  const names: string[] = useMemo(() => [...POOL], []);
  const n = names.length;
  const seg = 360 / n;
  const [rotation, setRotation] = useState(0);
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0); // 0 spin1, 1 shown1, 2 spin2, 3 shown2
  const [shown, setShown] = useState<string | null>(null);

  const background = useMemo(
    () => `conic-gradient(${names.map((_, i) => `${COLORS[i % COLORS.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(', ')})`,
    [names, seg],
  );

  useEffect(() => {
    if (reduce) {
      // No motion: park the wheel exactly on the stored winners.
      const r1 = landingRotation(0, names.indexOf(payers[0]), n, 0);
      setRotation(landingRotation(r1, names.indexOf(payers[1]), n, 0));
      setShown(payers[1]);
      setStage(3);
      return;
    }
    let cancelled = false;
    const run = async () => {
      const i1 = names.indexOf(payers[0]);
      const r1 = landingRotation(0, i1, n, 5);
      const c1 = animate(0, r1, { duration: 4, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => !cancelled && setRotation(v) });
      await c1.then(() => undefined);
      if (cancelled) return;
      setShown(payers[0]);
      setStage(1);
      await new Promise((r) => setTimeout(r, 1200));
      if (cancelled) return;
      setStage(2);
      setShown(null);
      const i2 = names.indexOf(payers[1]);
      const r2 = landingRotation(r1, i2, n, 4);
      await animate(r1, r2, { duration: 4, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => !cancelled && setRotation(v) }).then(() => undefined);
      if (cancelled) return;
      setShown(payers[1]);
      setStage(3);
    };
    void run();
    return () => {
      cancelled = true;
    };
    // The animation must run once per mount; props are the stored server result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-[#0b3d2e]/85 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Payer draw">
      {!reduce && <Confetti show={stage === 3} />}
      <h2 className="mb-4 text-center text-xl font-extrabold">
        {stage < 2 ? 'Drawing payer #1…' : stage === 2 ? 'Drawing payer #2…' : 'Payers drawn!'}
      </h2>

      <div className="relative size-[min(78vw,340px)]">
        <div aria-hidden="true" className="absolute left-1/2 -top-3 z-10 h-0 w-0 -translate-x-1/2 border-x-[14px] border-b-[22px] border-x-transparent border-b-amber-200" />
        <motion.div
          aria-hidden="true"
          className="relative size-full overflow-hidden rounded-full border-4 border-white/40 shadow-2xl"
          style={{ background, rotate: rotation }}
        >
          {names.map((name, i) => (
            <div
              key={name}
              className="absolute left-1/2 top-1/2 origin-left whitespace-nowrap text-[13px] font-bold text-white drop-shadow"
              style={{
                transform: `rotate(${i * seg + seg / 2 - 90}deg) translateY(-50%)`,
                width: '50%',
                paddingLeft: 14,
              }}
            >
              {name}
            </div>
          ))}
        </motion.div>
        <div aria-hidden="true" className="absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" />
      </div>

      <div className="mt-6 min-h-[120px] text-center" aria-live="polite">
        {shown && stage === 1 && (
          <p className="text-lg">Payer #1: <strong>{payers[0]}</strong> — {formatVND(amounts[0])}</p>
        )}
        {stage === 3 && (
          <div className="space-y-1">
            <p className="text-lg">Payer #1: <strong>{payers[0]}</strong> — {formatVND(amounts[0])}</p>
            <p className="text-lg">Payer #2: <strong>{payers[1]}</strong> — {formatVND(amounts[1])}</p>
          </div>
        )}
        {shown && stage === 3 && <span className="sr-only">{shown}</span>}
      </div>

      {stage === 3 && (
        <button className="btn btn-primary mt-4 min-h-[48px] px-6" onClick={onDone}>See the result</button>
      )}
    </div>
  );
}

function Confetti({ show }: { show: boolean }) {
  const pieces = useMemo(
    () => Array.from({ length: 48 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      color: COLORS[i % COLORS.length],
      rot: Math.random() * 720 - 360,
    })),
    [],
  );
  if (!show) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute top-0 block size-2.5 rounded-sm"
          style={{ left: `${p.left}%`, background: p.color }}
          initial={{ y: -40, opacity: 1, rotate: 0 }}
          animate={{ y: '110vh', rotate: p.rot, opacity: 0.9 }}
          transition={{ duration: 2.6, delay: p.delay, ease: 'easeIn' }}
        />
      ))}
    </div>
  );
}
