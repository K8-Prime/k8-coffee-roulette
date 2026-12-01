// Original chibi animal drivers, drawn in SVG. Same animal per person as the emoji mapping in shared/animals.ts.
// Nothing here copies an existing anime, game or brand character.
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

export type Expression = 'determined' | 'happy' | 'shocked' | 'sweating' | 'crying';
type EarKind = 'round' | 'pointed' | 'long' | 'floppy' | 'frog';
type Mark = 'stripes' | 'patches' | 'spots' | 'whiskers' | 'bignose';

interface Look {
  fur: string;
  inner: string;
  muzzle: string;
  ear: EarKind;
  mark?: Mark;
}

const INK = '#1d1d1d';
const SWEAT = '#6ec6ff';
const BLUSH = '#ff8fa3';

/** Animal look per participant name. Racers only; Mr. Kim gets the lion look for the podium if ever shown. */
export const LOOK_BY_NAME: Record<string, Look> = {
  'Mr. Kim': { fur: '#e8b04a', inner: '#f6d39a', muzzle: '#fbe4b4', ear: 'round', mark: 'bignose' },
  'Mr. Thanh': { fur: '#f08a2b', inner: '#fde2c4', muzzle: '#fff3e3', ear: 'round', mark: 'stripes' },
  'Mr. Quang': { fur: '#8a5a3c', inner: '#c79a78', muzzle: '#e7c9a9', ear: 'round' },
  'Mr. Giang': { fur: '#f5f5f5', inner: '#2b2b2b', muzzle: '#2b2b2b', ear: 'round', mark: 'patches' },
  'Mr. Nam': { fur: '#b9bcc4', inner: '#8e939d', muzzle: '#e9ebef', ear: 'round', mark: 'bignose' },
  'Mr. Hieu': { fur: '#5fbf4a', inner: '#c9efb9', muzzle: '#c9efb9', ear: 'frog' },
  'Mr. Thinh': { fur: '#f2863a', inner: '#ffffff', muzzle: '#ffffff', ear: 'pointed' },
  'Ms. Cuc': { fur: '#f4e9dc', inner: '#f7b6c2', muzzle: '#ffffff', ear: 'long' },
  'Ms. Nhung': { fur: '#d9a463', inner: '#f0d2a8', muzzle: '#f7e7cf', ear: 'floppy' },
  'Ms. Kieu Linh': { fur: '#7b8190', inner: '#f7b6c2', muzzle: '#eef0f4', ear: 'pointed', mark: 'whiskers' },
  'Ms. My Linh': { fur: '#c58a4f', inner: '#f2c9a0', muzzle: '#f2d8b8', ear: 'round', mark: 'spots' },
};

const FALLBACK: Look = { fur: '#c9b79c', inner: '#efe2cf', muzzle: '#f7efe3', ear: 'round' };

function Ears({ kind, fur, inner, angle }: { kind: EarKind; fur: string; inner: string; angle: number }) {
  // Ears swing on a spring (framer-motion), so they lag behind the car's acceleration.
  const spring = { type: 'spring' as const, stiffness: 170, damping: 11 };
  if (kind === 'frog') return null;
  if (kind === 'round') {
    return (
      <motion.g animate={{ rotate: angle }} transition={spring} style={{ transformOrigin: '30px 30px' }}>
        <circle cx="12" cy="18" r="8" fill={fur} />
        <circle cx="48" cy="18" r="8" fill={fur} />
        <circle cx="12" cy="18" r="4.4" fill={inner} />
        <circle cx="48" cy="18" r="4.4" fill={inner} />
      </motion.g>
    );
  }
  if (kind === 'pointed') {
    return (
      <motion.g animate={{ rotate: angle }} transition={spring} style={{ transformOrigin: '30px 30px' }}>
        <path d="M9 26 L12 4 L25 16 Z" fill={fur} />
        <path d="M51 26 L48 4 L35 16 Z" fill={fur} />
        <path d="M12 22 L13.5 10 L20 17 Z" fill={inner} />
        <path d="M48 22 L46.5 10 L40 17 Z" fill={inner} />
      </motion.g>
    );
  }
  if (kind === 'long') {
    return (
      <motion.g animate={{ rotate: angle }} transition={spring} style={{ transformOrigin: '30px 36px' }}>
        <ellipse cx="20" cy="7" rx="5" ry="13" fill={fur} />
        <ellipse cx="40" cy="7" rx="5" ry="13" fill={fur} />
        <ellipse cx="20" cy="7" rx="2.6" ry="9" fill={inner} />
        <ellipse cx="40" cy="7" rx="2.6" ry="9" fill={inner} />
      </motion.g>
    );
  }
  // floppy
  return (
    <motion.g animate={{ rotate: angle }} transition={spring} style={{ transformOrigin: '30px 22px' }}>
      <ellipse cx="7" cy="30" rx="6" ry="11" fill={fur} />
      <ellipse cx="53" cy="30" rx="6" ry="11" fill={fur} />
    </motion.g>
  );
}

