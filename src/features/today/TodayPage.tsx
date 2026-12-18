import { motion } from 'framer-motion';
import { ArrowUpRight, NotebookPen, Timer } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../db/schema';
import { removeLog, setChecked, toggleLog } from '../../db/actions';
import type { Habit, LogLevel } from '../../db/types';
import { addDays, DAY_CLOSES, formatLongDate, greeting, livedDay, today, weekStart } from '../../domain/dates';
import { itemsOn, missingOn } from '../../domain/gaps';
import { dayProgress, habitsForDay } from '../../domain/schedule';
import { ProgressRing } from '../../components/charts/ProgressRing';
import { CountUp } from '../../components/motion/CountUp';
import { useProfileName } from '../../hooks/useSettings';
import { useNow } from '../../hooks/useToday';
import { Logo } from '../../components/brand/Logo';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { doneInWeek, indexLogs, weeklyDue } from '../../domain/stats';
import { checkedOf, hasDetail, isTracked, isWorkout, nextRoutine, trackingOf } from '../../domain/tracking';
import { nextReading } from '../../domain/reading';
import { Segmented } from '../../components/ui/Segmented';
import { LogSheet } from '../log/LogSheet';
import { HabitRow } from './HabitRow';
import { VisionStrip } from './VisionStrip';
import { DayCard } from '../day/DayCard';
import { BedtimeNudge } from './BedtimeNudge';
import { Nudges } from './Nudges';
import './today.css';

const weekText = (done: number, times: number) =>
  done >= times ? `Meta de la semana cumplida (${done} de ${times})` : `${done} de ${times} esta semana`;

