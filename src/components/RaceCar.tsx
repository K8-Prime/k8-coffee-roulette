// Original side-view race car drawn in SVG, with the racer's animal sitting in the cockpit.
// Facing right. No external images, no brand or game artwork.
import ChibiHead, { type Expression } from './ChibiHead';

export interface Puff {
  x: number;
  y: number;
  r: number;
  opacity: number;
  color: string;
}

export const CAR_W = 72;
/** Wrapper height: label + driver + car body. */
export const CAR_BOX_H = 66;

interface CarSvgProps {
  color: string;
  number: number;
  /** Wheel rotation in degrees. Driven by distance travelled, so spokes turn with speed. */
  wheelAngle?: number;
  puffs?: Puff[];
  glow?: string;
  width?: number;
}

/** The car alone (no driver). Used for the mini icons in podium and ranking too. */
export function CarSvg({ color, number, wheelAngle = 0, puffs = [], glow, width = 72 }: CarSvgProps) {
  const height = (width * 32) / 72;
  return (
    <svg
      viewBox="0 0 72 32"
      width={width}
      height={height}
      className="block overflow-visible"
      aria-hidden="true"
      style={glow ? { filter: `drop-shadow(0 0 5px ${glow}) drop-shadow(0 0 10px ${glow})` } : undefined}
    >
      {puffs.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.color} opacity={p.opacity} />
      ))}

      {/* rear wing */}
      <rect x="8" y="12" width="1.8" height="8" fill="#1d1d1d" />
      <rect x="2.5" y="9" width="13" height="3.2" rx="1" fill={color} stroke="#1d1d1d" strokeWidth="0.6" />

      {/* body: low, long, with a raised nose */}
      <path
        d="M3 25 L3 20 Q3 18 6 18 L15 18 L23 13 L42 13 L49 16 L61 17 L68 19 Q71 20 71 23 L71 25 Z"
        fill={color}
        stroke="#1d1d1d"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      {/* cockpit rim: the driver's lower body is hidden behind the car */}
      <path d="M26 13.6 Q27.5 11.2 31 11.2 L40 11.2 Q43.5 11.2 45 13.6 Z" fill="#1d1d1d" />

      {/* racing goggles and strap across the driver's eyes */}
      <rect x="27" y="0.6" width="18" height="2.6" rx="1.3" fill="#1d1d1d" />
      <circle cx="32.5" cy="3.4" r="2.2" fill="#8fe3ff" stroke="#1d1d1d" strokeWidth="0.8" />
      <circle cx="39.5" cy="3.4" r="2.2" fill="#8fe3ff" stroke="#1d1d1d" strokeWidth="0.8" />

      {/* racing number on the side */}
      <circle cx="50" cy="21" r="4" fill="#ffffff" stroke="#1d1d1d" strokeWidth="0.6" />
      <text x="50" y="22.7" fontSize="5.6" fontWeight="800" textAnchor="middle" fill="#1d1d1d" fontFamily="sans-serif">
        {number}
      </text>

      {/* headlight and front wing */}
      <circle cx="69.5" cy="21.5" r="1.6" fill="#fff6b0" />
      <rect x="65" y="25" width="7" height="2.4" fill="#1d1d1d" />

      {[16, 57].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="25" r="6.2" fill="#141414" />
          <g transform={`rotate(${wheelAngle} ${cx} 25)`}>
            <circle cx={cx} cy="25" r="5.6" fill="none" stroke="#3a3a3a" strokeWidth="1.4" strokeDasharray="1.4 1.6" />
            <circle cx={cx} cy="25" r="3.3" fill="#d7dde3" />
            <path d={`M${cx - 3.3} 25 H${cx + 3.3} M${cx} 21.7 V28.3`} stroke="#6b7280" strokeWidth="0.9" />
          </g>
          <circle cx={cx} cy="25" r="0.9" fill="#555" />
        </g>
      ))}
    </svg>
  );
}

interface RacerCarProps extends Omit<CarSvgProps, 'width'> {
  name: string;
  /** Position along the track (world px). */
  x: number;
  /** Vertical bounce (px) and forward lean (deg). Transforms only, so it stays on the compositor. */
  bounce: number;
  lean: number;
  /** Squash (<1 wide) and stretch: scaleX above 1 when accelerating, below 1 when braking. */
  scaleX?: number;
  scaleY?: number;
  expression: Expression;
  earAngle?: number;
  scarfAngle?: number;
}

/** A racer: name pill above, chibi driver in the cockpit, car body below. */
export function RacerCar({
  name, x, bounce, lean, scaleX = 1, scaleY = 1, expression, earAngle = 0, scarfAngle = 0, color, number, wheelAngle, puffs, glow,
}: RacerCarProps) {
  return (
    <div
      className="absolute left-0 top-[2px] will-change-transform"
      style={{
        width: CAR_W,
        height: CAR_BOX_H,
        transform: `translate3d(${x}px, ${bounce}px, 0) rotate(${lean}deg) scale(${scaleX}, ${scaleY})`,
        transformOrigin: '50% 100%',
      }}
    >
      <span
        className="absolute left-1/2 top-0 max-w-[120px] -translate-x-1/2 truncate whitespace-nowrap rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold leading-tight text-white"
        title={name}
      >
        {name}
      </span>
      {/* driver: the lower part sits behind the car body (rendered before it) */}
      <div className="absolute left-[16px] top-[18px]">
        <ChibiHead name={name} expression={expression} accent={color} size={40} earAngle={earAngle} scarfAngle={scarfAngle} />
      </div>
      <div className="absolute left-0 top-[34px]">
        <CarSvg color={color} number={number} wheelAngle={wheelAngle} puffs={puffs} glow={glow} />
      </div>
    </div>
  );
}

/** Small car icon for the podium and the ranking list. */
export function CarIcon({ color, number, size = 36 }: { color: string; number: number; size?: number }) {
  return <CarSvg color={color} number={number} width={size} />;
}
