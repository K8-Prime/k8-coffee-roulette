import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Copy } from 'lucide-react';
import { KIM_FIXED_VND, formatAmount, formatVND } from '../shared/calc';
import { barcodeBars, buildReceipt, buildReceiptText } from '../shared/receipt';
import type { RoundView } from '../shared/types';
import { hasStamped, markStamped } from '../lib/storage';
import { useLang } from '../i18n/react';
import { ErrorBox } from './ui';

const INK = '#1d1d1d';
/** The CONFIRMED stamp is real red ink. */
const STAMP = '#C62828';

function Dashed() {
  return <div className="my-2 border-t border-dashed border-[#9a9a9a]" aria-hidden="true" />;
}

/** Solid rule, used above the grand total. */
function Solid() {
  return <div className="my-2 border-t border-[#1d1d1d]" aria-hidden="true" />;
}

/** Bottom tear: a white zig-zag strip that sits under the paper. */
function TornEdge() {
  const N = 30;
  const step = 100 / N;
  const teeth = Array.from({ length: N }, (_, k) => `L${(k * step + step / 2).toFixed(2)} 6 L${((k + 1) * step).toFixed(2)} 0`).join(' ');
  return (
    <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="block h-[6px] w-full drop-shadow-[0_3px_2px_rgba(0,0,0,0.12)]" aria-hidden="true">
      <path d={`M0 0 ${teeth} Z`} fill="#ffffff" />
    </svg>
  );
}