function Face({ expression }: { expression: Expression }) {
  const L = { x: 22, y: 36 };
  const R = { x: 38, y: 36 };
  const highlight = (x: number, y: number) => (
    <>
      <circle cx={x + 1.3} cy={y - 1.6} r="1.4" fill="#ffffff" />
      <circle cx={x - 1.2} cy={y + 1.4} r="0.6" fill="#ffffff" />
    </>
  );

  let eyes: ReactNode;
  let mouth: ReactNode;
  let extra: ReactNode = null;

  switch (expression) {
    case 'happy':
      eyes = (
        <>
          <path d={`M${L.x - 4.5} ${L.y + 1} Q${L.x} ${L.y - 6} ${L.x + 4.5} ${L.y + 1}`} stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d={`M${R.x - 4.5} ${R.y + 1} Q${R.x} ${R.y - 6} ${R.x + 4.5} ${R.y + 1}`} stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </>
      );
      mouth = <path d="M24 44 Q30 53 36 44 Z" fill="#7a2e2e" stroke={INK} strokeWidth="1" />;
      break;
    case 'shocked':
      eyes = (
        <>
          <circle cx={L.x} cy={L.y} r="5.2" fill="#ffffff" stroke={INK} strokeWidth="1.5" />
          <circle cx={R.x} cy={R.y} r="5.2" fill="#ffffff" stroke={INK} strokeWidth="1.5" />
          <circle cx={L.x} cy={L.y + 0.4} r="2.2" fill={INK} />
          <circle cx={R.x} cy={R.y + 0.4} r="2.2" fill={INK} />
        </>
      );
      mouth = <circle cx="30" cy="48" r="3" fill="#7a2e2e" stroke={INK} strokeWidth="1" />;
      break;
    case 'sweating':
      eyes = (
        <>
          <ellipse cx={L.x} cy={L.y} rx="3.6" ry="4.6" fill={INK} />
          <ellipse cx={R.x} cy={R.y} rx="3.6" ry="4.6" fill={INK} />
          {highlight(L.x, L.y)}
          {highlight(R.x, R.y)}
        </>
      );
      // worried brows, raised toward the middle
      extra = (
        <>
          <path d="M16 29 L25 26" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M44 29 L35 26" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M48 16 Q52.5 22 48 25.5 Q43.5 22 48 16 Z" fill={SWEAT} stroke="#2a7fbf" strokeWidth="0.6" />
        </>
      );
      mouth = <path d="M24 47 Q27 45 30 47 T36 47" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />;
      break;
    case 'crying':
      eyes = (
        <>
          <path d={`M${L.x - 4.5} ${L.y - 1} L${L.x + 4.5} ${L.y - 1}`} stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          <path d={`M${R.x - 4.5} ${R.y - 1} L${R.x + 4.5} ${R.y - 1}`} stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
        </>
      );
      mouth = <path d="M25 49 Q30 45 35 49" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />;
      extra = (
        <>
          <path d="M19 38 Q17 44 19 49 Q21.5 44 19 38 Z" fill={SWEAT} stroke="#2a7fbf" strokeWidth="0.5" />
          <path d="M41 38 Q39 44 41 49 Q43.5 44 41 38 Z" fill={SWEAT} stroke="#2a7fbf" strokeWidth="0.5" />
        </>
      );
      break;
    default: // determined
      eyes = (
        <>
          <ellipse cx={L.x} cy={L.y} rx="3.6" ry="4.4" fill={INK} />
          <ellipse cx={R.x} cy={R.y} rx="3.6" ry="4.4" fill={INK} />
          {highlight(L.x, L.y)}
          {highlight(R.x, R.y)}
        </>
      );
      extra = (
        <>
          <path d="M16 30 L26 33" stroke={INK} strokeWidth="2" strokeLinecap="round" />
          <path d="M44 30 L34 33" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        </>
      );
      mouth = <path d="M25 46 L35 46" stroke={INK} strokeWidth="2" strokeLinecap="round" />;
  }

  return (
    <>
      <ellipse cx="14" cy="44" rx="4" ry="2.6" fill={BLUSH} opacity="0.6" />
      <ellipse cx="46" cy="44" rx="4" ry="2.6" fill={BLUSH} opacity="0.6" />
      {eyes}
      {extra}
      {mouth}
    </>
  );
}

