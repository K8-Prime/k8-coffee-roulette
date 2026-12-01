import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Coffee } from 'lucide-react';
import type { RoundStatus } from '../shared/types';

export function Background() {
  const reduce = useReducedMotion();
  return (
    <>
      <div className="bg-animated" aria-hidden="true" />
      <motion.div
        aria-hidden="true"
        className="blob"
        style={{ width: 360, height: 360, left: '-80px', top: '10%', background: '#2fa38f' }}
        animate={reduce ? undefined : { x: [0, 40, 0], y: [0, -30, 0] }}
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden="true"
        className="blob"
        style={{ width: 300, height: 300, right: '-60px', top: '45%', background: '#c8854a' }}
        animate={reduce ? undefined : { x: [0, -30, 0], y: [0, 40, 0] }}
        transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden="true"
        className="blob"
        style={{ width: 240, height: 240, left: '30%', bottom: '-60px', background: '#1d7a6c' }}
        animate={reduce ? undefined : { x: [0, 25, 0], y: [0, -20, 0] }}
        transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut' }}
      />
    </>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`glass p-4 sm:p-5 ${className}`}>{children}</div>;
}

const STATUS_TEXT: Record<RoundStatus, string> = {
  OPEN: 'Ordering open',
  LOCKED: 'Orders locked',
  DRAWN: 'Payers drawn',
};

export function StatusBanner({ status, error, onRetry }: { status: RoundStatus | null; error: string | null; onRetry?: () => void }) {
  return (
    <div role="status" aria-live="polite" className="glass flex flex-wrap items-center gap-3 px-4 py-3">
      <Coffee aria-hidden="true" className="size-5 shrink-0" />
      <span className="font-semibold">{status ? STATUS_TEXT[status] : 'Loading…'}</span>
      {error && (
        <span className="ml-auto flex items-center gap-2 text-sm text-amber-100">
          {error}
          {onRetry && (
            <button className="btn min-h-[44px]" onClick={onRetry}>Retry</button>
          )}
        </span>
      )}
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-2xl border border-red-200/60 bg-red-900/40 px-4 py-3 text-sm text-red-50">
      {children}
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="glass max-h-[92vh] w-full overflow-y-auto rounded-b-none p-4 sm:max-w-lg sm:rounded-[22px]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn min-h-[44px]" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}