export function TodayPage() {
  const now = useNow();
  const current = livedDay(now);
  const [yesterday, setYesterday] = useState(false);
  const date = yesterday ? addDays(current, -1) : current;
  // Ya pasó la medianoche, pero el día sigue abierto hasta las 3.
  const late = current !== today(now);
  const name = useProfileName();
  const habits = useLiveQuery(() => db.habits.where('archived').equals(0).toArray(), []);
  const weekLogs = useLiveQuery(() => {
    const monday = weekStart(date);
    return db.habitLogs.where('date').between(monday, addDays(monday, 6), true, true).toArray();
  }, [date]);
  const logs = weekLogs?.filter((l) => l.date === date);

  const [openId, setOpenId] = useState<string | null>(null);
  const [wake, setWake] = useState<string>();
  const workoutIds = (habits ?? []).filter((h) => isWorkout(h) || trackingOf(h) === 'reading').map((h) => h.id);
  const workoutLogs = useLiveQuery(
    () => db.habitLogs.where('habitId').anyOf(workoutIds).toArray(),
    [workoutIds.join()],
  );

  const books = useLiveQuery(() => db.books.toArray(), []);

  if (!habits || !logs || !weekLogs) return <div className="page" />;

  const idx = indexLogs(weekLogs);
  // Lo que ya anotaste hoy sale siempre, aunque hoy no tocara.
  const logged = new Set(logs.map((l) => l.habitId));
  const scheduled = new Set(habitsForDay(habits, date));
  const visible = habits.filter((h) => scheduled.has(h) || (!h.archived && logged.has(h.id))).sort((a, b) => a.order - b.order);
  const daily = visible.filter((h) => h.frequency.kind !== 'weekly');
  const weekly = visible.filter((h) => h.frequency.kind === 'weekly');
  // Los semanales cuentan hoy solo si ya los hiciste o si ya no queda margen esta semana.
  // Una lista de la que no hay nada se ve, pero no cuenta.
  const todays = [...daily, ...weekly.filter((h) => idx.has(`${h.id}|${date}`) || weeklyDue(h, idx, date))].filter((h) => missingOn(h, date) !== 'all');
  // Pasada la medianoche son las «24:30» del mismo día; en ayer, todo quedó atrasado.
  const clockNow = yesterday ? '99:99' : `${String(now.getHours() + (late ? 24 : 0)).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const byHabit = new Map(logs.map((l) => [l.habitId, l]));
  const progress = dayProgress(todays, logs);
  const doneCount = todays.filter((h) => byHabit.has(h.id) && byHabit.get(h.id)!.level !== 'fail').length;

  const openHabit = habits.find((h) => h.id === openId);

  const mark = async (h: Habit, level: LogLevel) => {
    const log = byHabit.get(h.id);
    const kind = trackingOf(h);
    if (kind === 'study' || kind === 'sleep' || kind === 'reading') {
      setOpenId(h.id);
      return null;
    }
    if (kind === 'checklist') {
      const all = itemsOn(h, date).map((i) => i.id);
      if (!all.length) {
        setOpenId(h.id);
        return null;
      }
      const undo = checkedOf(h, log).length === all.length;
      await (undo ? removeLog(h.id, date) : setChecked(h, date, all));
      vibrate(undo ? HAPTIC.undo : HAPTIC.complete);
      return undo ? null : 'full';
    }
    // Si hay algo anotado, un toque abre el detalle en vez de borrarlo.
    if (log && hasDetail(h, log)) {
      setOpenId(h.id);
      return null;
    }
    const value = level === 'full' && !isWorkout(h) ? h.target?.value : undefined;
    const result = await toggleLog(h.id, date, level, value);
    // Entrenos y versiones mínimas: preguntar de una qué se hizo.
    if (result && isTracked(h) && (isWorkout(h) || level === 'minimum')) setOpenId(h.id);
    vibrate(result === null ? HAPTIC.undo : level === 'full' ? HAPTIC.complete : HAPTIC.minimum);
    return result;
  };

  const row = (h: Habit) => (
    <HabitRow
      key={h.id}
      habit={h}
      log={byHabit.get(h.id)}
      date={date}
      clockNow={clockNow}
      week={h.frequency.kind === 'weekly' ? weekText(doneInWeek(h, idx, date), h.frequency.times) : undefined}
      suggestion={isWorkout(h) ? nextRoutine((workoutLogs ?? []).filter((l) => l.habitId === h.id), date) : trackingOf(h) === 'reading' && workoutLogs && books ? nextReading(books, workoutLogs.filter((l) => l.habitId === h.id)) : undefined}
      onDetail={() => setOpenId(h.id)}
      askTime={yesterday}
      onCheck={(ids) => {
        void setChecked(h, date, ids);
        vibrate(HAPTIC.minimum);
      }}
      onTap={() => mark(h, 'full')}
      onLongPress={() => mark(h, 'minimum')}
    />
  );

  return (
    <div className="page today">
      <header className="today-head">
        <Logo height={22} className="mobile-only today-logo" />
        <motion.p
          className="eyebrow"
          initial={{ opacity: 0, letterSpacing: '0.4em' }}
          animate={{ opacity: 1, letterSpacing: '0.18em' }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        >
          {formatLongDate(date)}
        </motion.p>
        <h1 className="page-title">
          {greeting(now)}, <em className="today-name">{name}</em>
        </h1>
      </header>

      <div className="day-pick">
        <Segmented
          label="Día"
          options={[
            { value: 'ayer', label: 'Ayer' },
            { value: 'hoy', label: 'Hoy' },
          ]}
          value={yesterday ? 'ayer' : 'hoy'}
          onChange={(v) => setYesterday(v === 'ayer')}
        />
        {(yesterday || late) && (
          <p>
            {yesterday
              ? `Estás marcando lo del ${formatLongDate(date)}. Si algo lo hiciste de madrugada, abrilo y poné la hora.`
              : `Ya pasó la medianoche, pero hasta las ${DAY_CLOSES}:00 a. m. seguís sumando al ${formatLongDate(date)}. Lo que marqués ahora queda como de madrugada.`}
          </p>
        )}
      </div>

      <VisionStrip date={current} />
      <Nudges date={current} />
      <BedtimeNudge
        now={now}
        habits={habits}
        onWake={(h, time) => {
          setYesterday(false);
          setWake(time);
          setOpenId(h.id);
        }}
      />

      {!yesterday && <DayCard onOpen={setOpenId} />}

      <section className="today-ring" aria-label={`Avance de ${yesterday ? 'ayer' : 'hoy'}`}>
        <ProgressRing
          value={progress}
          size={232}
          stroke={9}
          label={`${doneCount} de ${todays.length} hábitos completos`}
        >
          <div>
            <div className="ring-number">
              <CountUp value={progress * 100} />
              <span className="ring-pct">%</span>
            </div>
            <div className="ring-caption">
              {doneCount} de {todays.length} {todays.length === 1 ? 'hábito' : 'hábitos'}
            </div>
          </div>
        </ProgressRing>
        {todays.length > 0 && progress === 1 && (
          <motion.p
            className="today-cheer"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            Día completo. Así se construye.
          </motion.p>
        )}
      </section>

      <section aria-labelledby="hoy-habitos">
        <div className="today-list-head">
          <h2 id="hoy-habitos" className="section-title">
            Hábitos de {yesterday ? 'ayer' : 'hoy'}
          </h2>
          <span className="today-hint">Tocá para completar · mantené presionado para la versión mínima</span>
        </div>

        {daily.length === 0 ? (
          <div className="card today-empty">
            <p>Hoy no te toca ningún hábito.</p>
            <Link to="/habitos/nuevo" className="btn btn-gold">
              Crear un hábito
            </Link>
          </div>
        ) : (
          <ul className="habit-list">{daily.map(row)}</ul>
        )}
      </section>

      {weekly.length > 0 && (
        <section aria-labelledby="semana-habitos">
          <div className="today-list-head">
            <h2 id="semana-habitos" className="section-title">
              Esta semana
            </h2>
            <span className="today-hint">Vos elegís qué días</span>
          </div>
          <ul className="habit-list">{weekly.map(row)}</ul>
        </section>
      )}

      {openHabit && (
        <LogSheet
          key={openHabit.id + date}
          habit={openHabit}
          date={date}
          wake={wake}
          onClose={() => {
            setOpenId(null);
            setWake(undefined);
          }}
        />
      )}

      <section className="quick" aria-label="Accesos rápidos">
        <Link to="/journal" className="quick-card card">
          <NotebookPen size={22} strokeWidth={1.5} aria-hidden />
          <span>
            <strong>Journal</strong>
            <small>Ánimo, gratitud e intención</small>
          </span>
          <ArrowUpRight size={16} className="quick-arrow" aria-hidden />
        </Link>
        <Link to="/focus" className="quick-card card">
          <Timer size={22} strokeWidth={1.5} aria-hidden />
          <span>
            <strong>Focus</strong>
            <small>Pomodoro de 25 minutos</small>
          </span>
          <ArrowUpRight size={16} className="quick-arrow" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