function Marks({ mark, look }: { mark?: Mark; look: Look }) {
  if (mark === 'stripes') {
    return (
      <g stroke="#3b2412" strokeWidth="2" strokeLinecap="round">
        <path d="M30 14 V19" />
        <path d="M23 15 L25 19" />
        <path d="M37 15 L35 19" />
      </g>
    );
  }
  if (mark === 'patches') {
    return (
      <>
        <ellipse cx="20" cy="33" rx="6" ry="5" fill="#2b2b2b" />
        <ellipse cx="40" cy="33" rx="6" ry="5" fill="#2b2b2b" />
      </>
    );
  }
  if (mark === 'spots') {
    return (
      <g fill={look.inner}>
        <circle cx="12" cy="42" r="2" />
        <circle cx="48" cy="42" r="2" />
        <circle cx="50" cy="30" r="1.6" />
      </g>
    );
  }
  if (mark === 'whiskers') {
    return (
      <g stroke={INK} strokeWidth="0.8" strokeLinecap="round">
        <path d="M22 44 L8 42" /><path d="M22 47 L8 48" />
        <path d="M38 44 L52 42" /><path d="M38 47 L52 48" />
      </g>
    );
  }
  return null;
}

export interface ChibiHeadProps {
  name: string;
  expression: Expression;
  /** Helmet and scarf colour: the car body colour, so the driver matches the car. */
  accent: string;
  size?: number;
  /** Ears swing to this angle (degrees); the spring makes them follow with a delay. */
  earAngle?: number;
  /** Scarf tail swing (degrees), also on a spring. */
  scarfAngle?: number;
}

/** One driver's head. Ears, scarf tail and helmet move with springs, the face is swapped per expression. */
export default function ChibiHead({ name, expression, accent, size = 40, earAngle = 0, scarfAngle = 0 }: ChibiHeadProps) {
  const look = LOOK_BY_NAME[name] ?? FALLBACK;
  const spring = { type: 'spring' as const, stiffness: 150, damping: 10 };
  return (
    <svg viewBox="0 0 60 60" width={size} height={size} className="block overflow-visible" aria-hidden="true">
      <Ears kind={look.ear} fur={look.fur} inner={look.inner} angle={earAngle} />

      {/* frog eyes bulge out of the top of the head */}
      {look.ear === 'frog' && (
        <>
          <circle cx="19" cy="14" r="8" fill={look.fur} />
          <circle cx="41" cy="14" r="8" fill={look.fur} />
          <circle cx="19" cy="13" r="4.5" fill="#ffffff" />
          <circle cx="41" cy="13" r="4.5" fill="#ffffff" />
          <circle cx="19.5" cy="13.5" r="2.2" fill={INK} />
          <circle cx="40.5" cy="13.5" r="2.2" fill={INK} />
        </>
      )}

      <circle cx="30" cy="34" r="21" fill={look.fur} />
      <ellipse cx="30" cy="43" rx="10" ry="6.5" fill={look.muzzle} />
      {look.mark !== 'bignose' ? (
        <ellipse cx="30" cy="40" rx="2.6" ry="1.8" fill="#2b1a14" />
      ) : (
        <ellipse cx="30" cy="40" rx="4.6" ry="3.2" fill="#2b1a14" />
      )}
      <Marks mark={look.mark} look={look} />

      {/* helmet pushed up on the head, with goggles on the front */}
      {look.ear !== 'frog' && (
        <>
          <path d="M9 27 Q9 5 30 5 Q51 5 51 27 Z" fill={accent} stroke={INK} strokeWidth="1" />
          <path d="M12 22 H48" stroke={INK} strokeWidth="2.4" />
          <circle cx="24" cy="19.5" r="3.6" fill="#9ee7ff" stroke={INK} strokeWidth="1" />
          <circle cx="36" cy="19.5" r="3.6" fill="#9ee7ff" stroke={INK} strokeWidth="1" />
        </>
      )}
      {look.ear === 'frog' && (
        <path d="M12 26 H48" stroke={INK} strokeWidth="2.4" />
      )}

      <Face expression={expression} />

      {/* scarf with a tail that trails behind on a spring */}
      <path d="M16 53 Q30 61 44 53 L46 58 Q30 67 14 58 Z" fill={accent} stroke={INK} strokeWidth="0.8" />
      <motion.path
        d="M42 56 L49 64 L45 65 L40 58 Z"
        fill={accent}
        stroke={INK}
        strokeWidth="0.8"
        animate={{ rotate: scarfAngle }}
        transition={spring}
        style={{ transformOrigin: '42px 56px' }}
      />
    </svg>
  );
}
