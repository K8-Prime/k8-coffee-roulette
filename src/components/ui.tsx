import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/** Soft coral blobs drifting slowly behind the content. Static under reduced motion. */
export function Background() {
  const reduce = useReducedMotion();
  return (
    <>
      <motion.div
        aria-hidden="true"
        className="blob"
        style={{ width: 460, height: 460, left: '-140px', top: '-120px' }}
        animate={reduce ? undefined : { x: [0, 60, 0], y: [0, 40, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden="true"
        className="blob"
        style={{ width: 380, height: 380, right: '-110px', top: '38%' }}
        animate={reduce ? undefined : { x: [0, -50, 0], y: [0, 60, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden="true"
        className="blob"
        style={{ width: 300, height: 300, left: '28%', bottom: '-140px' }}
        animate={reduce ? undefined : { x: [0, 40, 0], y: [0, -30, 0] }}
        transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }}
      />
    </>
  );
}

/** Frosted white card. */
export function Card({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={`glass scroll-mt-4 p-4 sm:p-5 ${className}`}>
      {children}
    </div>
  );
}

/** Staggered entrance: fade + 12px rise + blur(6px) -> 0, 70 ms apart. */
export function Reveal({ i = 0, className = '', id, children }: { i?: number; className?: string; id?: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      id={id}
      className={`scroll-mt-4 ${className}`}
      initial={reduce ? false : { opacity: 0, y: 12, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.5, delay: reduce ? 0 : i * 0.07, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Animates a number from its previous value when it changes. Instant under reduced motion. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    if (reduce) {
      fromRef.current = value;
      setShown(value);
      return;
    }
    const from = fromRef.current;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min((now - start) / 500, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
      else fromRef.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce]);
  return <>{format(shown)}</>;
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-2xl border border-[#f5645a]/40 bg-[#fdd4d2]/60 px-4 py-3 text-sm font-medium text-[#8f2a23]">
      {children}
    </div>
  );
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
}

/** Centered dialog on wide screens, bottom sheet on phones. */
export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 cursor-default bg-[#262329]/35" onClick={onClose} />
      <div
        className="glass relative max-h-[88vh] w-full overflow-y-auto rounded-b-none p-5 sm:max-w-md sm:rounded-[24px]"
        style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn min-h-[44px]" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Side drawer on wide screens, bottom sheet on phones. Used for host tools (prices, history, edit). */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const reduce = useReducedMotion();
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 cursor-default bg-[#262329]/35" onClick={onClose} />
      <motion.section
        className="absolute bottom-0 left-0 right-0 flex max-h-[88vh] flex-col rounded-t-[28px] bg-[#f4f3f6] shadow-2xl sm:bottom-0 sm:left-auto sm:right-0 sm:top-0 sm:max-h-none sm:h-full sm:w-[460px] sm:rounded-none sm:rounded-l-[28px]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        initial={reduce ? false : { y: '100%' }}
        animate={{ y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#262329]/10 px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn min-h-[44px]" onClick={onClose}>Close</button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </motion.section>
    </div>
  );
}
