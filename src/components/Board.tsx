import { Check, Clock, Ban, Pencil, Trash2 } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { formatVND } from '../shared/calc';
import { SIZE_LABEL, findAddon, findDrink } from '../shared/menu';
import type { PersonView, RoundView } from '../shared/types';
import { CountUp } from './ui';

const STATUS_UI = {
  waiting: { label: 'Waiting', cls: 'border border-[#262329]/15 text-[#6b6770]', Icon: Clock },
  ordered: { label: 'Ordered', cls: 'bg-[#262329] text-white', Icon: Check },
  nodrink: { label: 'No drink', cls: 'bg-[#fdd4d2] text-[#8f2a23]', Icon: Ban },
} as const;

const initials = (name: string) =>
  name.replace(/^(Mr\.|Ms\.)\s*/, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

function timeOf(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export interface HostBoardActions {
  canEdit: boolean;
  onEdit: (name: string) => void;
  onNoDrink: (name: string) => void;
  onRemove: (name: string) => void;
  busy: boolean;
}

export function PersonCard({ p, host }: { p: PersonView; host?: HostBoardActions }) {
  const ui = STATUS_UI[p.status];
  const reduce = useReducedMotion();
  return (
    <motion.article
      className="glass flex flex-col gap-3 p-4 sm:p-5"
      whileHover={reduce ? undefined : { y: -5 }}
      transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      aria-label={p.name}
    >
      <div className="flex items-center gap-3">
        <div aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#fdd4d2] text-sm font-bold text-[#8f2a23]">
          {initials(p.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{p.name}</p>
          <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${ui.cls}`}>
            <ui.Icon className="size-3" aria-hidden="true" />
            {ui.label}
          </span>
        </div>
      </div>

      {p.lines.length > 0 && (
        <ul className="space-y-1 text-sm text-[#6b6770]">
          {p.lines.map((l, i) => {
            const drink = findDrink(l.drinkId);
            const extras = l.addonIds.map((id) => findAddon(id)?.label).filter(Boolean);
            if (l.ownTumbler) extras.push('own tumbler');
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

      <div className="mt-auto flex items-center justify-between border-t border-[#262329]/10 pt-2 text-sm">
        <span className="text-[#6b6770]">{p.updatedAt ? `Edited ${timeOf(p.updatedAt)}` : ''}</span>
        <span className="font-bold tabular-nums">{formatVND(p.subtotal)}</span>
      </div>

      {host?.canEdit && (
        <div className="flex flex-wrap gap-2 border-t border-[#262329]/10 pt-3">
          <button type="button" className="btn min-h-[44px] flex-1" disabled={host.busy} onClick={() => host.onEdit(p.name)}>
            <Pencil className="mr-1 size-4" aria-hidden="true" />Edit
          </button>
          <button type="button" className="btn min-h-[44px] flex-1" disabled={host.busy || p.status === 'nodrink'} onClick={() => host.onNoDrink(p.name)}>
            <Ban className="mr-1 size-4" aria-hidden="true" />Mark no drink
          </button>
          <button type="button" className="btn min-h-[44px] flex-1" disabled={host.busy || p.status === 'waiting'} onClick={() => host.onRemove(p.name)}>
            <Trash2 className="mr-1 size-4" aria-hidden="true" />Remove order
          </button>
        </div>
      )}
    </motion.article>
  );
}

/** Live board: hero total card, then one card per person. */
export default function Board({ round, host }: { round: RoundView; host?: HostBoardActions }) {
  return (
    <div className="space-y-4">
      <div className="rounded-[24px] bg-gradient-to-br from-[#d9443a] to-[#f8928a] p-5 text-white shadow-[0_14px_30px_rgba(217,68,58,0.25)]">
        <p className="text-sm font-semibold opacity-90">Grand total</p>
        <p className="text-3xl font-extrabold tabular-nums sm:text-4xl" aria-live="polite">
          <CountUp value={round.total} format={formatVND} />
        </p>
        <p className="mt-1 font-semibold" aria-live="polite">{round.submitted}/11 submitted</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {round.people.map((p) => (
          <PersonCard key={p.name} p={p} host={host} />
        ))}
      </div>
    </div>
  );
}
