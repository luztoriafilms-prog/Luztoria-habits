import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, ChevronRight, Equal, Scale } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../../db/schema';
import type { ISODate } from '../../db/types';
import { formatPercent } from '../../domain/format';
import { exerciseTrends, routineSummaries } from '../../domain/strength';
import { trackingOf } from '../../domain/tracking';
import { useSetting } from '../../hooks/useSettings';
import { BodyCards } from '../training/BodyCards';
import '../training/training.css';

/** En Progreso: tu cuerpo y tu fuerza, con el mismo diseño que en Entreno. */
export function BodyProgress({ today }: { today: ISODate }) {
  const navigate = useNavigate();
  const heightCm = useSetting<number | undefined>('heightCm', undefined);
  const chosen = useSetting<Record<string, string>>('exerciseMuscles', {});
  const data = useLiveQuery(async () => {
    const workout = (await db.habits.toArray()).find((h) => !h.archived && trackingOf(h) === 'workout');
    const logs = workout ? await db.habitLogs.where('habitId').equals(workout.id).toArray() : [];
    return { logs, measures: await db.measures.orderBy('date').toArray() };
  }, []);
  if (!data) return null;
  const routines = routineSummaries(exerciseTrends(data.logs, today, chosen), data.logs, today);

  return (
    <section>
      <div className="section-row">
        <h2 className="section-title">Cuerpo y fuerza</h2>
        <Link to="/entreno" className="btn btn-sm">
          Ver todo <ChevronRight size={15} aria-hidden />
        </Link>
      </div>
      <BodyCards measures={data.measures} heightCm={heightCm} only={['weight', 'fat', 'muscle', 'visceral']} />
      {!data.measures.length && (
        <button className="btn btn-gold body-first" onClick={() => navigate('/entreno', { state: { measure: true } })}>
          <Scale size={16} aria-hidden /> Anotar mi primera medición
        </button>
      )}
      <ul className="card strength-mini">
        {routines.map((r) => {
          const I = r.trend === 'up' ? ArrowUp : r.trend === 'down' ? ArrowDown : Equal;
          return (
            <li key={r.id}>
              <span>
                <b>{r.label}</b>
                <small>{r.sessions === 1 ? '1 día' : `${r.sessions} días`} en 4 semanas</small>
              </span>
              {r.change === null ? (
                <span className="tr-badge is-none">Sin comparar</span>
              ) : (
                <span className={`tr-badge is-${r.trend}`}>
                  <I size={12} aria-hidden /> {r.change > 0 ? '+' : ''}
                  {formatPercent(r.change)} fuerza
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
