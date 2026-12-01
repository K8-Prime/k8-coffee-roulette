import { useState } from 'react';
import { PARTICIPANTS } from '../shared/participants';
import type { RoundView } from '../shared/types';
import { Card, Modal } from './ui';

const STATUS_TEXT = { waiting: 'Waiting', ordered: 'Ordered', nodrink: 'No drink' } as const;

export default function NamePicker({ round, onPick }: { round: RoundView; onPick: (name: string) => void }) {
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  const claimed = confirmFor ? round.people.find((p) => p.name === confirmFor) : undefined;

  const choose = (name: string) => {
    const person = round.people.find((p) => p.name === name);
    if (person?.claimedByOther) setConfirmFor(name);
    else onPick(name);
  };

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">Who are <span className="text-[#c93a31]">you?</span></h2>
        <p className="text-[#6b6770]">Tap your name. It is remembered on this device.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {PARTICIPANTS.map((name) => {
          const p = round.people.find((x) => x.name === name);
          return (
            <button
              key={name}
              type="button"
              onClick={() => choose(name)}
              className="btn flex min-h-[56px] flex-col items-start justify-center rounded-2xl text-left"
            >
              <span>{name}</span>
              <span className="text-xs font-medium text-[#6b6770]">{p ? STATUS_TEXT[p.status] : ''}</span>
            </button>
          );
        })}
      </div>

      {claimed && (
        <Modal title="Already ordered from another device" onClose={() => setConfirmFor(null)}>
          <p className="mb-2">
            {claimed.name} was last edited from another device
            {claimed.updatedAt ? ` at ${new Date(claimed.updatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}.
          </p>
          <p className="mb-4 font-semibold">Already ordered from another device — continue?</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary min-h-[44px] flex-1" onClick={() => { const n = confirmFor!; setConfirmFor(null); onPick(n); }}>
              Continue
            </button>
            <button className="btn min-h-[44px] flex-1" onClick={() => setConfirmFor(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </Card>
  );
}
