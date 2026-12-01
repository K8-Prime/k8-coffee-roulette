import { Check, Clock, Ban } from 'lucide-react';
import { formatVND } from '../shared/calc';
import { SIZE_LABEL, findAddon, findDrink } from '../shared/menu';
import type { PersonView, RoundView } from '../shared/types';
import { Card } from './ui';

const STATUS_UI = {
  waiting: { label: 'Waiting', cls: 'bg-white/15 text-white', Icon: Clock },
  ordered: { label: 'Ordered', cls: 'bg-emerald-300/90 text-[#0b3d2e]', Icon: Check },
  nodrink: { label: 'No drink', cls: 'bg-amber-200/90 text-[#3b2410]', Icon: Ban },
} as const;

const initials = (name: string) =>
  name.replace(/^(Mr\.|Ms\.)\s*/, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

function timeOf(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function PersonCard({ p, onEdit }: { p: PersonView; onEdit?: () => void }) {
  const ui = STATUS_UI[p.status];
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <div aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-white/20 font-bold">
          {initials(p.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{p.name}</p>
          <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${ui.cls}`}>
            <ui.Icon className="size-3" aria-hidden="true" />
            {ui.label}
          </span>
        </div>
        {onEdit && (
          <button className="btn min-h-[44px]" onClick={onEdit}>Edit</button>
        )}
      </div>
      {p.lines.length > 0 && (
        <ul className="space-y-1 text-sm text-white/90">
          {p.lines.map((l, i) => {
            const drink = findDrink(l.drinkId);
            const extras = l.addonIds.map((id) => findAddon(id)?.label).filter(Boolean);
            if (l.ownTumbler) extras.push('own tumbler');
            return (
              <li key={i} className="flex justify-between gap-2">
                <span className="min-w-0">
                  {l.quantity}× {drink?.name} ({SIZE_LABEL[l.size]}){extras.length ? ` · ${extras.join(', ')}` : ''}
                </span>
                <span className="shrink-0 tabular-nums">{formatVND(l.linePrice)}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-auto flex items-center justify-between border-t border-white/20 pt-2 text-sm">
        <span className="text-white/80">{p.updatedAt ? `Edited ${timeOf(p.updatedAt)}` : ''}</span>
        <span className="font-bold tabular-nums">{formatVND(p.subtotal)}</span>
      </div>
    </Card>
  );
}

export default function Board({ round, onEdit }: { round: RoundView; onEdit?: (name: string) => void }) {
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-white/85">Grand total</p>
          <p className="text-2xl font-extrabold tabular-nums" aria-live="polite">{formatVND(round.total)}</p>
        </div>
        <p className="text-lg font-bold" aria-live="polite">{round.submitted}/11 submitted</p>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        {round.people.map((p) => (
          <PersonCard key={p.name} p={p} onEdit={onEdit ? () => onEdit(p.name) : undefined} />
        ))}
      </div>
    </div>
  );
}
