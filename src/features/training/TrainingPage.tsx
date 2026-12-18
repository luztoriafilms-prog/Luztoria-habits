import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Equal, Flame, PenLine, Plus, Scale } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../db/schema';
import { addAbs, setExerciseMuscle } from '../../db/trainingActions';
import type { BodyMeasure, Habit } from '../../db/types';
import { bodySummary, daysSince } from '../../domain/body';
import { formatLongDate } from '../../domain/dates';
import { formatPercent } from '../../domain/format';
import { absState, exerciseKey, exerciseTrends, muscleStates, routineSummaries, trendOf, type ExerciseTrend, type MuscleState, type Trend } from '../../domain/strength';
import { formatQty, MUSCLES, muscleLabel, trackingOf } from '../../domain/tracking';
import { Sparkline } from '../../components/charts/Sparkline';
import { useSetting } from '../../hooks/useSettings';
import { useToday } from '../../hooks/useToday';
import { LogSheet } from '../log/LogSheet';
import { BodyMap, TREND_COLOR, TREND_WORD } from './BodyMap';
import { MeasureSheet } from './MeasureSheet';
import '../habits/habits.css';
import '../log/log.css';
import './training.css';

const isAbs = (h: Habit) => !h.archived && /abdominal/i.test(h.name.normalize('NFD').replace(/[̀-ͯ]/g, ''));
const shortDate = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short' });
const short = (d: string) => shortDate.format(new Date(`${d}T12:00`));

function useTraining() {
  return useLiveQuery(async () => {
    const habits = await db.habits.toArray();
    const workout = habits.find((h) => !h.archived && trackingOf(h) === 'workout');
    const abs = habits.find(isAbs);
    const ids = [workout?.id, abs?.id].filter(Boolean) as string[];
    const logs = ids.length ? await db.habitLogs.where('habitId').anyOf(ids).toArray() : [];
    const measures = await db.measures.orderBy('date').toArray();
    return { workout, abs, logs, measures };
  }, []);
}

/** El hombro de frente junta el frontal y el lateral. */
function withShoulder(states: Record<string, MuscleState>): Record<string, MuscleState> {
  const xs = ['hombro-frontal', 'hombro-lateral'].map((m) => states[m]).filter(Boolean);
  if (!xs.length) return states;
  const change = xs.reduce((s, x) => s + (x.change ?? 0), 0) / xs.length;
  return { ...states, hombro: { change, trend: trendOf(change), count: xs.reduce((s, x) => s + x.count, 0) } };
}

function Change({ change, trend }: { change: number | null; trend: Trend }) {
  if (change === null) return <span className="tr-badge is-none">Sin comparar</span>;
  const I = trend === 'up' ? ArrowUp : trend === 'down' ? ArrowDown : Equal;
  return (
    <span className={`tr-badge is-${trend}`}>
      <I size={12} aria-hidden /> {change > 0 ? '+' : ''}
      {formatPercent(change)}
    </span>
  );
}

