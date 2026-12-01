import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { PARTICIPANTS } from '../shared/participants';
import { formatVND } from '../shared/calc';
import { SIZE_LABEL } from '../shared/menu';
import { buildMenuView, defaultSize, matchesQuery, type DrinkRow, type MenuCategory, type SizeCell } from '../shared/menuView';
import type { RoundView, SizeKey } from '../shared/types';
import type { CategoryId } from '../shared/menu';
import { useLang } from '../i18n/react';
import type { Key } from '../i18n/en';
import { Card, Modal } from './ui';

const CATEGORY_KEY: Record<CategoryId, Key> = { coffee: 'catCoffee', tea: 'catTea', frappe: 'catFrappe' };
type Tab = CategoryId | 'customizations';

/** One price. Edited prices show the original struck through on hover, or after a tap. */
function Price({ cell, label }: { cell: SizeCell; label: string }) {
  const { t } = useLang();
  const [show, setShow] = useState(false);
  return (
    <button
      type="button"
      className="group inline-flex min-h-[44px] flex-col items-end justify-center text-right tabular-nums"
      onClick={() => setShow((s) => !s)}
      aria-label={label}
    >
      <span className="text-[16px] font-bold">{formatVND(cell.price)}</span>
      {cell.auto && <span className="text-[14px] font-semibold text-[#5B6B80]">{t('menuAuto')}</span>}
      {cell.edited && (
        <span className="text-[14px] font-semibold text-[#2B79B5]">
          {t('menuEdited')}{' '}
          <s className={`${show ? 'inline' : 'hidden'} text-[#5B6B80] group-hover:inline`}>{formatVND(cell.original)}</s>
        </span>
      )}
    </button>
  );
}

