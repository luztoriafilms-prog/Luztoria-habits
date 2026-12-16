import { useEffect, useState } from 'react';
import { livedDay, today } from '../domain/dates';

/** La hora actual, refrescada cada minuto y al volver a la app. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const id = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  return now;
}

/** El día que se está viviendo ('YYYY-MM-DD'); cambia solo a las 3 a. m. */
export function useToday(): string {
  return livedDay(useNow());
}

/** La fecha del calendario, que cambia a medianoche. Para los movimientos de plata. */
export function useCalendarDate(): string {
  return today(useNow());
}
