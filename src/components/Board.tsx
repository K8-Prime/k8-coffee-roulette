import { useEffect, useRef, useState } from 'react';
import { Check, Clock, Ban, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { formatVND } from '../shared/calc';
import { SIZE_LABEL, findAddon, findDrink } from '../shared/menu';
import type { PersonView, RoundView } from '../shared/types';
import { useLang } from '../i18n/react';
import { CountUp, EASE } from './ui';

const STATUS_CLS = {
  waiting: 'border border-[#7E8CA0] bg-white/70 text-[#5B6B80]',
  ordered: 'bg-[#15283D] text-white',
  nodrink: 'bg-[#EAF4FC] text-[#2B79B5]',
} as const;
const STATUS_ICON = { waiting: Clock, ordered: Check, nodrink: Ban } as const;

const initials = (name: string) =>
  name.replace(/^(Mr\.|Ms\.)\s*/, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export interface HostBoardActions {
  canEdit: boolean;
  busy: boolean;
  onEdit: (name: string) => void;
  onNoDrink: (name: string) => void;
  onRemove: (name: string) => void;
}

/** Host only: one compact ⋯ menu per card (Edit, Mark no drink, Remove order). */
function HostMenu({ p, host }: { p: PersonView; host: HostBoardActions }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const pick = (fn: () => void) => {
    setOpen(false);
    fn();
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="btn size-11 min-h-[44px] min-w-[44px] px-0"
        aria-label={t('hostActionsFor', { name: p.name })}
        aria-expanded={open}
        disabled={host.busy}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreHorizontal className="size-5" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="glass absolute right-0 top-12 z-20 w-56 space-y-1 p-2">
          <button role="menuitem" type="button" className="btn w-full justify-start" disabled={!host.canEdit} onClick={() => pick(() => host.onEdit(p.name))}>
            <Pencil className="mr-2 size-4" aria-hidden="true" />{t('menuEdit')}
          </button>
          <button role="menuitem" type="button" className="btn w-full justify-start" disabled={!host.canEdit || p.status === 'nodrink'} onClick={() => pick(() => host.onNoDrink(p.name))}>
            <Ban className="mr-2 size-4" aria-hidden="true" />{t('menuNoDrink')}
          </button>
          <button role="menuitem" type="button" className="btn w-full justify-start" disabled={!host.canEdit || p.status === 'waiting'} onClick={() => pick(() => host.onRemove(p.name))}>
            <Trash2 className="mr-2 size-4" aria-hidden="true" />{t('menuRemove')}
          </button>
        </div>
      )}
    </div>
  );
}

interface CardProps {
  p: PersonView;
  canOrder: boolean;
  busy: boolean;
  onOrder: () => void;
  onNoDrink: () => void;
  host?: HostBoardActions;
}

function PersonCard({ p, canOrder, busy, onOrder, onNoDrink, host }: CardProps) {
  const { t, time } = useLang();
  const reduce = useReducedMotion();
  const hasOrder = p.status !== 'waiting';
  const Icon = STATUS_ICON[p.status];
  const statusText = p.status === 'waiting' ? t('stWaiting') : p.status === 'ordered' ? t('stOrdered') : t('stNoDrink');
  return (
    <motion.article
      layout={!reduce}
      transition={{ layout: { duration: 0.6, ease: EASE } }}
      className="glass-sm sheen lift flex h-full flex-col gap-3 p-4 sm:p-5"
      aria-label={p.name}
    >
      <div className="flex items-center gap-3">
        <div aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#EAF4FC] text-sm font-bold text-[#2B79B5]">
          {initials(p.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{p.name}</p>
          <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLS[p.status]}`}>
            <Icon className="size-3" aria-hidden="true" />
            {statusText}
          </span>
        </div>
        {host && host.canEdit && <HostMenu p={p} host={host} />}
      </div>

      {p.lines.length > 0 && (
        <ul className="space-y-1 text-sm text-[#5B6B80]">
          {p.lines.map((l, i) => {
            const drink = findDrink(l.drinkId);
            const extras = l.addonIds.map((id) => findAddon(id)?.label).filter(Boolean);
            if (l.ownTumbler) extras.push(t('tumblerTag'));
            return (
              <li key={i} className="flex justify-between gap-2">
                <span className="min-w-0 break-words">
                  {l.quantity}× {drink?.name} ({SIZE_LABEL[l.size]}){extras.length ? ` · ${extras.join(', ')}` : ''}
                </span>
                <span className="shrink-0 tabular-nums">{formatVND(l.linePrice)}</span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-auto flex items-center justify-between border-t border-[#b9c4d1]/60 pt-2 text-sm">
        <span className="text-[#5B6B80]">{hasOrder && p.updatedAt ? t('lastEdited', { time: time(p.updatedAt) }) : ''}</span>
        <span className="font-bold tabular-nums">{formatVND(p.subtotal)}</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary min-h-[44px] flex-1" disabled={!canOrder || busy} onClick={onOrder}>
          {hasOrder ? t('editOrder') : t('order')}
        </button>
        <button type="button" className="btn min-h-[44px] flex-1" disabled={!canOrder || busy || p.status === 'nodrink'} onClick={onNoDrink}>
          {t('noDrinkBtn')}
        </button>
      </div>
    </motion.article>
  );
}

interface BoardProps {
  round: RoundView;
  /** Whether orders can be placed now (round OPEN and current). */
  canOrder: boolean;
  busy: boolean;
  onOrder: (name: string) => void;
  onNoDrink: (name: string) => void;
  host?: HostBoardActions;
}

/** Order board: one card per person, in a grid of 1 to 4 columns by width. Anyone can order for anyone. */
export default function Board({ round, canOrder, busy, onOrder, onNoDrink, host }: BoardProps) {
  const { t } = useLang();
  return (
    <div className="space-y-4">
      <div className="rounded-[28px] bg-gradient-to-br from-[#214A75] to-[#3A78B5] p-5 text-white shadow-[0_16px_36px_rgba(33,74,117,0.3)]">
        <p className="text-sm font-semibold opacity-90">{t('grandTotal')}</p>
        <p className="text-3xl font-extrabold tabular-nums sm:text-4xl" aria-live="polite">
          <CountUp value={round.total} format={formatVND} />
        </p>
        <p className="mt-1 font-semibold" aria-live="polite">{t('submittedCount', { count: round.submitted })}</p>
      </div>

      <div className="grid gap-3 min-[640px]:grid-cols-2 min-[1280px]:grid-cols-3 min-[1680px]:grid-cols-4">
        {round.people.map((p) => (
          <PersonCard
            key={p.name}
            p={p}
            canOrder={canOrder && round.current}
            busy={busy}
            onOrder={() => onOrder(p.name)}
            onNoDrink={() => onNoDrink(p.name)}
            host={host && round.current ? host : undefined}
          />
        ))}
      </div>
    </div>
  );
}
