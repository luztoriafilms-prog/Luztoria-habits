import { Moon } from 'lucide-react';
import { useState } from 'react';
import { setSetting } from '../../db/actions';
import type { ISODate } from '../../db/types';
import { addDays, DAY_CLOSES, livedDay, WEEKDAY_NAME, weekday } from '../../domain/dates';
import { bedtimeFor, clockOf, formatTime } from '../../domain/tracking';
import { TimeField } from '../../components/ui/TimeField';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { useSetting } from '../../hooks/useSettings';
import { useNow } from '../../hooks/useToday';

/** La noche que empieza en `date`: se guarda la hora de acostarse y mañana se completa. */
export function Tonight({ date }: { date: ISODate }) {
  const now = useNow();
  const start = useSetting<number | null>('sleepStart', null);
  const [edit, setEdit] = useState('');
  const [error, setError] = useState('');
  if (date !== livedDay(now)) return null;

  const wakeDay = addDays(date, 1);
  const inBed = bedtimeFor(wakeDay, start);
  const value = edit || inBed || clockOf(now);
  const open = now.getHours() >= 18 || now.getHours() < DAY_CLOSES;

  const save = async () => {
    const at = new Date(`${value < '12:00' ? wakeDay : date}T${value}:00`).getTime();
    if (at > Date.now()) return setError('Esa hora todavía no llega. Anotala cuando te acostés.');
    await setSetting('sleepStart', at);
    vibrate(HAPTIC.complete);
    setEdit('');
    setError('');
  };

  return (
    <section className="tonight" aria-label="Esta noche">
      <h3>
        <Moon size={16} aria-hidden /> Esta noche
      </h3>
      {inBed ? (
        <p>
          Te acostaste a las <b>{formatTime(inBed)}</b> El {WEEKDAY_NAME[weekday(wakeDay)]} solo anotás a qué hora te levantaste.
        </p>
      ) : (
        <p>
          Va aparte de la de arriba y cuenta para el {WEEKDAY_NAME[weekday(wakeDay)]}, cuando te levantés.
          {!open && ' Al acostarte, volvé acá o tocá «Me acuesto» en Hoy.'}
        </p>
      )}
      {(open || inBed) && (
        <div className="tonight-row">
          <div className="field">
            <TimeField
              block
              value={value}
              label="Me acuesto a las"
              onChange={(v) => {
                setEdit(v);
                setError('');
              }}
            />
          </div>
          {(!inBed || (edit && edit !== inBed)) && (
            <button type="button" className="btn" onClick={() => void save()}>
              {inBed ? 'Cambiar hora' : 'Me acuesto'}
            </button>
          )}
          {inBed && (
            <button type="button" className="btn btn-ghost" onClick={() => void setSetting('sleepStart', null)}>
              Todavía no
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
