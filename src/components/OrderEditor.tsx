import { useState, type ReactNode } from 'react';
import { Minus, Plus, Trash2, Pencil, Ban, Check, Loader2 } from 'lucide-react';
import { ADDONS, CATEGORIES, DRINKS, SIZE_LABEL, findAddon, findDrink, TUMBLER_DISCOUNT, type CategoryId, type Addon } from '../shared/menu';
import { addonPrice, basePrice } from '../shared/pricing';
import { linePrice, formatVND } from '../shared/calc';
import { MAX_QTY as MAX_QTY_UI } from '../shared/limits';
import type { OrderLine, SizeKey } from '../shared/types';
import { useLang } from '../i18n/react';
import type { Key } from '../i18n/en';

const CATEGORY_KEY: Record<CategoryId, Key> = { coffee: 'catCoffee', tea: 'catTea', frappe: 'catFrappe' };

interface Props {
  lines: OrderLine[];
  noDrink: boolean;
  overrides: Record<string, number>;
  disabled?: boolean;
  busy?: boolean;
  submitLabel: string;
  allowEmpty?: boolean;
  onChange?: (lines: OrderLine[], noDrink: boolean) => void;
  onSubmit: (lines: OrderLine[], noDrink: boolean) => void;
  extraActions?: ReactNode;
  /** Start with this drink and size chosen (used by "order from the menu"). */
  preselect?: { drinkId: string; size: SizeKey };
  /** The save succeeded: the button shows a check and stays disabled while the drawer closes. */
  done?: boolean;
}

const chipBase =
  'min-h-[44px] rounded-2xl border px-3 text-[15px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66AEDC]';
const chipOff = 'border-[#b9c4d1]/60 bg-white text-[#22344A] hover:bg-[#EAF4FC]';
const chipOn = 'border-transparent bg-[#15283D] text-white';

export function lineSummary(line: OrderLine, tumblerLabel = 'Own tumbler'): string {
  const drink = findDrink(line.drinkId);
  const addons = line.addonIds.map((id) => findAddon(id)?.label).filter(Boolean);
  const parts = [`${SIZE_LABEL[line.size]}`, ...addons];
  if (line.ownTumbler) parts.push(tumblerLabel);
  return `${drink?.name ?? line.drinkId} · ${parts.join(', ')}`;
}