/** Fuerza por grupo y medición corporal: dónde estás subiendo y dónde no. */
export function TrainingPage() {
  const data = useTraining();
  const today = useToday();
  const chosen = useSetting<Record<string, string>>('exerciseMuscles', {});
  const heightCm = useSetting<number | undefined>('heightCm', undefined);
  const [logging, setLogging] = useState(false);
  const [measure, setMeasure] = useState<BodyMeasure | 'new' | null>(null);
  if (!data) return <div className="page" />;
  const { workout, abs, logs, measures } = data;

  const workoutLogs = logs.filter((l) => l.habitId === workout?.id);
  const trends = exerciseTrends(workoutLogs, today, chosen);
  const states = withShoulder(muscleStates(trends));
  const absNow = absState(abs, logs, today);
  if (absNow) states.abdomen = absNow;
  const routines = routineSummaries(trends, workoutLogs, today);
  const others = trends.filter((t) => !routines.some((r) => r.id === t.routine));
  const known = Object.entries(states).filter(([m, s]) => m !== 'hombro-frontal' && m !== 'hombro-lateral' && s.trend !== 'none');
  const body = bodySummary(measures, heightCm);
  const last = measures.at(-1);
  const ago = last ? daysSince(last.date, today) : null;

  return (
    <div className="page training">
      <header className="habits-head">
        <div>
          <p className="eyebrow">Fuerza y cuerpo</p>
          <h1 className="page-title">Entrenamiento</h1>
        </div>
        {workout && (
          <button className="btn btn-gold" onClick={() => setLogging(true)}>
            <PenLine size={17} aria-hidden /> Anotar
          </button>
        )}
      </header>

      {!abs && (
        <div className="card abs-offer">
          <Flame size={20} aria-hidden />
          <span>
            <b>Abdominales</b>
            <small>10 minutos, 5 veces por semana. Se pinta en el muñequito según cuánto cumplás.</small>
          </span>
          <button className="btn btn-sm" onClick={() => void addAbs()}>
            <Plus size={15} aria-hidden /> Agregar
          </button>
        </div>
      )}

      <section>
        <h2 className="section-title">Cómo vas</h2>
        <div className="card body-card">
          <BodyMap states={states} />
          <ul className="tr-legend" aria-label="Colores">
            {(['up', 'flat', 'down', 'none'] as Trend[]).map((t) => (
              <li key={t}>
                <i style={{ background: TREND_COLOR[t] }} /> {TREND_WORD[t]}
              </li>
            ))}
          </ul>
          {known.length > 0 ? (
            <ul className="muscle-list">
              {known
                .sort((a, b) => (b[1].change ?? 0) - (a[1].change ?? 0))
                .map(([m, s]) => (
                  <li key={m}>
                    <span>{m === 'hombro' ? 'Hombro' : muscleLabel(m)}</span>
                    {s.note ? <span className={`tr-badge is-${s.trend}`}>{s.note.replace(" de ", "/")}</span> : <Change change={s.change} trend={s.trend} />}
                  </li>
                ))}
            </ul>
          ) : (
            <p className="muted-note">Cuando anotés tus entrenos con peso y repeticiones, aquí vas a ver qué músculos van subiendo.</p>
          )}
          <p className="muted-note">Tu mejor marca de las últimas 4 semanas contra las 4 anteriores. El abdomen, por cuántas veces hiciste Abdominales.</p>
        </div>
      </section>

      <section>
        <h2 className="section-title">Fuerza por rutina</h2>
        <div className="routine-list">
          {routines.map((r) => (
            <div key={r.id} className="card routine-card">
              <div className="routine-head">
                <span>
                  <b>{r.label}</b>
                  <small>{r.sessions === 1 ? '1 día' : `${r.sessions} días`} en las últimas 4 semanas</small>
                </span>
                {r.exercises.length > 0 && <Change change={r.change} trend={r.trend} />}
              </div>
              {r.exercises.length ? <Exercises list={r.exercises} chosen={chosen} /> : <p className="muted-note">Todavía no hay ejercicios con peso en esta rutina.</p>}
            </div>
          ))}
          {others.length > 0 && (
            <div className="card routine-card">
              <div className="routine-head">
                <span>
                  <b>En casa y otros</b>
                </span>
              </div>
              <Exercises list={others} chosen={chosen} />
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="section-row">
          <h2 className="section-title">Medición corporal</h2>
          <button className="btn btn-sm" onClick={() => setMeasure('new')}>
            <Scale size={15} aria-hidden /> Nueva
          </button>
        </div>
        {!last ? (
          <div className="card body-empty">
            <p>Anotá lo que te da la báscula: peso, % de grasa, masa muscular y grasa visceral. Con dos mediciones o más vas a ver cuánto subiste o bajaste.</p>
            <p className="muted-note">Lo ideal es medirte cada 2 semanas, el mismo día y a la misma hora (por ejemplo, en ayunas).</p>
          </div>
        ) : (
          <>
            <p className={'body-when' + (ago! >= 14 ? ' is-due' : '')}>
              Última: {formatLongDate(last.date)} · {ago === 0 ? 'hoy' : ago === 1 ? 'ayer' : `hace ${ago} días`}
              {ago! >= 14 && '. Ya toca medirte.'}
            </p>
            <div className="metric-grid">
              {body.map((m) => (
                <div key={m.key} className={`card metric is-${m.mood}`}>
                  <small>{m.label}</small>
                  <b>
                    {formatQty(m.now)}
                    {m.unit && <span> {m.unit}</span>}
                  </b>
                  {m.sinceFirst !== null ? (
                    <span className="metric-diff">
                      {m.sinceFirst > 0 ? '+' : m.sinceFirst < 0 ? '−' : ''}
                      {formatQty(Math.abs(m.sinceFirst))} desde el {short(m.series[0].date)}
                    </span>
                  ) : (
                    <span className="metric-diff">Primera medición</span>
                  )}
                  <Sparkline values={m.series.map((s) => s.value)} color={m.mood === 'good' ? 'var(--ok)' : m.mood === 'bad' ? 'var(--bad)' : 'var(--gold)'} height={28} />
                </div>
              ))}
            </div>
            <ul className="card measure-list">
              {[...measures].reverse().map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => setMeasure(m)}>
                    <span>{formatLongDate(m.date)}</span>
                    <small>{[m.weight && `${formatQty(m.weight)} kg`, m.fat && `${formatQty(m.fat)} % grasa`, m.muscle && `${formatQty(m.muscle)} kg músculo`].filter(Boolean).join(' · ') || 'Ver'}</small>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {logging && workout && <LogSheet habit={workout} date={today} onClose={() => setLogging(false)} />}
      {measure && <MeasureSheet measure={measure === 'new' ? undefined : measure} today={today} heightCm={heightCm} onClose={() => setMeasure(null)} />}
    </div>
  );
}

/** Cada ejercicio: su último peso, su línea de fuerza y a qué músculo va. */
function Exercises({ list, chosen }: { list: ExerciseTrend[]; chosen: Record<string, string> }) {
  return (
    <ul className="ex-list">
      {list.map((t) => {
        const last = t.sessions.at(-1)!;
        return (
          <li key={t.key}>
            <div className="ex-top">
              <b>{t.name}</b>
              <Change change={t.change} trend={t.trend} />
            </div>
            <div className="ex-mid">
              <span>
                {formatQty(last.best.weight!)} kg{last.best.reps ? ` × ${last.best.reps}` : ''}
                <small> · {short(last.date)}</small>
              </span>
              <Sparkline values={t.sessions.slice(-12).map((s) => s.strength)} color={TREND_COLOR[t.trend === 'none' ? 'flat' : t.trend]} height={24} label={`Fuerza en ${t.name}`} />
            </div>
            <label className="ex-muscle">
              <span>Músculo</span>
              <select value={chosen[exerciseKey(t.name)] ?? ''} onChange={(e) => void setExerciseMuscle(t.name, e.target.value || null)}>
                <option value="">{t.muscle ? `${muscleLabel(t.muscle)} (automático)` : 'Elegir'}</option>
                {MUSCLES.filter((m) => m.id !== 'cardio').map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