/** Desktop table: one row per drink, sizes as columns, "—" where a size does not exist. */
function CategoryTable({ cat, rows, onPick }: { cat: MenuCategory; rows: DrinkRow[]; onPick: (drinkId: string) => void }) {
  const { t } = useLang();
  return (
    <Card className="hidden overflow-x-visible p-0 md:block">
      <table className="w-full border-collapse text-[16px]">
        <thead>
          <tr className="border-b border-[#b9c4d1]/60 text-left text-[14px] uppercase tracking-wide text-[#5B6B80]">
            <th scope="col" className="px-4 py-3">{t('colDrink')}</th>
            {cat.sizes.map((s) => (
              <th key={s} scope="col" className="px-3 py-3 text-right">{SIZE_LABEL[s]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.drinkId} className="border-b border-[#b9c4d1]/40 transition-colors last:border-b-0 hover:bg-[#EAF4FC]">
              <td className="px-4 py-2">
                <button type="button" className="min-h-[44px] text-left font-semibold underline-offset-4 hover:underline" onClick={() => onPick(r.drinkId)}>
                  {r.name}
                </button>
              </td>
              {cat.sizes.map((s) => {
                const cell = r.cells[s];
                return (
                  <td key={s} className="px-3 py-2 text-right">
                    {cell ? <Price cell={cell} label={`${r.name} ${SIZE_LABEL[s]}: ${formatVND(cell.price)}`} /> : <span className="text-[#5B6B80]">—</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Phone cards: name, then the size chips with their prices. No horizontal scrolling. */
function CategoryCards({ rows, onPick }: { rows: DrinkRow[]; onPick: (drinkId: string) => void }) {
  return (
    <div className="grid gap-3 md:hidden">
      {rows.map((r) => (
        <Card key={r.drinkId} small sheen className="space-y-3 p-4">
          <button type="button" className="min-h-[44px] w-full text-left font-bold" onClick={() => onPick(r.drinkId)}>
            {r.name}
          </button>
          <div className="flex flex-wrap gap-2">
            {(Object.values(r.cells) as SizeCell[]).map((cell) => (
              <div key={cell.size} className="rounded-2xl border border-[#b9c4d1]/60 bg-white/80 px-3 py-2 text-[14px]">
                <span className="font-semibold">{SIZE_LABEL[cell.size]}</span>{' · '}
                <Price cell={cell} label={`${r.name} ${SIZE_LABEL[cell.size]}: ${formatVND(cell.price)}`} />
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

export default function MenuPage({ round, canOrder, onPick }: {
  round: RoundView;
  canOrder: boolean;
  /** Start an order for this person with this drink and size. */
  onPick: (name: string, drinkId: string, size: SizeKey) => void;
}) {
  const { t } = useLang();
  const reduce = useReducedMotion();
  const view = useMemo(() => buildMenuView(round.overrides), [round.overrides]);
  const [tab, setTab] = useState<Tab>('coffee');
  const [query, setQuery] = useState('');
  const [pickFor, setPickFor] = useState<string | null>(null);

  const searching = query.trim() !== '';
  const drinkFor = (drinkId: string) => view.categories.flatMap((c) => c.rows).find((r) => r.drinkId === drinkId);
  const pickedRow = pickFor ? drinkFor(pickFor) : undefined;

  const choose = (name: string) => {
    if (!pickFor) return;
    const size = defaultSize(pickFor);
    if (size) onPick(name, pickFor, size);
    setPickFor(null);
  };

  return (
    <motion.div
      className="space-y-4"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: reduce ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Sticky under the header while scrolling. It is a direct child of the page, so it can stick. */}
      <div className="sticky top-24 z-20">
      <Card className="space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label={t('menuTitleB')}>
          {view.categories.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={!searching && tab === c.id}
              className="chip min-h-[44px]"
              onClick={() => setTab(c.id)}
            >
              {t(CATEGORY_KEY[c.id])}
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={!searching && tab === 'customizations'}
            className="chip min-h-[44px]"
            onClick={() => setTab('customizations')}
          >
            {t('menuCustomizations')}
          </button>
        </div>
        <input
          type="search"
          aria-label={t('menuSearch')}
          placeholder={t('menuSearch')}
          className="min-h-[44px] w-full px-4"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </Card>
      </div>

      {/* Search looks across every category; otherwise only the chosen section shows. */}
      {searching ? (
        <SearchResults
          categories={view.categories}
          query={query}
          onPick={(id) => setPickFor(id)}
        />
      ) : tab === 'customizations' ? (
        <Customizations view={view} />
      ) : (
        (() => {
          const cat = view.categories.find((c) => c.id === tab)!;
          return (
            <section aria-label={t(CATEGORY_KEY[cat.id])} className="space-y-3">
              <h2 className="text-[length:var(--fs-title)] font-extrabold tracking-tight">{t(CATEGORY_KEY[cat.id])}</h2>
              <CategoryTable cat={cat} rows={cat.rows} onPick={(id) => setPickFor(id)} />
              <CategoryCards rows={cat.rows} onPick={(id) => setPickFor(id)} />
              {cat.id === 'coffee' && <p className="text-[14px] text-[#5B6B80]">{t('menuAutoNote')}</p>}
            </section>
          );
        })()
      )}

      {searching && view.categories.every((c) => c.rows.every((r) => !matchesQuery(r.name, query))) && (
        <Card className="p-4">{t('menuNoResults')}</Card>
      )}

      <p className="pt-2 text-center text-[14px] text-[#5B6B80]">{t('footerPrices')}</p>
      <p className="text-center text-[14px] text-[#5B6B80]">{t('menuTapHint')}</p>

      {pickFor && pickedRow && (
        <Modal title={`${t('menuOrderThis')} · ${pickedRow.name}`} onClose={() => setPickFor(null)}>
          <p className="mb-3 text-[#5B6B80]">{t('menuChooseName')}</p>
          {!canOrder && <p className="mb-3 font-semibold text-[#8f2a23]">{t('menuLocked')}</p>}
          <div className="grid grid-cols-2 gap-2">
            {PARTICIPANTS.map((name) => (
              <button key={name} type="button" className="btn min-h-[44px] justify-start" disabled={!canOrder} onClick={() => choose(name)}>
                {name}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </motion.div>
  );
}

function SearchResults({ categories, query, onPick }: { categories: MenuCategory[]; query: string; onPick: (drinkId: string) => void }) {
  const { t } = useLang();
  return (
    <div className="space-y-6">
      {categories.map((c) => {
        const rows = c.rows.filter((r) => matchesQuery(r.name, query));
        if (rows.length === 0) return null;
        return (
          <section key={c.id} aria-label={t(CATEGORY_KEY[c.id])} className="space-y-3">
            <h2 className="text-[length:var(--fs-card)] font-extrabold tracking-tight">{t(CATEGORY_KEY[c.id])}</h2>
            <CategoryTable cat={{ ...c, sizes: c.sizes }} rows={rows} onPick={onPick} />
            <CategoryCards rows={rows} onPick={onPick} />
          </section>
        );
      })}
    </div>
  );
}

function Customizations({ view }: { view: ReturnType<typeof buildMenuView> }) {
  const { t } = useLang();
  const groups: { title: string; items: typeof view.addons }[] = [
    { title: t('milk'), items: view.addons.filter((a) => a.group === 'milk') },
    { title: t('sweetness'), items: view.addons.filter((a) => a.group === 'sweet') },
    { title: t('shotsSyrups'), items: view.addons.filter((a) => !['milk', 'sweet'].includes(a.group)) },
  ];
  return (
    <section aria-label={t('menuCustomizations')} className="space-y-3">
      <h2 className="text-[length:var(--fs-title)] font-extrabold tracking-tight">{t('menuCustomizations')}</h2>
      <Card className="space-y-5 p-4 sm:p-5">
        {groups.map((g) => (
          <div key={g.title}>
            <p className="mb-2 font-bold">{g.title}</p>
            <ul className="divide-y divide-[#b9c4d1]/40 text-[16px]">
              {g.items.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-[14px]">
                  <span>{a.label}</span>
                  <span className="text-right tabular-nums">
                    {a.price === 0 ? '—' : formatVND(a.price)}
                    {a.edited && (
                      <span className="block text-[14px] font-semibold text-[#2B79B5]">
                        {t('menuEdited')} <s className="text-[#5B6B80]">{formatVND(a.original)}</s>
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 border-t border-[#b9c4d1]/60 pt-3 text-[14px] font-semibold">
          <span>{t('menuTumblerLabel')}</span>
          <span className="tabular-nums">−{formatVND(view.tumblerDiscount)}</span>
        </div>
      </Card>
    </section>
  );
}
