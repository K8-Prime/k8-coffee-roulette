import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { KIM_FIXED_VND, computeSplit, formatVND } from '../shared/calc';
import { KIM } from '../shared/participants';
import type { RoundView } from '../shared/types';
import { Card, ErrorBox } from './ui';

export function summaryText(round: RoundView): string {
  const split = computeSplit(round.total);
  const lines = [
    `K8 Coffee Roulette – ${round.title}`,
    `Total: ${formatVND(round.total)} (${round.submitted}/11 submitted)`,
    `${KIM} pays: ${formatVND(KIM_FIXED_VND)}`,
  ];
  if (round.payers) {
    lines.push(`Payer 1: ${round.payers[0]} – ${formatVND(split.payer1)}`);
    lines.push(`Payer 2: ${round.payers[1]} – ${formatVND(split.payer2)}`);
  } else {
    lines.push('Payers: not drawn yet');
  }
  if (split.surplus > 0) lines.push(`Surplus from ${KIM}: ${formatVND(split.surplus)}`);
  lines.push(`Check: ${formatVND(KIM_FIXED_VND)} + payers = ${formatVND(Math.max(round.total, KIM_FIXED_VND))}`);
  return lines.join('\n');
}

export default function Result({ round }: { round: RoundView }) {
  const [copied, setCopied] = useState(false);
  const split = computeSplit(round.total);
  const serverAgrees = round.bill.invariantOk && round.bill.payer1 === split.payer1 && round.bill.payer2 === split.payer2;
  const invariantOk = split.invariantOk && (round.status !== 'DRAWN' || serverAgrees);
  const drawn = round.status === 'DRAWN' && round.payers;

  const copy = async () => {
    const text = summaryText(round);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this summary:', text);
    }
  };

  if (!invariantOk) {
    return <ErrorBox>The split could not be verified (500.000 + payers ≠ total). Please ask the host to check the bill.</ErrorBox>;
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-sm text-white/85">{KIM}</p>
          <p className="text-2xl font-extrabold tabular-nums">{formatVND(KIM_FIXED_VND)}</p>
          <p className="text-sm text-white/85">Fixed amount</p>
        </Card>
        <Card>
          <p className="text-sm text-white/85">Payer 1</p>
          <p className="font-bold">{drawn ? round.payers![0] : 'Not drawn yet'}</p>
          <p className="text-2xl font-extrabold tabular-nums">{drawn ? formatVND(split.payer1) : '—'}</p>
        </Card>
        <Card>
          <p className="text-sm text-white/85">Payer 2</p>
          <p className="font-bold">{drawn ? round.payers![1] : 'Not drawn yet'}</p>
          <p className="text-2xl font-extrabold tabular-nums">{drawn ? formatVND(split.payer2) : '—'}</p>
        </Card>
      </div>

      <Card className="space-y-1">
        <p>Total bill: <strong className="tabular-nums">{formatVND(round.total)}</strong></p>
        {split.surplus > 0 && (
          <p>Surplus from {KIM}: <strong className="tabular-nums">{formatVND(split.surplus)}</strong></p>
        )}
        <p className="text-sm text-white/90">
          Check: {formatVND(KIM_FIXED_VND)} + {formatVND(split.payer1)} + {formatVND(split.payer2)} = {formatVND(Math.max(round.total, KIM_FIXED_VND))} ✓
        </p>
      </Card>

      <button type="button" className="btn btn-primary min-h-[48px] w-full" onClick={copy}>
        {copied ? <Check className="mr-2 inline size-4" aria-hidden="true" /> : <Copy className="mr-2 inline size-4" aria-hidden="true" />}
        {copied ? 'Copied!' : 'Copy summary'}
      </button>
    </div>
  );
}
