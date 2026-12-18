import { Moon } from 'lucide-react';
import type { Habit, HabitLog, ISODate } from '../../db/types';
import { fromISODate } from '../../domain/dates';
import { lateNights } from '../../domain/lateNight';
import { Icon } from '../../components/ui/Icon';

interface Props {
  habits: Habit[];
  logs: HabitLog[];
  from: ISODate;
  to: ISODate;
}

const dayMonth = new Intl.DateTimeFormat('es-CR', { weekday: 'long', day: 'numeric', month: 'short' });
const formatDayMonth = (d: ISODate) => dayMonth.format(fromISODate(d));

/** Lo que se te fue a la madrugada: para ver dónde se te está yendo el día. */
export function LateNight({ habits, logs, from, to }: Props) {
  const r = lateNights(habits, logs, from, to);
  return (
    <section>
      <h2 className="section-title">De madrugada</h2>
      <div className="card late-card">
        {r.total === 0 ? (
          <p>
            <Moon size={16} aria-hidden /> En este periodo no terminaste nada después de las 12. Así se hace.
          </p>
        ) : (
          <>
            <p>
              <Moon size={16} aria-hidden />
              <span>
                <b>{r.nights === 1 ? '1 noche' : `${r.nights} noches`}</b> terminaste hábitos después de las 12
                {r.total > r.nights ? ` (${r.total} en total)` : ''}.
              </span>
            </p>
            <ul>
              {r.byHabit.map(({ habit, count, last }) => (
                <li key={habit.id} style={{ '--habit': habit.color } as React.CSSProperties}>
                  <span className="habit-icon" aria-hidden>
                    <Icon name={habit.icon} size={16} />
                  </span>
                  <span className="late-name">
                    {habit.name}
                    <small>la última, el {formatDayMonth(last)}</small>
                  </span>
                  <b>{count === 1 ? '1 vez' : `${count} veces`}</b>
                </li>
              ))}
            </ul>
            <small>Los que más se repiten son los que conviene pasar más temprano.</small>
          </>
        )}
      </div>
    </section>
  );
}
