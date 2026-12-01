import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

/** Host only: one compact ⋯ menu per card (Edit, Mark no drink, Remove order).
 * Rendered in a portal on document.body, so the card's clipping never cuts it off.
 * It sits next to the button and flips upward when there is no room below. */
function HostMenu({ p, host }: { p: PersonView; host: HostBoardActions }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const MENU_W = 224;
  const GAP = 8;

  // Place the menu next to the button. Measured after it renders, so the flip uses its real height.
  useLayoutEffect(() => {
    if (!open || !btnRef.current || !menuRef.current) return;
    const b = btnRef.current.getBoundingClientRect();
    const h = menuRef.current.getBoundingClientRect().height;
    const below = b.bottom + GAP;
    const top = below + h > window.innerHeight - GAP && b.top - GAP - h >= GAP ? b.top - GAP - h : below;
    const left = Math.min(Math.max(b.right - MENU_W, GAP), window.innerWidth - MENU_W - GAP);
    setPos({ top, left });
  }, [open]);

  // Close on an outside click, Escape, scroll or resize.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const close = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const pick = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="btn size-11 min-h-[44px] min-w-[44px] px-0"
        aria-label={t('hostActionsFor', { name: p.name })}
        aria-expanded={open}
        disabled={host.busy}
        onClick={() => {
          setPos(null);
          setOpen((o) => !o);
        }}
      >
        <MoreHorizontal className="size-5" aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          className="glass fixed z-50 w-56 space-y-1 p-2"
          style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: 'hidden' }}
        >
          <button role="menuitem" type="button" className="btn w-full justify-start" disabled={!host.canEdit} onClick={() => pick(() => host.onEdit(p.name))}>
            <Pencil className="mr-2 size-4" aria-hidden="true" />{t('menuEdit')}
          </button>
          <button role="menuitem" type="button" className="btn w-full justify-start" disabled={!host.canEdit || p.status === 'nodrink'} onClick={() => pick(() => host.onNoDrink(p.name))}>
            <Ban className="mr-2 size-4" aria-hidden="true" />{t('menuNoDrink')}
          </button>
          <button role="menuitem" type="button" className="btn w-full justify-start" disabled={!host.canEdit || p.status === 'waiting'} onClick={() => pick(() => host.onRemove(p.name))}>
            <Trash2 className="mr-2 size-4" aria-hidden="true" />{t('menuRemove')}
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}

interface CardProps {
  p: PersonView;
  flash?: boolean;
  canOrder: boolean;
  busy: boolean;
  onOrder: () => void;
  onNoDrink: () => void;
  host?: HostBoardActions;
}

function PersonCard({ p, canOrder, busy, onOrder, onNoDrink, host, flash }: CardProps) {
  const { t, time } = useLang();
  const reduce = useReducedMotion();
  const hasOrder = p.status !== 'waiting';
  const Icon = STATUS_ICON[p.status];
  const statusText = p.status === 'waiting' ? t('stWaiting') : p.status === 'ordered' ? t('stOrdered') : t('stNoDrink');
  return (
    <motion.article
      layout={!reduce}
      transition={{ layout: { duration: 0.6, ease: EASE } }}
      data-person={p.name}
      className={`glass-sm sheen lift flex h-full flex-col gap-3 p-4 sm:p-5 ${flash ? 'flash-glow' : ''}`}
      aria-label={p.name}
    >
      <div className="flex items-center gap-3">
        <div aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#EAF4FC] text-[14px] font-bold text-[#2B79B5]">
          {initials(p.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words text-[length:var(--fs-card)] font-semibold">{p.name}</p>
          <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[14px] font-semibold ${STATUS_CLS[p.status]}`}>
            <Icon className="size-3" aria-hidden="true" />
            {statusText}
          </span>
        </div>
        {host && host.canEdit && <HostMenu p={p} host={host} />}
      </div>

      {p.lines.length > 0 && (
        <ul className="space-y-1 text-[16px] text-[#5B6B80]">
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

      <div className="mt-auto flex items-center justify-between border-t border-[#b9c4d1]/60 pt-2 text-[14px]">
        <span className="text-[#5B6B80]">{hasOrder && p.updatedAt ? t('lastEdited', { time: time(p.updatedAt) }) : ''}</span>
        <span className="text-[18px] font-bold tabular-nums">{formatVND(p.subtotal)}</span>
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
  /** The person whose card gets the soft glow (after a save). */
  flashName?: string | null;
  /** Whether orders can be placed now (round OPEN and current). */
  canOrder: boolean;
  busy: boolean;
  onOrder: (name: string) => void;
  onNoDrink: (name: string) => void;
  host?: HostBoardActions;
}

/** Order board: one card per person, in a grid of 1 to 4 columns by width. Anyone can order for anyone. */
export default function Board({ round, canOrder, busy, onOrder, onNoDrink, host, flashName }: BoardProps) {
  const { t } = useLang();
  return (
    <div className="space-y-4">
      <div className="rounded-[28px] bg-gradient-to-br from-[#214A75] to-[#3A78B5] p-5 text-white shadow-[0_16px_36px_rgba(33,74,117,0.3)]">
        <p className="text-[14px] font-semibold opacity-90">{t('grandTotal')}</p>
        <p className="text-[length:var(--fs-big)] font-extrabold tabular-nums sm:text-[length:var(--fs-big)]" aria-live="polite">
          <CountUp value={round.total} format={formatVND} />
        </p>
        <p className="mt-1 font-semibold" aria-live="polite">{t('submittedCount', { count: round.submitted })}</p>
      </div>

      <div className="grid gap-3 min-[640px]:grid-cols-2 min-[1280px]:grid-cols-3 min-[2160px]:grid-cols-4">
        {round.people.map((p) => (
          <PersonCard
            key={p.name}
            p={p}
            canOrder={canOrder && round.current}
            busy={busy}
            onOrder={() => onOrder(p.name)}
            onNoDrink={() => onNoDrink(p.name)}
            flash={flashName === p.name}
            host={host && round.current ? host : undefined}
          />
        ))}
      </div>
    </div>
  );
}
