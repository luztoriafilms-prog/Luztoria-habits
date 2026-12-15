import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { ISODate } from '../../db/types';
import { addDays, fromISODate, toISODate, weekStart } from '../../domain/dates';
import './calendar.css';

interface Props {
  selected: ISODate;
  max: ISODate;
  /** Marca de cada día: número 1-5 (ánimo) o true (hay entrada sin ánimo) */
  marks: Map<ISODate, number | true>;
  onSelect: (d: ISODate) => void;
}

const monthFmt = new Intl.DateTimeFormat('es-CR', { month: 'long', year: 'numeric' });

export function MonthCalendar({ selected, max, marks, onSelect }: Props) {
  const [month, setMonth] = useState(() => selected.slice(0, 7) + '-01');
  const first = month;
  const d = fromISODate(first);
  const last = toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const start = weekStart(first);
  const days: ISODate[] = [];
  for (let x = start; x <= last || days.length % 7 !== 0; x = addDays(x, 1)) days.push(x);

  const shift = (n: number) => setMonth(toISODate(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  const canNext = toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 1)) <= max;
  const label = monthFmt.format(d).replace(' de ', ' ');

  return (
    <div className="cal">
      <div className="cal-head">
        <button className="icon-btn" onClick={() => shift(-1)} aria-label="Mes anterior">
          <ChevronLeft size={16} />
        </button>
        <span className="cal-title">{label[0].toUpperCase() + label.slice(1)}</span>
        <button className="icon-btn" onClick={() => shift(1)} disabled={!canNext} aria-label="Mes siguiente">
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="cal-grid" role="grid">
        {['L', 'K', 'M', 'J', 'V', 'S', 'D'].map((w) => (
          <span key={w} className="cal-wd" aria-hidden>
            {w}
          </span>
        ))}
        {days.map((day) => {
          const out = day.slice(0, 7) !== first.slice(0, 7);
          const future = day > max;
          const mark = marks.get(day);
          return (
            <button
              key={day}
              className={
                'cal-day' +
                (out ? ' is-out' : '') +
                (day === selected ? ' is-sel' : '') +
                (day === max ? ' is-today' : '') +
                (typeof mark === 'number' ? ` mood-${mark}` : mark ? ' has-entry' : '')
              }
              disabled={future}
              onClick={() => onSelect(day)}
              aria-label={day + (mark ? ', con entrada' : '')}
              aria-pressed={day === selected}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
