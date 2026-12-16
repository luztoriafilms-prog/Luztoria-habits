import { motion } from 'framer-motion';
import { CloudOff, NotebookPen, ShieldCheck } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../../db/schema';
import { setSetting } from '../../db/actions';
import { canShareFiles, downloadBackup, shareBackup } from '../../db/backup';
import type { ISODate } from '../../db/types';
import { reviewDue, weekLabel } from '../../domain/review';
import { addDays, weekStart } from '../../domain/dates';
import { backupDue, daysSince } from '../settings/backupReminder';
import { useSetting } from '../../hooks/useSettings';
import { useSyncState } from '../../sync/engine';
import '../settings/settings.css';

/** Avisos de Hoy: la revisión del domingo y el respaldo semanal. */
export function Nudges({ date }: { date: ISODate }) {
  const reviews = useLiveQuery(() => db.weeklyReviews.where('weekStart').aboveOrEqual(addDays(weekStart(date), -7)).primaryKeys(), [date]);
  const lastBackupAt = useSetting<number | null>('lastBackupAt', null);
  const firstUseAt = useSetting<number | null>('firstUseAt', null);
  const snoozedUntil = useSetting<number | null>('backupSnoozedUntil', null);

  const due = reviews ? reviewDue(date, (w) => reviews.includes(w)) : null;
  const backup = backupDue({ lastBackupAt, firstUseAt, snoozedUntil });
  const sync = useSyncState();
  // Sin internet se arregla solo; esto es lo que necesita que Pablo haga algo.
  const syncBroken = sync.status === 'error' && !!sync.error && !['offline', 'server', 'conflict'].includes(sync.error.kind);
  if (!due && !backup && !syncBroken) return null;
  const days = daysSince(lastBackupAt);

  return (
    <section className="nudges" aria-label="Avisos">
      {syncBroken && (
        <div className="card nudge">
          <span className="nudge-icon">
            <CloudOff size={18} />
          </span>
          <span className="nudge-text">
            <strong>No se está sincronizando</strong>
            <span>{sync.error!.message}</span>
          </span>
          <Link to="/ajustes" className="btn btn-gold btn-sm">
            Revisar
          </Link>
        </div>
      )}
      {due && (
        <motion.div className="card nudge" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <span className="nudge-icon">
            <NotebookPen size={18} />
          </span>
          <span className="nudge-text">
            <strong>Revisión semanal</strong>
            <span>
              {due === weekStart(date) ? 'Es domingo' : 'Quedó pendiente'} · semana del {weekLabel(due)}
            </span>
          </span>
          <Link to={due === weekStart(date) ? '/revision' : `/revision/${due}`} className="btn btn-gold btn-sm">
            Hacerla
          </Link>
        </motion.div>
      )}
      {backup && (
        <motion.div className="card nudge" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <span className="nudge-icon">
            <ShieldCheck size={18} />
          </span>
          <span className="nudge-text">
            <strong>Hacé tu respaldo</strong>
            <span>{days === null ? 'Nunca has respaldado tus datos' : `Último hace ${days} días`}</span>
          </span>
          <span className="nudge-actions">
            <button className="btn btn-gold btn-sm" onClick={() => void (canShareFiles() ? shareBackup() : downloadBackup())}>
              Respaldar
            </button>
            <button className="nudge-later" onClick={() => void setSetting('backupSnoozedUntil', Date.now() + 86_400_000)}>
              Más tarde
            </button>
          </span>
        </motion.div>
      )}
    </section>
  );
}