export default function OrderEditor({
  lines: initialLines, noDrink: initialNoDrink, overrides, disabled, busy, submitLabel, allowEmpty,
  onChange, onSubmit, extraActions, preselect, done,
}: Props) {
  const { t } = useLang();
  const [lines, setLines] = useState<OrderLine[]>(initialLines);
  const [noDrink, setNoDrink] = useState(initialNoDrink);
  const [cat, setCat] = useState<CategoryId>(() => (preselect ? findDrink(preselect.drinkId)?.category ?? 'coffee' : 'coffee'));
  const [drinkId, setDrinkId] = useState<string | null>(() => preselect?.drinkId ?? null);
  const [size, setSize] = useState<SizeKey | null>(() => preselect?.size ?? null);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [tumbler, setTumbler] = useState(false);
  const [qty, setQty] = useState(1);
  const [editIndex, setEditIndex] = useState<number | null>(null);

  const emit = (nextLines: OrderLine[], nextNoDrink: boolean) => {
    setLines(nextLines);
    setNoDrink(nextNoDrink);
    onChange?.(nextLines, nextNoDrink);
  };

  const resetBuilder = () => {
    setDrinkId(null);
    setSize(null);
    setAddonIds([]);
    setTumbler(false);
    setQty(1);
    setEditIndex(null);
  };

  const drink = drinkId ? findDrink(drinkId) : undefined;
  const base = drink && size ? basePrice(drink.id, size, overrides) : undefined;
  const addonTotal = addonIds.reduce((s, id) => s + (addonPrice(id, overrides) ?? 0), 0);
  const preview = base !== undefined ? linePrice(base, addonTotal, tumbler, qty, TUMBLER_DISCOUNT) : null;
  const orderTotal = lines.reduce((s, l) => {
    const b = basePrice(l.drinkId, l.size, overrides) ?? 0;
    const a = l.addonIds.reduce((x, id) => x + (addonPrice(id, overrides) ?? 0), 0);
    return s + linePrice(b, a, l.ownTumbler, l.quantity, TUMBLER_DISCOUNT);
  }, 0);

  const pickDrink = (id: string) => {
    setDrinkId(id);
    const d = findDrink(id);
    if (d && size && !(size in d.sizes)) setSize(null);
  };

  const toggleAddon = (a: Addon) => {
    setAddonIds((prev) => {
      if (prev.includes(a.id)) return prev.filter((x) => x !== a.id);
      const single = a.group === 'milk' || a.group === 'sweet';
      const kept = single ? prev.filter((id) => findAddon(id)?.group !== a.group) : prev;
      return [...kept, a.id];
    });
  };

  const commitLine = () => {
    if (!drink || !size) return;
    const line: OrderLine = { drinkId: drink.id, size, addonIds, ownTumbler: tumbler, quantity: qty };
    const next = editIndex === null ? [...lines, line] : lines.map((l, i) => (i === editIndex ? line : l));
    emit(next, false);
    resetBuilder();
  };

  const editLine = (i: number) => {
    const l = lines[i];
    setCat(findDrink(l.drinkId)?.category ?? 'coffee');
    setDrinkId(l.drinkId);
    setSize(l.size);
    setAddonIds(l.addonIds);
    setTumbler(l.ownTumbler);
    setQty(l.quantity);
    setEditIndex(i);
  };

  const removeLine = (i: number) => {
    emit(lines.filter((_, idx) => idx !== i), noDrink);
    if (editIndex === i) resetBuilder();
  };

  const toggleNoDrink = () => {
    resetBuilder();
    emit([], !noDrink);
  };

  const canSubmit = !disabled && !busy && (noDrink || lines.length > 0 || !!allowEmpty);
  const categoryDrinks = DRINKS.filter((d) => d.category === cat);
  const milkAddons = ADDONS.filter((a) => a.group === 'milk');
  const sweetAddons = ADDONS.filter((a) => a.group === 'sweet');
  const otherAddons = ADDONS.filter((a) => !['milk', 'sweet'].includes(a.group));

  const renderAddonGroup = (title: string, items: Addon[]) => (
    <div>
      <p className="mb-1 text-[14px] font-semibold text-[#22344A]">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((a) => {
          const on = addonIds.includes(a.id);
          return (
            <button
              key={a.id}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              className={`${chipBase} ${on ? chipOn : chipOff}`}
              onClick={() => toggleAddon(a)}
            >
              {a.label}{a.price ? ` +${formatVND(addonPrice(a.id, overrides) ?? a.price).replace(' VND', '')}` : ''}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Current order lines */}
      <section aria-label={t('yourDrinks')} className="space-y-2">
        {noDrink && <p className="rounded-2xl bg-[#EAF4FC] px-4 py-3 font-semibold">{t('noDrinkThisTime')}</p>}
        {!noDrink && lines.length === 0 && <p className="text-[#5B6B80]">{t('noDrinksYet')}</p>}
        {lines.map((l, i) => {
          const b = basePrice(l.drinkId, l.size, overrides) ?? 0;
          const a = l.addonIds.reduce((x, id) => x + (addonPrice(id, overrides) ?? 0), 0);
          const price = linePrice(b, a, l.ownTumbler, l.quantity, TUMBLER_DISCOUNT);
          return (
            <div key={`${l.drinkId}-${i}`} className="flex items-start gap-2 rounded-2xl bg-[#EAF4FC] p-3">
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-semibold">{l.quantity}× {lineSummary(l, t('tumblerTag'))}</p>
                <p className="text-[14px] text-[#5B6B80]">{formatVND(price)}</p>
              </div>
              <button className="btn min-h-[44px] min-w-[44px] px-2" disabled={disabled} aria-label={t('editDrinkAria')} onClick={() => editLine(i)}>
                <Pencil className="size-4" aria-hidden="true" />
              </button>
              <button className="btn min-h-[44px] min-w-[44px] px-2" disabled={disabled} aria-label={t('removeDrinkAria')} onClick={() => removeLine(i)}>
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
        {lines.length > 0 && <p className="text-right font-semibold">{t('subtotalColon', { price: formatVND(orderTotal) })}</p>}
      </section>

      {/* Builder */}
      {!noDrink && !disabled && (
        <section className="glass-sm space-y-4 p-4" aria-label={t('addDrinkHeading')}>
          <h3 className="font-bold">{editIndex === null ? t('addDrinkHeading') : t('editDrinkHeading')}</h3>

          <div role="tablist" aria-label={t('categoryAria')} className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button key={c.id} role="tab" aria-selected={cat === c.id} className={`${chipBase} ${cat === c.id ? chipOn : chipOff}`} onClick={() => setCat(c.id)}>
                {t(CATEGORY_KEY[c.id])}
              </button>
            ))}
          </div>

          <div className="grid max-h-64 gap-2 overflow-y-auto pr-1">
            {categoryDrinks.map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={drinkId === d.id}
                className={`${chipBase} flex justify-between gap-2 text-left ${drinkId === d.id ? chipOn : chipOff}`}
                onClick={() => pickDrink(d.id)}
              >
                <span>{d.name}</span>
                <span className="shrink-0 text-[15px] opacity-90">
                  {t('fromPrice', { price: formatVND(Math.min(...Object.values(d.sizes).filter((x): x is number => x !== undefined))) })}
                </span>
              </button>
            ))}
          </div>

          {drink && (
            <div>
              <p className="mb-1 text-[14px] font-semibold">{t('sizeLabel')}</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(drink.sizes) as SizeKey[]).map((s) => {
                  const p = basePrice(drink.id, s, overrides) ?? 0;
                  return (
                    <button key={s} type="button" aria-pressed={size === s} className={`${chipBase} ${size === s ? chipOn : chipOff}`} onClick={() => setSize(s)}>
                      {SIZE_LABEL[s]} · {formatVND(p)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {drink && size && (
            <div className="space-y-3">
              <p className="text-[14px] font-semibold">{t('customize')}</p>
              {renderAddonGroup(t('milk'), milkAddons)}
              {renderAddonGroup(t('sweetness'), sweetAddons)}
              {renderAddonGroup(t('shotsSyrups'), otherAddons)}
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={tumbler} className={`${chipBase} ${tumbler ? chipOn : chipOff}`} onClick={() => setTumbler((t) => !t)}>
                  {t('ownTumbler', { amount: formatVND(TUMBLER_DISCOUNT).replace(' VND', '') })}
                </button>
              </div>
            </div>
          )}

          {drink && size && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2" role="group" aria-label={t('quantityAria')}>
                <button type="button" className="btn min-h-[44px] min-w-[44px]" aria-label={t('decreaseQty')} disabled={qty <= 1} onClick={() => setQty((q) => q - 1)}>
                  <Minus className="size-4" aria-hidden="true" />
                </button>
                <span className="w-8 text-center text-[18px] font-bold" aria-live="polite">{qty}</span>
                <button type="button" className="btn min-h-[44px] min-w-[44px]" aria-label={t('increaseQty')} disabled={qty >= MAX_QTY_UI} onClick={() => setQty((q) => q + 1)}>
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </div>
              <p className="text-[18px] font-bold" aria-live="polite">{preview !== null ? formatVND(preview) : ''}</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary min-h-[44px] flex-1" disabled={!drink || !size} onClick={commitLine}>
              {editIndex === null ? t('addToOrder') : t('saveDrink')}
            </button>
            {editIndex !== null && (
              <button type="button" className="btn min-h-[44px]" onClick={resetBuilder}>{t('cancelEdit')}</button>
            )}
          </div>
        </section>
      )}

      {!disabled && (
        <button type="button" className={`${chipBase} w-full ${noDrink ? chipOn : chipOff}`} aria-pressed={noDrink} onClick={toggleNoDrink}>
          <Ban className="mr-2 inline size-4" aria-hidden="true" />
          {t('noDrinkThisTime')}
        </button>
      )}

      {extraActions}

      <button
        type="button"
        className="btn btn-primary min-h-[48px] w-full text-[16px]"
        disabled={!canSubmit || !!done}
        aria-busy={busy}
        onClick={() => onSubmit(lines, noDrink)}
      >
        {busy && !done && <Loader2 className="mr-2 inline size-4 animate-spin" aria-hidden="true" />}
        {done && <Check className="mr-2 inline size-4" aria-hidden="true" />}
        {busy && !done ? t('saving') : submitLabel}
      </button>
      {!canSubmit && !disabled && !busy && (
        <p className="text-center text-[14px] text-[#5B6B80]">{t('needDrinkHint')}</p>
      )}
    </div>
  );
}
