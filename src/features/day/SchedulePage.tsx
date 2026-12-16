import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../../db/schema';
import { setSetting } from '../../db/actions';
import type { Habit } from '../../db/types';
import { formatTime, trackingOf } from '../../domain/tracking';
import { Icon } from '../../components/ui/Icon';
import { useSetting } from '../../hooks/useSettings';
import './day.css';

const setTime = (id: string, time?: string) => db.habits.update(id, { time, updatedAt: Date.now() });

/** Horas que ya salen de otro dato del hábito (sueño, lista con hora). */
function ownTimes(h: Habit): string | null {
  if (trackingOf(h) === 'sleep' && h.sleep) return `Levantarme ${formatTime(h.sleep.wake)} · acostarme ${formatTime(h.sleep.bed)}`;
  const times = trackingOf(h) === 'checklist' ? (h.items ?? []).map((i) => i.time) : [];
  if (!times.length || times.some((t) => !t)) return null;
  return [...new Set(times as string[])].sort().map(formatTime).join(' · ');
}

/** Todas las horas en una sola pantalla. Se guardan solas. */
export function SchedulePage() {
  const navigate = useNavigate();
  const habits = useLiveQuery(() => db.habits.where('archived').equals(0).sortBy('order'), []);
  const alerts = useSetting<boolean>('dayAlerts', false);
  const [denied, setDenied] = useState(false);
  /** Veces que se quitó una hora: vuelve a dibujar el campo vacío */
  const [cleared, setCleared] = useState(0);

  const toggleAlerts = async (on: boolean) => {
    setDenied(false);
    if (on && 'Notification' in window && (await Notification.requestPermission()) !== 'granted') setDenied(true);
    await setSetting('dayAlerts', on);
  };

  return (
    <div className="page">
      <button className="back-link day-back" onClick={() => navigate(-1)}>
        <ArrowLeft size={16} aria-hidden /> Volver
      </button>
      <h1 className="page-title">A qué hora</h1>
      <p className="muted day-intro">Hacerlo siempre a la misma hora ayuda a que se vuelva hábito. Se guarda solo.</p>

      <ul className="card day-times">
        {habits?.map((h) => {
          const own = ownTimes(h);
          return (
            <li key={h.id}>
              <span style={{ color: h.color, display: 'grid' }}>
                <Icon name={h.icon} size={18} />
              </span>
              <span className="day-name">
                {h.name}
                {own && <small>{own}</small>}
              </span>
              {own ? (
                <Link to={`/habitos/${h.id}`}>Cambiar</Link>
              ) : (
                <>
                  {/* Sin controlar: mientras se escribe la hora a medias, el valor llega vacío. */}
                  <input
                    key={cleared}
                    type="time"
                    defaultValue={h.time ?? ''}
                    aria-label={`Hora de ${h.name}`}
                    onChange={(e) => e.target.value && void setTime(h.id, e.target.value)}
                  />
                  <button className="icon-btn" aria-label={`Quitar la hora de ${h.name}`} disabled={!h.time} onClick={() => void setTime(h.id, undefined).then(() => setCleared((n) => n + 1))}>
                    <X size={15} />
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>

      <h2 className="section-title">Avisos</h2>
      <div className="card day-alerts">
        <label className="switch-row">
          <input type="checkbox" checked={alerts} onChange={(e) => void toggleAlerts(e.target.checked)} />
          <span>Avisarme a la hora de cada hábito</span>
        </label>
        <p>Suena mientras Luztoria está abierta en este dispositivo. Con la app cerrada no puede avisar: para lo que no se te puede pasar, usá la alarma del celular.</p>
        {denied && <p className="form-error">El navegador no dio permiso para notificaciones. Con la app abierta igual va a sonar.</p>}
      </div>
    </div>
  );
}
