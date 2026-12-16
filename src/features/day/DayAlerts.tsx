import { useEffect } from 'react';
import { livedDay } from '../../domain/dates';
import { formatTime } from '../../domain/tracking';
import { useSetting } from '../../hooks/useSettings';
import { chime } from '../focus/useTimer';
import { useDayPlan } from './useDayPlan';

const SEEN = 'luztoria-avisados';

/** Avisa a la hora de cada hábito. Solo puede hacerlo con la app abierta: no hay servidor. */
export function DayAlerts() {
  const on = useSetting<boolean>('dayAlerts', false);
  return on ? <Watcher /> : null;
}

function Watcher() {
  const items = useDayPlan();
  useEffect(() => {
    const due = items?.filter((i) => i.state === 'now') ?? [];
    if (!due.length) return;
    const day = livedDay();
    const saved = JSON.parse(localStorage.getItem(SEEN) ?? '{}') as { day?: string; keys?: string[] };
    const seen = saved.day === day ? (saved.keys ?? []) : [];
    const fresh = due.filter((i) => !seen.includes(i.key + i.time));
    if (!fresh.length) return;
    localStorage.setItem(SEEN, JSON.stringify({ day, keys: [...seen, ...fresh.map((i) => i.key + i.time)] }));
    chime();
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    void navigator.serviceWorker?.getRegistration().then((reg) => {
      for (const i of fresh)
        void reg?.showNotification(i.name, {
          body: `${formatTime(i.time!)}${i.detail ? ` · ${i.detail}` : ' · Es la hora'}`,
          icon: 'icons/icon-192.png',
          tag: i.key,
        });
    });
  }, [items]);
  return null;
}
