import { useMemo, useState } from 'react';
import type { ISODate } from '../../db/types';
import type { Rate } from '../../domain/stats';
import { addDays, formatLongDate, fromISODate, weekStart } from '../../domain/dates';
import './heatmap.css';

interface Props {
  /** Último día que se muestra (normalmente hoy) */
  end: ISODate;
  weeks?: number;
  rateFor: (date: ISODate) => Rate;
}

const CELL = 12;
const GAP = 3;
const TOP = 18;
const LEFT = 18;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function level(r: Rate): number {
  if (r.scheduled === 0) return -1; // no tocaba nada
  if (r.done === 0) return 0;
  if (r.rate < 0.34) return 1;
  if (r.rate < 0.67) return 2;
  if (r.rate < 1) return 3;
  return 4;
}

/** Heatmap anual tipo GitHub: columnas = semanas (lunes arriba), filas = días. */
export function Heatmap({ end, weeks = 53, rateFor }: Props) {
  const [selected, setSelected] = useState<ISODate | null>(null);
  const start = addDays(weekStart(end), -7 * (weeks - 1));

  const cells = useMemo(() => {
    const out: { date: ISODate; col: number; row: number; lvl: number; r: Rate }[] = [];
    for (let col = 0; col < weeks; col++) {
      for (let row = 0; row < 7; row++) {
        const date = addDays(start, col * 7 + row);
        if (date > end) break;
        const r = rateFor(date);
        out.push({ date, col, row, lvl: level(r), r });
      }
    }
    return out;
  }, [start, end, weeks, rateFor]);

  const monthLabels = useMemo(() => {
    const out: { col: number; label: string }[] = [];
    let last = -1;
    for (let col = 0; col < weeks; col++) {
      const m = fromISODate(addDays(start, col * 7)).getMonth();
      if (m !== last) {
        if (col < weeks - 1) out.push({ col, label: MONTHS[m] });
        last = m;
      }
    }
    return out.filter((l, i, a) => i === 0 || l.col - a[i - 1].col >= 3);
  }, [start, weeks]);

  const width = LEFT + weeks * (CELL + GAP);
  const height = TOP + 7 * (CELL + GAP);
  const sel = cells.find((c) => c.date === selected);

  return (
    <div className="heatmap">
      <div className="heatmap-scroll">
        <svg width={width} height={height} role="img" aria-label="Mapa de cumplimiento del último año">
          {monthLabels.map((m) => (
            <text key={m.col} x={LEFT + m.col * (CELL + GAP)} y={11} className="hm-label">
              {m.label}
            </text>
          ))}
          {[
            [0, 'L'],
            [2, 'M'],
            [4, 'V'],
            [6, 'D'],
          ].map(([row, l]) => (
            <text key={row} x={0} y={TOP + (row as number) * (CELL + GAP) + 10} className="hm-label">
              {l}
            </text>
          ))}
          {cells.map((c) => (
            <rect
              key={c.date}
              x={LEFT + c.col * (CELL + GAP)}
              y={TOP + c.row * (CELL + GAP)}
              width={CELL}
              height={CELL}
              rx={3}
              className={`hm-cell hm-l${c.lvl}${c.date === selected ? ' is-sel' : ''}${c.date === end ? ' is-today' : ''}`}
              style={{ animationDelay: `${c.col * 14}ms` }}
              onClick={() => setSelected(c.date === selected ? null : c.date)}
            >
              <title>{`${c.date}: ${c.r.done} de ${c.r.scheduled}`}</title>
            </rect>
          ))}
        </svg>
      </div>
      <div className="heatmap-foot">
        <span className="heatmap-sel" aria-live="polite">
          {sel
            ? `${formatLongDate(sel.date)} · ${sel.r.scheduled ? `${sel.r.done} de ${sel.r.scheduled}` : 'nada programado'}${sel.r.minimum ? ` (${sel.r.minimum} mín.)` : ''}`
            : 'Tocá un día para ver el detalle'}
        </span>
        <span className="heatmap-legend" aria-hidden>
          Menos
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} className={`hm-l${l}`} />
          ))}
          Más
        </span>
      </div>
    </div>
  );
}
