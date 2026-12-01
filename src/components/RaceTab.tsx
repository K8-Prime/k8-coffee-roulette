import { useState } from 'react';
import { Flag, RotateCcw } from 'lucide-react';
import { PARTICIPANTS } from '../shared/participants';
import type { RoundView, StateResponse } from '../shared/types';
import { friendlyError, startRace } from '../lib/api';
import { Card, ErrorBox } from './ui';
import Result from './Result';

interface Props {
  round: RoundView;
  deviceId: string;
  onStarted: (state: StateResponse) => void;
  onReplay: () => void;
}

/** The "Race" tab: start the race, replay it, then the result. */
export default function RaceTab({ round, deviceId, onStarted, onReplay }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Legacy rounds drawn before races existed have payers but no race: show the result only.
  if (round.race) {
    return (
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center justify-between gap-2 py-3">
          <p className="text-white/90">The race is over. Payers are the first two finishers.</p>
          <button type="button" className="btn min-h-[44px]" onClick={onReplay}>
            <RotateCcw className="mr-2 inline size-4" aria-hidden="true" />Replay race
          </button>
        </Card>
        <Result round={round} />
      </div>
    );
  }

  if (round.status === 'DRAWN' && round.payers) {
    return <Result round={round} />;
  }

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

  return (
    <div className="space-y-4">
      {err && <ErrorBox>{err}</ErrorBox>}
      <Card className="space-y-3 text-center">
        <Flag className="mx-auto size-8" aria-hidden="true" />
        <p className="text-lg font-bold">Animal race</p>
        <p className="text-white/90">
          Ten racers, one finish line. The first two to cross pay. Mr. Kim always pays 500.000 ₫.
        </p>
        <button
          type="button"
          className="btn btn-primary min-h-[48px] w-full"
          disabled={!ready || busy}
          onClick={start}
        >
          Start race
        </button>
        <p className="text-sm text-white/85" aria-live="polite">
          {ready
            ? 'Everyone has submitted. Anyone can start the race.'
            : missing > 0
              ? `Waiting for ${missing} more ${missing === 1 ? 'person' : 'people'}`
              : 'This round is no longer open for a race.'}
        </p>
      </Card>
    </div>
  );
}
