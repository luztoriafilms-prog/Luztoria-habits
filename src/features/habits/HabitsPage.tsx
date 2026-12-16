import { AnimatePresence, motion } from 'framer-motion';
import { ArchiveRestore, Check, ChevronDown, ChevronUp, Clock, PenLine, Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { db } from '../../db/schema';
import { reorderHabits, setArchived } from '../../db/actions';
import type { Habit } from '../../db/types';
import { describeFrequency } from '../../domain/schedule';
import { formatTime } from '../../domain/tracking';
import { formatInt } from '../../domain/format';
import { Icon } from '../../components/ui/Icon';
import { useToday } from '../../hooks/useToday';
import { LogSheet } from '../log/LogSheet';
import { CATEGORY_LABEL } from './constants';
import './habits.css';

export function HabitsPage() {
  const habits = useLiveQuery(() => db.habits.orderBy('order').toArray(), []);
  const [showArchived, setShowArchived] = useState(false);

  const today = useToday();
  const logs = useLiveQuery(() => db.habitLogs.where('date').equals(today).toArray(), [today]);
  const logged = new Set(logs?.map((l) => l.habitId));
  const navigate = useNavigate();
  // La hoja para anotar vive en el historial de navegación: el editor también la abre.
  const logId = (useLocation().state as { log?: string } | null)?.log;

  if (!habits) return <div className="page" />;

  const active = habits.filter((h) => !h.archived);
  const logging = active.find((h) => h.id === logId);
  const archived = habits.filter((h) => h.archived);

  const move = (index: number, dir: -1 | 1) => {
    const ids = active.map((h) => h.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + dir, 0, id);
    void reorderHabits(ids);
  };

  return (
    <div className="page">
      <header className="habits-head">
        <div>
          <p className="eyebrow">{active.length} activos</p>
          <h1 className="page-title">Hábitos</h1>
        </div>
        <Link to="/habitos/nuevo" className="btn btn-gold">
          <Plus size={18} aria-hidden /> Nuevo
        </Link>
      </header>

      {active.length > 0 && (
        <Link to="/horario" className="btn habits-times">
          <Clock size={16} aria-hidden /> Poner hora a mis hábitos
        </Link>
      )}

      {active.length === 0 && (
        <p className="muted" style={{ marginTop: 24 }}>
          Todavía no tenés hábitos activos. Empezá con uno pequeño.
        </p>
      )}

      <ul className="habit-cards">
        <AnimatePresence initial={false}>
          {active.map((h, i) => (
            <motion.li
              key={h.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <HabitCard habit={h} logged={logged.has(h.id)} onLog={() => navigate('/habitos', { replace: true, state: { log: h.id } })}>
                <div className="reorder">
                  <button
                    className="icon-btn"
                    aria-label={`Subir ${h.name}`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ChevronUp size={16} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Bajar ${h.name}`}
                    disabled={i === active.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
              </HabitCard>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {logging && (
        <LogSheet key={logging.id} habit={logging} date={today} onClose={() => navigate('/habitos', { replace: true, state: null })} />
      )}

      {archived.length > 0 && (
        <section>
          <button className="archived-toggle" onClick={() => setShowArchived((s) => !s)} aria-expanded={showArchived}>
            Archivados ({archived.length})
            <ChevronDown size={16} style={{ rotate: showArchived ? '180deg' : '0deg', transition: 'rotate .2s' }} />
          </button>
          {showArchived && (
            <ul className="habit-cards is-archived">
              {archived.map((h) => (
                <li key={h.id}>
                  <HabitCard habit={h}>
                    <button className="btn btn-ghost" onClick={() => void setArchived(h.id, false)}>
                      <ArchiveRestore size={16} aria-hidden /> Restaurar
                    </button>
                  </HabitCard>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function HabitCard({ habit: h, logged, onLog, children }: { habit: Habit; logged?: boolean; onLog?: () => void; children?: React.ReactNode }) {
  return (
    <div className="habit-card card" style={{ '--habit': h.color } as React.CSSProperties}>
      <div className="habit-card-body">
      <Link to={`/habitos/${h.id}`} className="habit-card-main">
        <span className="habit-icon" aria-hidden>
          <Icon name={h.icon} size={20} />
        </span>
        <span className="habit-card-text">
          <span className="habit-card-name">{h.name}</span>
          {h.identity && <span className="habit-card-identity">“{h.identity}”</span>}
          <span className="habit-card-meta">
            {[
              CATEGORY_LABEL[h.category],
              describeFrequency(h.frequency),
              h.time && formatTime(h.time),
              h.target && `${formatInt(h.target.value)} ${h.target.unit}`,
            ]
              .filter(Boolean)
              .join('  ·  ')}
          </span>
        </span>
      </Link>
        {onLog && (
          <button type="button" className={'btn btn-sm habit-card-log' + (logged ? ' is-logged' : '')} onClick={onLog} aria-label={`${logged ? 'Anotado hoy' : 'Anotar'}: ${h.name}`}>
            {logged ? <Check size={14} aria-hidden /> : <PenLine size={14} aria-hidden />} {logged ? 'Anotado hoy' : 'Anotar'}
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