/** The receipt: live while ordering; with a CONFIRMED stamp once the race is done. */
export default function Receipt({ round }: { round: RoundView }) {
  const { t, lang } = useLang();
  const data = buildReceipt(round, lang);
  const reduce = useReducedMotion();
  const stamped = !!round.race && !!data.payers;
  const raceAt = round.race?.createdAt ?? '';
  // Decided once on mount: animate only if this device has not seen the stamp for this race yet.
  const [animateStamp] = useState(() => stamped && !reduce && !hasStamped(round.id, raceAt));
  useEffect(() => {
    if (animateStamp) markStamped(round.id, raceAt);
  }, [animateStamp, round.id, raceAt]);

  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const text = buildReceiptText(data);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t('rcpCopyPrompt'), text);
    }
  };

  const bars = barcodeBars(round.id);

  return (
    <div className="mx-auto w-full max-w-md space-y-3">
      <div className="drop-shadow-[0_12px_18px_rgba(21,40,61,0.25)]">
        <article
          aria-label={t('navReceipt')}
          className="receipt-paper font-receipt relative bg-white px-4 pb-4 pt-5 text-[11.5px] leading-snug text-[#1d1d1d]"
          style={{
            backgroundImage: 'radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1.2px)',
            backgroundSize: '4px 4px',
          }}
        >
          <header className="text-center">
            <p className="text-[15px] font-bold tracking-[0.18em]">{t('rcpBrand')}</p>
            <p className="tracking-wide">{t('rcpSub')}</p>
            <p className="mt-1 uppercase">{data.title}</p>
            <p className="tabular-nums">{data.dateText} {data.timeText}</p>
            <p className="font-bold tabular-nums">{t('rcpSubmitted', { count: data.submitted })}</p>
          </header>

          <Dashed />

          <div className="mb-1 flex gap-2 text-[10px] uppercase text-[#5a5a5a]">
            <span className="min-w-0 flex-1">{t('rcpItem')}</span>
            <span className="w-[72px] shrink-0 text-right">{t('rcpUnit')}</span>
            <span className="w-[84px] shrink-0 text-right">{t('rcpAmount')}</span>
          </div>
          <p className="mb-2 text-right text-[10px] text-[#5a5a5a]">{t('rcpVnd')}</p>

          {data.people.map((p, idx) => (
            <section key={p.name} aria-label={p.name} className="space-y-1">
              {idx > 0 && <Dashed />}
              {p.status === 'ordered' ? (
                <>
                  <p className="font-bold break-words">{p.name.toUpperCase()}</p>
                  {p.lines.map((l, i) => (
                    <div key={i} className="flex gap-2">
                      <div className="min-w-0 flex-1 break-words">
                        <p>{l.qty}x {l.title}</p>
                        {l.detail && <p className="pl-4 text-[10px] text-[#5a5a5a] break-words">+ {l.detail}</p>}
                      </div>
                      <span className="w-[72px] shrink-0 text-right tabular-nums whitespace-nowrap">{formatAmount(l.unit)}</span>
                      <span className="w-[84px] shrink-0 text-right tabular-nums whitespace-nowrap">{formatAmount(l.amount)}</span>
                    </div>
                  ))}
                  <p className="text-right tabular-nums">{t('rcpSubtotal', { amount: formatAmount(p.subtotal) })}</p>
                </>
              ) : (
                <div className="flex items-baseline justify-between gap-2 text-[#5a5a5a]">
                  <span className="break-words">{p.name.toUpperCase()}</span>
                  <span className="shrink-0 uppercase">{p.status === 'nodrink' ? t('rcpNoDrink') : t('rcpNotSubmitted')}</span>
                </div>
              )}
            </section>
          ))}

          <Dashed />

          {/* totals, with the CONFIRMED stamp over the top-right corner */}
          <div className="relative">
            <div className="flex justify-between">
              <span>{t('rcpItems')}</span>
              <span className="tabular-nums">{data.itemCount}</span>
            </div>
            <Solid />
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[12px] font-bold uppercase tracking-wide">{t('rcpGrandTotal')}</p>
              <p className="text-[20px] font-bold tabular-nums leading-tight">{formatVND(data.total)}</p>
            </div>

            {stamped && (
              <motion.div
                aria-label={t('rcpStampAria')}
                className="pointer-events-none absolute -right-2 -top-4 rotate-[-10deg] rounded-[4px] border-2 border-dashed px-2 py-0.5 text-center font-black tracking-[0.12em]"
                style={{ color: STAMP, borderColor: STAMP, opacity: 0.78, mixBlendMode: 'multiply' }}
                initial={animateStamp ? { scale: 1.6, opacity: 0, rotate: -10 } : false}
                animate={animateStamp ? { scale: [1.6, 1, 1.04, 1], opacity: [0, 0.9, 0.9, 0.78], x: [0, -3, 3, 0] } : undefined}
                transition={{ duration: 0.4 }}
              >
                <div className="text-[12px] leading-none">{t('rcpStamp')}</div>
                <div className="mt-0.5 text-[8px] font-semibold tracking-normal tabular-nums">{data.raceDateText}</div>
              </motion.div>
            )}
          </div>

          <Dashed />

          <div className="space-y-0.5 tabular-nums">
            <div className="flex justify-between gap-2">
              <span className="break-words">{t('rcpKim')}</span>
              <span className="shrink-0">{formatVND(KIM_FIXED_VND)}</span>
            </div>
            {data.payers ? (
              <>
                <div className="flex justify-between gap-2">
                  <span className="min-w-0 break-words">{t('rcpPayer1', { name: data.payers[0] })}</span>
                  <span className="shrink-0">{formatVND(data.split.payer1)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="min-w-0 break-words">{t('rcpPayer2', { name: data.payers[1] })}</span>
                  <span className="shrink-0">{formatVND(data.split.payer2)}</span>
                </div>
              </>
            ) : (
              <p className="font-bold">{t('rcpTbd')}</p>
            )}
            {data.split.surplus > 0 && (
              <div className="flex justify-between gap-2">
                <span>{t('rcpSurplus')}</span>
                <span className="shrink-0">{formatVND(data.split.surplus)}</span>
              </div>
            )}
            <p className="pt-1 text-[11px] break-words">{t('rcpCheck', { text: `${data.checkText} ${data.checkOk ? '✓' : '✗'}` })}</p>
          </div>

          <Dashed />

          <footer className="flex flex-col items-center text-center">
            <p className="font-bold">{t('rcpThanks')}</p>
            <svg viewBox="0 0 200 40" width="200" height="40" className="mt-2 block max-w-full" role="img" aria-label={t('rcpBarcode')}>
              {bars.map((b, i) => (
                <rect key={i} x={b.x} y="0" width={b.w} height="40" fill={INK} />
              ))}
            </svg>
            <p className="mt-1 break-all text-[10px] text-[#5a5a5a]">{round.id}</p>
          </footer>
        </article>
        <TornEdge />
      </div>

      {!data.checkOk && <ErrorBox>{t('rcpSplitError')}</ErrorBox>}

      <button type="button" className="btn btn-primary min-h-[48px] w-full" onClick={copy}>
        {copied ? <Check className="mr-2 inline size-4" aria-hidden="true" /> : <Copy className="mr-2 inline size-4" aria-hidden="true" />}
        {copied ? t('rcpCopied') : t('rcpCopy')}
      </button>
    </div>
  );
}
