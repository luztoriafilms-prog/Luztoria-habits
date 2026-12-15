import { motion } from 'framer-motion';
import { Compass, Quote } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../../db/schema';
import type { Goal, ISODate } from '../../db/types';
import { activeAffirmations, goalProgress, pickOfDay, planningYear } from '../../domain/vision';
import { formatPercent } from '../../domain/format';
import { AffirmationText } from '../../components/motion/Affirmation';

/** Lo que estás buscando, siempre a la vista: palabra del año, afirmación y meta del día. */
export function VisionStrip({ date }: { date: ISODate }) {
  // Año actual; en diciembre, si este año no tiene visión, se muestra la del siguiente.
  const year = useLiveQuery(async () => {
    const y = Number(date.slice(0, 4));
    const next = planningYear(date);
    if (next === y) return y;
    const has = (await db.visions.get(y)) || (await db.goals.where('year').equals(y).count());
    return has ? y : next;
  }, [date]);
  const vision = useLiveQuery(() => (year ? db.visions.get(year) : undefined), [year]);
  const goals = useLiveQuery(async (): Promise<Goal[] | undefined> => (year ? db.goals.where('year').equals(year).sortBy('order') : undefined), [year]);
  const affirmations = useLiveQuery(() => db.affirmations.toArray(), []);
  const logs = useLiveQuery(() => db.habitLogs.where('date').startsWith(`${year}-`).toArray(), [year]);

  if (!year || !goals || !affirmations) return null;
  const aff = pickOfDay(activeAffirmations(affirmations), date);
  const pending = goals.filter((g) => !g.done);
  const goal = pickOfDay(pending.length ? pending : goals, date);
  const word = vision?.word;

  if (!aff && !goal && !word) {
    return (
      <Link to="/vision" className="vstrip vstrip-empty card">
        <Compass size={18} aria-hidden />
        <span>
          Definí tu <strong>visión {year}</strong>: palabra del año, metas y afirmaciones.
        </span>
      </Link>
    );
  }

  return (
    <motion.section
      className="vstrip"
      aria-label="Tu visión"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25, duration: 0.6 }}
    >
      {aff && (
        <blockquote className="vstrip-aff">
          <Quote size={14} aria-hidden />
          <AffirmationText text={aff.text} />
        </blockquote>
      )}
      <Link to="/vision" className="vstrip-meta">
        {word && (
          <span className="vstrip-word">
            <small>{year}</small> {word}
          </span>
        )}
        {goal && (
          <span className="vstrip-goal">
            {goal.title} · <b>{formatPercent(goalProgress(goal, logs ?? []).value)}</b>
          </span>
        )}
      </Link>
    </motion.section>
  );
}
