import { useState } from 'react';
import { formatPercent } from '../../domain/format';
import type { MuscleState, Trend } from '../../domain/strength';
import { muscleLabel } from '../../domain/tracking';

export const TREND_COLOR: Record<Trend, string> = {
  up: 'var(--ok)',
  flat: '#d6b23a',
  down: 'var(--bad)',
  none: '#2c2c31',
};
export const TREND_WORD: Record<Trend, string> = {
  up: 'Mejorando',
  flat: 'Igual',
  down: 'Bajando',
  none: 'Sin datos',
};

type Shape = { m: string; d?: string; e?: [number, number, number, number] };

const mirror = (cx: number) => 110 - cx;
const pair = (m: string, cx: number, cy: number, rx: number, ry: number): Shape[] => [
  { m, e: [cx, cy, rx, ry] },
  { m, e: [mirror(cx), cy, rx, ry] },
];

const FRONT: Shape[] = [
  ...pair('hombro', 29, 47, 9, 8),
  { m: 'pecho', d: 'M36 49 Q45 44 54 47 L54 67 Q44 72 36 65 Z' },
  { m: 'pecho', d: 'M74 49 Q65 44 56 47 L56 67 Q66 72 74 65 Z' },
  ...pair('biceps', 23, 68, 6, 13),
  { m: 'abdomen', d: 'M41 73 H69 V102 Q55 110 41 102 Z' },
  ...pair('pierna', 43, 144, 9, 27),
  ...pair('pantorrilla', 43, 193, 6.5, 17),
];
const BACK: Shape[] = [
  ...pair('hombro-posterior', 29, 47, 9, 8),
  { m: 'espalda', d: 'M37 45 Q55 39 73 45 L70 99 Q55 106 40 99 Z' },
  ...pair('triceps', 23, 68, 6, 13),
  ...pair('pierna', 45, 117, 10, 10),
  ...pair('pierna', 43, 150, 8.5, 22),
  ...pair('pantorrilla', 43, 193, 8, 17),
];

/** Silueta de base: cabeza, tronco, brazos y piernas. */
function Base() {
  return (
    <g fill="#1d1d21" stroke="rgba(237,232,223,.08)">
      <circle cx="55" cy="17" r="11" />
      <rect x="50" y="26" width="10" height="10" rx="3" />
      <path d="M33 40 Q55 33 77 40 L80 108 Q55 117 30 108 Z" />
      <rect x="16" y="43" width="14" height="44" rx="7" />
      <rect x="80" y="43" width="14" height="44" rx="7" />
      <rect x="13" y="86" width="12" height="40" rx="6" />
      <rect x="85" y="86" width="12" height="40" rx="6" />
      <rect x="33" y="104" width="20" height="112" rx="9" />
      <rect x="57" y="104" width="20" height="112" rx="9" />
    </g>
  );
}

const LABEL: Record<string, string> = { hombro: 'Hombro (frontal y lateral)' };

/** Muñequito de frente y de espalda: cada músculo en verde, amarillo o rojo. */
export function BodyMap({ states }: { states: Record<string, MuscleState> }) {
  const [picked, setPicked] = useState<string | null>(null);
  const fig = (shapes: Shape[], x: number) => (
    <g transform={`translate(${x} 0)`}>
      <Base />
      {shapes.map((s, i) => {
        const st = states[s.m];
        const props = {
          fill: TREND_COLOR[st?.trend ?? 'none'],
          fillOpacity: picked && picked !== s.m ? 0.35 : 0.92,
          stroke: picked === s.m ? 'var(--text)' : 'none',
          strokeWidth: 1.2,
          onClick: () => setPicked(picked === s.m ? null : s.m),
          style: { cursor: 'pointer' },
        };
        return s.e ? <ellipse key={i} cx={s.e[0]} cy={s.e[1]} rx={s.e[2]} ry={s.e[3]} {...props} /> : <path key={i} d={s.d} {...props} />;
      })}
    </g>
  );
  const st = picked ? states[picked] : undefined;
  return (
    <div className="body-map">
      <svg viewBox="0 0 240 232" role="img" aria-label="Cómo viene cada músculo">
        {fig(FRONT, 4)}
        {fig(BACK, 126)}
        <text x="59" y="230" textAnchor="middle">Frente</text>
        <text x="181" y="230" textAnchor="middle">Espalda</text>
      </svg>
      <p className="body-picked" aria-live="polite">
        {picked ? (
          <>
            <b>{LABEL[picked] ?? muscleLabel(picked)}</b>
            {' · '}
            {TREND_WORD[st?.trend ?? 'none']}
            {st?.note ? ` · hiciste ${st.note} en 4 semanas` : st?.change != null ? ` · ${st.change > 0 ? '+' : ''}${formatPercent(st.change)} de fuerza` : ''}
          </>
        ) : (
          'Tocá un músculo para ver cómo viene.'
        )}
      </p>
    </div>
  );
}
