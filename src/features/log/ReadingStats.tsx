import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HabitLog, ISODate } from '../../db/types';
import { formatLongDate, WEEKDAY_NAME, WEEKDAY_SHORT } from '../../domain/dates';
import { dayPages, pagesByWeekday, paceOf, perPageText, sessionsBetween } from '../../domain/reading';
import { previousSlice, type Period } from '../../domain/stats';
import { formatHours, formatQty, withUnit } from '../../domain/tracking';
import { BarTrend, type Bar } from '../../components/charts/BarTrend';
import '../reading/reading.css';

export interface Bucket {
  key: string;
  label: string;
  from: ISODate;
  to: ISODate;
}
interface Props {
  logs: HabitLog[];
  period: Period;
  today: ISODate;
  /** Tramos de la gráfica: días, o meses en el año */
  buckets: Bucket[];
}

const PREV = { semana: 'la semana pasada', mes: 'el mes pasado', año: 'el año pasado' } as const;
const plural = (day: string) => (day.endsWith('s') ? day : day + 's');
const avg = (n: number) => withUnit(Math.round(n * 10) / 10, 'páginas');

/** Velocidad, días fuertes y flojos, y avance de cada libro. */
export function ReadingStats({ logs, period, today, buckets }: Props) {
  const pace = paceOf(sessionsBetween(logs, period.from, period.to));
  const prev = previousSlice(period, today);
  const before = paceOf(sessionsBetween(logs, prev.from, prev.to));
  const speeds = buckets.map((b) => paceOf(sessionsBetween(logs, b.from, b.to)).perHour ?? 0);
  const max = Math.max(...speeds, 1);
  const bars: Bar[] = buckets.map((b, i) => ({
    key: b.key,
    label: b.label,
    value: speeds[i] / max,
    title: `${b.label}: ${formatQty(Math.round(speeds[i]))} páginas por hora`,
    amount: speeds[i] ? formatQty(Math.round(speeds[i])) : '',
    future: b.from > today,
    highlight: today >= b.from && today <= b.to,
  }));

  const read = logs.filter((l) => l.date >= period.from && l.date <= period.to && dayPages(l) > 0).sort((a, b) => dayPages(b) - dayPages(a));
  const most = read[0];
  const least = read.at(-1);
  const week = pagesByWeekday(logs, today);
  const ranked = week && [...week].sort((a, b) => b.average - a.average);
  const diff = pace.perHour !== null && before.perHour !== null ? Math.round(pace.perHour - before.perHour) : null;

  return (
    <>
      <section>
        <h2 className="section-title">Tu velocidad</h2>
        {pace.perHour === null ? (
          <p className="muted">Anotá cuánto duraste leyendo y acá vas a ver tu velocidad.</p>
        ) : (
          <div className="card read-card">
            <p className="read-speed">
              <b>{formatQty(Math.round(pace.perHour))}</b> páginas por hora
            </p>
            <p className="read-sub">
              {perPageText(pace)} · {formatHours(pace.minutes)} leyendo
            </p>
            {diff !== null && (
              <p className="read-sub">
                {diff === 0 ? (
                  `Igual de rápido que ${PREV[period.kind]}.`
                ) : (
                  <>
                    <b className={diff > 0 ? 'tx-full' : 'tx-minimum'}>
                      {withUnit(Math.abs(diff), 'páginas')} {diff > 0 ? 'más' : 'menos'} por hora
                    </b>{' '}
                    que {PREV[period.kind]}.
                  </>
                )}
              </p>
            )}
            <BarTrend key={period.from + period.kind} bars={bars} />
          </div>
        )}
      </section>

      <section>
        <h2 className="section-title">Qué días leés más</h2>
        <div className="card read-card">
          {most && least && dayPages(most) > dayPages(least) && (
            <dl className="read-days">
              <div>
                <dt>El día que más</dt>
                <dd>{withUnit(dayPages(most), 'páginas')}</dd>
                <small>{formatLongDate(most.date)}</small>
              </div>
              <div>
                <dt>El día que menos</dt>
                <dd>{withUnit(dayPages(least), 'páginas')}</dd>
                <small>{formatLongDate(least.date)}</small>
              </div>
            </dl>
          )}
          {week && ranked ? (
            <>
              <BarTrend
                bars={week.map((w) => ({
                  key: String(w.day),
                  label: WEEKDAY_SHORT[w.day],
                  value: w.average / Math.max(ranked[0].average, 1),
                  title: `${WEEKDAY_NAME[w.day]}: ${avg(w.average)} en promedio`,
                  amount: w.average ? formatQty(Math.round(w.average)) : '',
                  future: false,
                  highlight: w.day === ranked[0].day,
                }))}
              />
              <p className="read-sub">
                {ranked[0].average === ranked[6].average
                  ? `Leés parejo toda la semana: ${avg(ranked[0].average)} por día.`
                  : `En promedio leés más los ${plural(WEEKDAY_NAME[ranked[0].day])} (${avg(ranked[0].average)}) y menos los ${plural(WEEKDAY_NAME[ranked[6].day])} (${avg(ranked[6].average)}).`}
              </p>
            </>
          ) : (
            <p className="read-sub">Cuando completés una semana, acá vas a ver tus días más fuertes y más flojos.</p>
          )}
        </div>
      </section>

      <Link to="/lectura" className="card book-more">
        Ver tus libros y cuánto te falta <ChevronRight size={18} aria-hidden />
      </Link>
    </>
  );
}
