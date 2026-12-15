import { useEffect, useState } from 'react';
import { today } from '../domain/dates';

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

/** La fecha de hoy ('YYYY-MM-DD'), que cambia sola a medianoche. */
export function useToday(): string {
  return today(useNow());
}
