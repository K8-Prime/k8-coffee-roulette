import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { useLang } from '../i18n/react';

/** One motion config for springs across the app: low stiffness, high damping, no visible bounce. */
export const SPRING = { type: 'spring' as const, stiffness: 150, damping: 24 };
export const EASE = [0.22, 1, 0.36, 1] as const;

/** Blue aurora behind the content. Slow drift loops, damped pointer parallax (max 12 px). Pauses when the tab is hidden. */
export function Background() {
  const reduce = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 40, damping: 20 });
  const sy = useSpring(py, { stiffness: 40, damping: 20 });
  const tx = useTransform(sx, (v) => `${v}px`);
  const ty = useTransform(sy, (v) => `${v}px`);

  useEffect(() => {
    const onVis = () => document.documentElement.classList.toggle('paused', document.hidden);
    onVis();
    document.addEventListener('visibilitychange', onVis);
    // Low-power devices get lighter blur (see index.css).
    const low = (navigator.hardwareConcurrency ?? 8) <= 4 || window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
    document.documentElement.classList.toggle('low-power', low);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (reduce || !window.matchMedia('(pointer: fine)').matches) return;
    const onMove = (e: PointerEvent) => {
      px.set((e.clientX / window.innerWidth - 0.5) * 24); // at most ±12 px
      py.set((e.clientY / window.innerHeight - 0.5) * 24);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reduce, px, py]);

  return (
    <>
      <div className="aurora" aria-hidden="true">
        <motion.div className="aurora-blob" style={{ width: '95vmax', height: '95vmax', left: '-30vmax', top: '-35vmax', ['--c' as string]: 'rgba(33,74,117,0.18)', x: tx, y: ty }} />
        <motion.div className="aurora-blob" style={{ width: '80vmax', height: '80vmax', right: '-28vmax', top: '20%', ['--c' as string]: 'rgba(102,174,220,0.30)', x: tx, y: ty, animationDelay: '-14s' }} />
        <motion.div className="aurora-blob" style={{ width: '75vmax', height: '75vmax', left: '18%', bottom: '-36vmax', ['--c' as string]: 'rgba(217,234,247,0.60)', x: tx, y: ty, animationDelay: '-28s' }} />
      </div>
      <div className="grain" aria-hidden="true" />
    </>
  );
}

/** Frosted glass card. `text` gives a more opaque surface for text-heavy cards; `small` uses a lighter blur. */
export function Card({ children, className = '', text = false, small = false, sheen = false }: {
  children: ReactNode; className?: string; text?: boolean; small?: boolean; sheen?: boolean;
}) {
  return (
    <div className={`glass p-4 sm:p-5 ${text ? 'glass-text' : ''} ${small ? 'glass-sm' : ''} ${sheen ? 'sheen lift' : ''} ${className}`}>
      {children}
    </div>
  );
}

/** Section entrance: rise 16 px + fade + blur 8 -> 0, with a gentle stagger. */
export function Reveal({ i = 0, className = '', id, children }: { i?: number; className?: string; id?: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      id={id}
      className={`scroll-mt-24 ${className}`}
      initial={reduce ? false : { opacity: 0, y: 16, filter: 'blur(8px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.7, delay: reduce ? 0 : i * 0.09, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** Numbers glide to a new value (up or down) instead of jumping. Instant under reduced motion. */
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
      const t = Math.min((now - start) / 600, 1);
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
    <div role="alert" className="rounded-2xl border border-[#8f2a23]/25 bg-white/80 px-4 py-3 text-[14px] font-medium text-[#8f2a23]">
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

/** Dimmed, blurred backdrop: navy 20 % tint and an 8 px blur. Clicking it closes the panel. */
function Backdrop({ onClose, label }: { onClose: () => void; label: string }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      tabIndex={-1}
      className="absolute inset-0 cursor-default bg-[#214A75]/20 [backdrop-filter:blur(8px)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      onClick={onClose}
    />
  );
}

/** Centered dialog on wide screens, bottom sheet on phones. */
export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const { t } = useLang();
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <Backdrop onClose={onClose} label={t('close')} />
      <motion.div
        className="glass relative max-h-[88vh] w-full overflow-y-auto rounded-b-none p-5 sm:max-w-md sm:rounded-[28px]"
        style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-[20px] font-bold">{title}</h2>
          <button className="btn min-h-[44px]" onClick={onClose}>{t('close')}</button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Drawer: a spring slide-up bottom sheet on phones (drag it down to close), and a side panel on wide screens.
 * The morph from the person card was not shipped: it needs the card to unmount while the drawer is open, which
 * fights the board layout, so this uses the plain spring slide-up.
 */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const reduce = useReducedMotion();
  const { t } = useLang();
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <Backdrop onClose={onClose} label={t('close')} />
      <motion.section
        className="glass absolute bottom-0 left-0 right-0 flex max-h-[88vh] touch-pan-y flex-col rounded-b-none rounded-t-[28px] sm:bottom-0 sm:left-auto sm:right-0 sm:top-0 sm:h-full sm:max-h-none sm:w-[460px] sm:rounded-none sm:rounded-l-[28px]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        initial={reduce ? false : { y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={SPRING}
        drag={reduce ? false : 'y'}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.4 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 600) onClose();
        }}
      >
        {/* grab handle: drag from here (phones) */}
        <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
          <span className="h-1.5 w-12 rounded-full bg-[#7e8ca0]/60" />
        </div>
        <div className="flex items-center justify-between gap-2 border-b border-[#b9c4d1]/60 px-5 py-4">
          <h2 className="text-[20px] font-bold">{title}</h2>
          <button className="btn min-h-[44px]" onClick={onClose}>{t('close')}</button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </motion.section>
    </div>
  );
}
