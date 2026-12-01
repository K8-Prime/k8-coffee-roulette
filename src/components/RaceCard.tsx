import { useState } from 'react';
import { Flag, RotateCcw } from 'lucide-react';
import { PARTICIPANTS } from '../shared/participants';
import type { RoundView, StateResponse } from '../shared/types';
import { friendlyError, startRace } from '../lib/api';
import { Card, ErrorBox } from './ui';

interface Props {
  round: RoundView;
  deviceId: string;
  onStarted: (state: StateResponse) => void;
  onReplay: () => void;
}

/** Race card: start the race (anyone, once 11/11 have submitted), or replay the finished race. */
export default function RaceCard({ round, deviceId, onStarted, onReplay }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const missing = PARTICIPANTS.length - round.submitted;
  const ready = missing === 0 && round.current;

  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      onStarted(await startRace({ roundId: round.id, deviceId }));
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (round.race) {
    return (
      <div className="space-y-3">
        {err && <ErrorBox>{err}</ErrorBox>}
        <div className="rounded-[24px] bg-[#262329] p-5 text-white shadow-[0_14px_30px_rgba(38,35,41,0.25)]">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#f8928a]">Race finished</p>
          <p className="mt-1 text-lg font-bold">The first two to cross pay.</p>
          <p className="mt-1 text-sm text-white/80">Mr. Kim always pays 500.000 VND.</p>
          <button type="button" className="btn mt-4 w-full border-transparent bg-white text-[#262329]" onClick={onReplay}>
            <RotateCcw className="mr-2 inline size-4" aria-hidden="true" />Replay race
          </button>
        </div>
      </div>
    );
  }

  if (round.status === 'DRAWN') return null;

  return (
    <Card className="space-y-3">
      {err && <ErrorBox>{err}</ErrorBox>}
      <div className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-2xl bg-[#fdd4d2] text-[#c93a31]" aria-hidden="true">
          <Flag className="size-5" />
        </div>
        <div>
          <p className="text-xl font-extrabold tracking-tight">Animal <span className="text-[#c93a31]">race</span></p>
          <p className="text-sm text-[#6b6770]">Ten racers, one finish line. Mr. Kim always pays 500.000 VND.</p>
        </div>
      </div>
      <button type="button" className="btn btn-primary min-h-[48px] w-full" disabled={!ready || busy} onClick={start}>
        Start race
      </button>
      <p className="text-center text-sm text-[#6b6770]" aria-live="polite">
        {ready
          ? 'Everyone has submitted. Anyone can start the race.'
          : missing > 0
            ? `Waiting for ${missing} more ${missing === 1 ? 'person' : 'people'}`
            : 'This round is no longer open for a race.'}
      </p>
    </Card>
  );
}
