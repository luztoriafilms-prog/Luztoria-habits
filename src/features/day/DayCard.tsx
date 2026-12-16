import { Check, ChevronDown, Clock } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { dayFocus, type DayItem } from '../../domain/day';
import { formatHours, formatTime } from '../../domain/tracking';
import { useDayPlan } from './useDayPlan';
import './day.css';

const STATUS: Record<DayItem['state'], (i: DayItem) => string> = {
  done: () => 'Hecho',
  running: () => 'En curso',
  now: () => 'Ahora',
  late: (i) => `Hace ${formatHours(-i.left)}`,
  next: (i) => `En ${formatHours(i.left)}`,
  free: () => 'Sin hora',
};

function headline(items: DayItem[]): string {
  const running = items.find((i) => i.state === 'running');
  if (running) return `Estás en ${running.name}`;
  const now = items.find((i) => i.state === 'now');
  if (now) return `Ahora toca ${now.name}`;
  const next = items.find((i) => i.state === 'next');
  if (next) return `Sigue ${next.name} en ${formatHours(next.left)}`;
  const late = items.filter((i) => i.state === 'late').length;
  if (late) return late === 1 ? 'Te queda 1 pendiente' : `Te quedan ${late} pendientes`;
  return 'Hiciste todo lo que tenía hora';
}

/** Resumen corto de Hoy: qué se atrasó, qué sigue y, al abrirlo, el día entero. */
export function DayCard({ onOpen }: { onOpen: (habitId: string) => void }) {
  const items = useDayPlan();
  const [all, setAll] = useState(false);
  if (!items?.length) return null;
  const shown = all ? items : dayFocus(items);
  const free = new Set(items.filter((i) => !i.time).map((i) => i.habitId)).size;

  return (
    <section className="card day-card" aria-labelledby="tu-dia">
      <p className="eyebrow" id="tu-dia">
        Tu día
      </p>
      <h2>{headline(items)}</h2>
      {shown.length > 0 && (
        <ul>
          {shown.map((i) => (
            <li key={i.key} className={'is-' + i.state}>
              <button onClick={() => onOpen(i.habitId)}>
                <span className="day-mark" aria-hidden>
                  {i.state === 'done' && <Check size={13} strokeWidth={3} />}
                </span>
                <span className="day-name">
                  {i.name}
                  {i.detail && <small>{i.detail}</small>}
                </span>
                <span className="day-when">
                  <b>{STATUS[i.state](i)}</b>
                  {i.time && <small>{formatTime(i.time)}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="day-foot">
        <button onClick={() => setAll(!all)} aria-expanded={all}>
          <ChevronDown size={15} aria-hidden style={{ transform: all ? 'rotate(180deg)' : undefined }} /> {all ? 'Ver menos' : 'Ver todo mi día'}
        </button>
        <Link to="/horario">
          <Clock size={14} aria-hidden /> {free ? `Poner hora (${free} sin hora)` : 'Cambiar horas'}
        </Link>
      </div>
    </section>
  );
}
