import { Plus } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../db/schema';
import type { Habit, HabitLog, Project } from '../../db/types';
import type { FocusTarget, TimerState } from '../../domain/focus';
import { trackingOf } from '../../domain/tracking';
import { Icon } from '../../components/ui/Icon';
import { HABIT_COLORS } from '../habits/constants';

interface Props {
  habits: Habit[];
  projects: Project[];
  logs: HabitLog[];
  state: TimerState | null;
  onPick: (t: FocusTarget) => void;
}

/** A qué se le suma el tiempo: un hábito, un proyecto propio o nada. */
export function TargetPicker({ habits, projects, logs, state, onPick }: Props) {
  const [adding, setAdding] = useState<string | null>(null);
  const habit = habits.find((h) => h.id === state?.habitId);
  const project = projects.find((p) => p.id === state?.projectId);
  const areas = habit && trackingOf(habit) === 'study' ? (habit.study ?? []) : [];
  const area = areas.find((a) => a.name === state?.area) ?? areas[0];

  const pickHabit = (h: Habit) => {
    if (trackingOf(h) !== 'study') return onPick({ habitId: h.id });
    // Arranca en lo último que estudiaste.
    const last = logs
      .filter((l) => l.habitId === h.id && l.study?.length)
      .sort((a, b) => b.date.localeCompare(a.date))[0]
      ?.study?.at(-1);
    const first = h.study?.[0];
    onPick({ habitId: h.id, area: last?.area ?? first?.name, topic: last?.topic ?? first?.topics[0] });
  };

  const add = async () => {
    const name = adding?.trim();
    setAdding(null);
    if (!name) return;
    const same = projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (same) return onPick({ projectId: same.id });
    const id = crypto.randomUUID();
    await db.projects.add({ id, name, color: HABIT_COLORS[projects.length % HABIT_COLORS.length], archived: 0, updatedAt: Date.now() });
    onPick({ projectId: id });
  };

  const chip = (key: string, on: boolean, onClick: () => void, children: React.ReactNode) => (
    <button key={key} className={'chip' + (on ? ' is-on' : '')} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );

  return (
    <section className="focus-projects" aria-label="En qué vas a trabajar">
      <h2 className="section-title">¿En qué vas a trabajar?</h2>
      <span className="eyebrow">Tus hábitos</span>
      <div className="chips">
        {habits.map((h) =>
          chip(
            h.id,
            h === habit,
            () => pickHabit(h),
            <>
              <span style={{ color: h.color, display: 'grid' }}>
                <Icon name={h.icon} size={15} />
              </span>
              {h.name}
            </>,
          ),
        )}
      </div>
      {habit && area && (
        <div className="focus-topics">
          <div className="chips">
            {areas.map((a) => chip(a.name, a === area, () => onPick({ habitId: habit.id, area: a.name, topic: a.topics[0] }), a.name))}
          </div>
          <div className="chips">
            {area.topics.map((t) => chip(t, t === state?.topic, () => onPick({ habitId: habit.id, area: area.name, topic: t }), t))}
          </div>
        </div>
      )}

      <span className="eyebrow">Otros proyectos</span>
      <div className="chips">
        {projects.map((p) =>
          chip(
            p.id,
            p === project,
            () => onPick({ projectId: p.id }),
            <>
              <i className="proj-dot" style={{ background: p.color }} /> {p.name}
            </>,
          ),
        )}
        {chip('none', !habit && !project, () => onPick({}), 'Sin proyecto')}
        {adding === null ? (
          <button className="chip chip-add" onClick={() => setAdding('')}>
            <Plus size={14} aria-hidden /> Nuevo proyecto
          </button>
        ) : (
          <form
            className="proj-add"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <input autoFocus value={adding} maxLength={50} aria-label="Nombre del proyecto" onChange={(e) => setAdding(e.target.value)} placeholder="Documental, cliente…" />
            <button type="submit" className="btn btn-sm">
              Agregar
            </button>
          </form>
        )}
      </div>

      <div className="focus-note">
        {habit
          ? trackingOf(habit) === 'reading'
            ? 'Al terminar, solo te pregunto hasta qué página llegaste.'
            : `Al terminar, el tiempo se suma solo a ${habit.name}${state?.topic ? `: ${state.topic}` : ''}.`
          : project
            ? `Al terminar, el tiempo queda en ${project.name}.`
            : 'Al terminar, el tiempo queda guardado sin proyecto.'}
        {project && (
          <button
            className="focus-remove"
            onClick={async () => {
              await db.projects.update(project.id, { archived: 1, updatedAt: Date.now() });
              onPick({});
            }}
          >
            Quitar este proyecto
          </button>
        )}
      </div>
    </section>
  );
}
