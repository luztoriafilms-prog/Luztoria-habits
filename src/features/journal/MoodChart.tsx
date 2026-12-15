import { motion, useInView } from 'framer-motion';
import { useMemo, useRef, useState } from 'react';
import type { ISODate, JournalEntry } from '../../db/types';
import { addDays, dateRange } from '../../domain/dates';
import { formatNumber } from '../../domain/format';
import { Segmented } from '../../components/ui/Segmented';
import { MOODS } from './constants';

type Range = '30' | '90' | '365';
const W = 640;
const H = 200;
const PAD = { l: 34, r: 10, t: 12, b: 22 };

/** Línea de ánimo (dorada) y energía (punteada) en el tiempo. */
export function MoodChart({ entries, today }: { entries: JournalEntry[]; today: ISODate }) {
  const [range, setRange] = useState<Range>('30');
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });

  const { mood, energy, days, avgMood, avgEnergy } = useMemo(() => {
    const from = addDays(today, -(Number(range) - 1));
    const days = dateRange(from, today);
    const byDate = new Map(entries.map((e) => [e.date, e]));
    const pts = (key: 'mood' | 'energy') =>
      days
        .map((d, i) => ({ i, v: byDate.get(d)?.[key] }))
        .filter((p): p is { i: number; v: 1 | 2 | 3 | 4 | 5 } => typeof p.v === 'number');
    const mood = pts('mood');
    const energy = pts('energy');
    const avg = (a: { v: number }[]) => (a.length ? a.reduce((s, p) => s + p.v, 0) / a.length : null);
    return { mood, energy, days, avgMood: avg(mood), avgEnergy: avg(energy) };
  }, [entries, range, today]);

  const x = (i: number) => PAD.l + (i / Math.max(1, days.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((5 - v) / 4) * (H - PAD.t - PAD.b);
  const path = (pts: { i: number; v: number }[]) =>
    pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = (pts: { i: number; v: number }[]) =>
    pts.length > 1 ? `${path(pts)} L${x(pts[pts.length - 1].i)},${y(1)} L${x(pts[0].i)},${y(1)} Z` : '';

  const monthTicks = days
    .map((d, i) => ({ d, i }))
    .filter(({ d, i }) => (range === '365' ? d.endsWith('-01') : i % (range === '30' ? 7 : 15) === 0));

  return (
    <div className="card mood-chart" ref={ref}>
      <div className="mood-chart-head">
        <Segmented
          label="Rango"
          value={range}
          onChange={setRange}
          options={[
            { value: '30', label: '30 días' },
            { value: '90', label: '90 días' },
            { value: '365', label: 'Año' },
          ]}
        />
        <div className="mood-avgs">
          <span>
            <i className="dot gold" /> Ánimo {avgMood ? formatNumber(avgMood, 1) : '—'}
          </span>
          <span>
            <i className="dot dash" /> Energía {avgEnergy ? formatNumber(avgEnergy, 1) : '—'}
          </span>
        </div>
      </div>

      {mood.length + energy.length === 0 ? (
        <p className="j-hint" style={{ padding: '24px 0' }}>
          Cuando registrés tu ánimo, aquí vas a ver cómo cambia con el tiempo.
        </p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="mood-svg" role="img" aria-label="Ánimo y energía en el tiempo">
          <defs>
            <linearGradient id="moodFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C9A227" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#C9A227" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[1, 2, 3, 4, 5].map((v) => {
            const M = MOODS[v - 1].icon;
            return (
              <g key={v}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="rgba(237,232,223,0.06)" />
                <M x={4} y={y(v) - 8} width={16} height={16} color="#7d786f" strokeWidth={1.5} />
              </g>
            );
          })}
          {monthTicks.map(({ d, i }) => (
            <text key={d} x={x(i)} y={H - 4} className="hm-label" textAnchor="middle">
              {range === '365'
                ? ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(d.slice(5, 7)) - 1]
                : `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`}
            </text>
          ))}

          <motion.path
            key={'a' + range}
            d={area(mood)}
            fill="url(#moodFill)"
            initial={{ opacity: 0 }}
            animate={{ opacity: inView ? 1 : 0 }}
            transition={{ duration: 1, delay: 0.6 }}
          />
          {energy.length > 1 && (
            <motion.path
              key={'e' + range}
              d={path(energy)}
              fill="none"
              stroke="#b4ada1"
              strokeWidth={1.4}
              strokeDasharray="4 4"
              initial={{ opacity: 0 }}
              animate={{ opacity: inView ? 0.7 : 0 }}
              transition={{ duration: 0.8, delay: 0.4 }}
            />
          )}
          {mood.length > 1 && (
            <motion.path
              key={'m' + range}
              d={path(mood)}
              fill="none"
              stroke="#C9A227"
              strokeWidth={2.2}
              strokeLinejoin="round"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: inView ? 1 : 0 }}
              transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
            />
          )}
          {range === '30' &&
            mood.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={3} fill="#0B0B0C" stroke="#C9A227" strokeWidth={1.6} />)}
        </svg>
      )}
    </div>
  );
}
