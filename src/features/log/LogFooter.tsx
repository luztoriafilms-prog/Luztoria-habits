import { CalendarDays, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { removeLog } from '../../db/actions';
import type { Habit, HabitLog, ISODate } from '../../db/types';
import { HAPTIC, vibrate } from '../../hooks/haptics';

export interface LogProps {
  habit: Habit;
  date: ISODate;
  onClose: () => void;
  /** Lectura: abrir con este libro elegido */
  bookId?: string;
  /** Sueño: hora de levantarse ya puesta, para confirmar */
  wake?: string;
}
export type FormProps = LogProps & { log?: HabitLog; logs: HabitLog[] };

/** Final común de cada hoja: guardar, quitar la marca e ir al historial. */
export function Footer({ habit, date, log, onClose, label = 'Guardar' }: LogProps & { log?: HabitLog; label?: string }) {
  const navigate = useNavigate();
  return (
    <>
      <div className="form-actions">
        <button type="submit" className="btn btn-gold">
          {label}
        </button>
        {log && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              if ((log.workout || log.study || log.reading || log.note) && !confirm('¿Borrar lo que anotaste este día?')) return;
              await removeLog(habit.id, date);
              vibrate(HAPTIC.undo);
              onClose();
            }}
          >
            <Trash2 size={16} aria-hidden /> Quitar marca
          </button>
        )}
      </div>
      <button
        type="button"
        className="log-link"
        onClick={() => {
          onClose();
          navigate(`/registro/${habit.id}`);
        }}
      >
        <CalendarDays size={15} aria-hidden /> Ver historial y totales
      </button>
    </>
  );
}
