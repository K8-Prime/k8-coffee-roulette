import { useMemo } from 'react';
import { motion } from 'framer-motion';

const COLORS = ['#214A75', '#66AEDC', '#3A78B5', '#D9EAF7', '#15283D', '#2B79B5', '#E8A33D', '#6FD6A8', '#8E6CEF', '#E07A9A'];

/** Falling confetti. Decorative only (aria-hidden). */
export default function Confetti({ show }: { show: boolean }) {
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
