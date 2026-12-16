import { motion } from 'framer-motion';
import { Archive, ArrowLeft, CalendarDays, PenLine, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '../../db/schema';
import { createHabit, deleteHabit, setArchived, updateHabit, type HabitDraft } from '../../db/actions';
import type { Categoria, CheckItem, Frequency, Habit, SleepPlan, StudyArea, Tracking, Weekday } from '../../db/types';
import { WEEKDAY_NAME, WEEKDAY_SHORT } from '../../domain/dates';
import { TimeField } from '../../components/ui/TimeField';
import { HABIT_ICONS, Icon } from '../../components/ui/Icon';
import { trackingOf } from '../../domain/tracking';
import { CATEGORIES, HABIT_COLORS, UNIT_SUGGESTIONS } from './constants';
import { ItemsEditor, StudyEditor } from './ListEditors';
import { BooksEditor } from '../reading/BookForm';
import './habits.css';

const PREFIX = 'Soy alguien que ';
const TRACKINGS: { id: Tracking; label: string }[] = [
  { id: 'simple', label: 'Normal' },
  { id: 'study', label: 'Estudio' },
  { id: 'reading', label: 'Lectura' },
  { id: 'workout', label: 'Entreno' },
  { id: 'checklist', label: 'Lista con hora' },
  { id: 'sleep', label: 'Sueño' },
];
// Fuera del componente para que solo se desplace al aparecer, no en cada cambio.
const showBox = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
const DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

interface Form {
  name: string;
  icon: string;
  color: string;
  identity: string;
  daily: boolean;
  days: Weekday[];
  hasTarget: boolean;
  targetValue: string;
  targetUnit: string;
  minimum: string;
  after: string;
  time: string;
  category: Categoria;
  tracking: Tracking;
  study: StudyArea[];
  items: CheckItem[];
  sleep: SleepPlan;
  weekly: boolean;
  times: number;
}

const EMPTY: Form = {
  name: '',
  icon: 'sparkles',
  color: HABIT_COLORS[0],
  identity: '',
  daily: true,
  days: [1, 2, 3, 4, 5],
  hasTarget: false,
  targetValue: '',
  targetUnit: 'minutos',
  minimum: '',
  after: '',
  time: '',
  category: 'mente',
  tracking: 'simple',
  study: [],
  items: [],
  sleep: { bed: '22:00', latest: '22:30', wake: '05:30', minHours: 7 },
  weekly: false,
  times: 5,
};

function toForm(h: Habit): Form {
  return {
    name: h.name,
    icon: h.icon,
    color: h.color,
    identity: h.identity.startsWith(PREFIX) ? h.identity.slice(PREFIX.length) : h.identity,
    daily: h.frequency.kind === 'daily',
    days: h.frequency.kind === 'days' ? h.frequency.days : EMPTY.days,
    hasTarget: !!h.target,
    targetValue: h.target ? String(h.target.value) : '',
    targetUnit: h.target?.unit ?? EMPTY.targetUnit,
    minimum: h.minimum,
    after: (h.after ?? '').replace(/^Después de\s*/i, ''),
    time: h.time ?? '',
    category: h.category,
    tracking: trackingOf(h),
    study: h.study ?? [],
    items: h.items ?? [],
    sleep: h.sleep ?? EMPTY.sleep,
    weekly: h.frequency.kind === 'weekly',
    times: h.frequency.kind === 'weekly' ? h.frequency.times : EMPTY.times,
  };
}

const namedItems = (f: Form) => f.items.map((i) => ({ ...i, name: i.name.trim() })).filter((i) => i.name);

function toDraft(f: Form): HabitDraft {
  const frequency: Frequency = f.weekly ? { kind: 'weekly', times: f.times } : f.daily ? { kind: 'daily' } : { kind: 'days', days: [...f.days].sort() };
  const value = Number(f.targetValue.replace(/\s/g, '').replace(',', '.'));
  const draft: HabitDraft = {
    name: f.name.trim(),
    icon: f.icon,
    color: f.color,
    identity: f.identity.trim() ? PREFIX + f.identity.trim() : '',
    frequency,
    minimum: f.minimum.trim(),
    category: f.category,
    tracking: f.tracking,
  };
  if (f.hasTarget && value > 0) draft.target = { value, unit: f.targetUnit.trim() || 'veces' };
  if (f.tracking === 'study') draft.study = f.study;
  if (f.tracking === 'checklist') draft.items = namedItems(f);
  if (f.tracking === 'sleep') draft.sleep = f.sleep;
  if (f.time) draft.time = f.time;
  if (f.after.trim()) draft.after = 'Después de ' + f.after.trim();
  return draft;
}

export function HabitEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form | null>(id ? null : EMPTY);
  const [archived, setIsArchived] = useState(false);
  const [error, setError] = useState('');
  /** Qué se perdería al eliminar; null = todavía no lo pidió */
  const [losing, setLosing] = useState<{ days: number; goals: number } | null>(null);

  useEffect(() => {
    if (!id) return;
    void db.habits.get(id).then((h) => {
      if (!h) return navigate('/habitos', { replace: true });
      setForm(toForm(h));
      setIsArchived(!!h.archived);
    });
  }, [id, navigate]);

  if (!form) return <div className="page" />;

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm({ ...form, [key]: value });
  const toggleDay = (d: Weekday) =>
    set('days', form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Ponele un nombre al hábito.');
    if (form.tracking === 'study' && !form.study.length) return setError('Agregá al menos un área de estudio.');
    if (form.tracking === 'checklist' && !namedItems(form).length) return setError('Agregá al menos una cosa en la lista.');
    if (!form.weekly && !form.daily && form.days.length === 0) return setError('Elegí al menos un día.');
    if (!form.minimum.trim()) return setError('Definí la versión mínima: lo que hacés en un mal día.');
    const draft = toDraft(form);
    if (id) await updateHabit(id, draft);
    else await createHabit(draft);
    navigate('/habitos');
  };

  const archive = async () => {
    if (!id) return;
    await setArchived(id, !archived);
    navigate('/habitos');
  };

  const askDelete = async () => {
    const days = await db.habitLogs.where('habitId').equals(id!).count();
    const goals = await db.goals.filter((g) => g.measure.kind === 'habit' && g.measure.habitId === id).count();
    setLosing({ days, goals });
  };
  const remove = async () => {
    navigate('/habitos', { replace: true });
    await deleteHabit(id!);
  };

  return (
    <div className="page">
      <Link to="/habitos" className="back-link">
        <ArrowLeft size={16} aria-hidden /> Hábitos
      </Link>
      {id && (
        <Link to={`/registro/${id}`} className="back-link" style={{ float: 'right' }}>
          <CalendarDays size={16} aria-hidden /> Ver historial
        </Link>
      )}
      {id && !archived && (
        <Link to="/habitos" state={{ log: id }} className="btn btn-gold editor-log">
          <PenLine size={16} aria-hidden /> Anotar lo de hoy
        </Link>
      )}
      <h1 className="page-title">{id ? 'Editar hábito' : 'Nuevo hábito'}</h1>

      <form className="habit-form" onSubmit={save} noValidate>
        {/* Vista previa */}
        <motion.div
          className="habit-preview card"
          style={{ '--habit': form.color } as React.CSSProperties}
          layout
        >
          <span className="habit-icon" aria-hidden>
            <Icon name={form.icon} size={22} />
          </span>
          <span>
            <strong>{form.name || 'Nombre del hábito'}</strong>
            <em>{form.identity ? PREFIX + form.identity : 'Soy alguien que…'}</em>
          </span>
        </motion.div>

        <label className="field">
          <span>Nombre</span>
          <input
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="Leer"
            autoFocus={!id}
            maxLength={60}
          />
        </label>

        <div className="field">
          <span>A qué hora lo hacés</span>
          {form.tracking === 'sleep' ? (
            <small>Las horas de acostarte y levantarte están más abajo, en Qué querés anotar.</small>
          ) : (
            <>
              <div>
                <TimeField value={form.time} label="A qué hora lo hacés" onChange={(t) => set('time', t ?? '')} />
              </div>
              <small>
                {form.tracking === 'checklist'
                  ? 'Cada cosa de la lista tiene su hora más abajo. Esta es para las que no tengan.'
                  : 'Sale en Tu día, con cuánto te falta o cuánto te pasaste.'}
              </small>
            </>
          )}
        </div>

        <label className="field">
          <span>Frase de identidad</span>
          <div className="prefixed">
            <span>{PREFIX.trim()}</span>
            <input
              value={form.identity}
              onChange={(e) => set('identity', e.target.value)}
              placeholder="lee todos los días"
            />
          </div>
        </label>

        <fieldset className="field">
          <legend>Categoría</legend>
          <div className="chips">
            {CATEGORIES.map((c) => (
              <button
                type="button"
                key={c.id}
                className={'chip' + (form.category === c.id ? ' is-on' : '')}
                aria-pressed={form.category === c.id}
                onClick={() => set('category', c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Frecuencia</legend>
          <div className="chips">
            <button
              type="button"
              className={'chip' + (!form.weekly && form.daily ? ' is-on' : '')}
              aria-pressed={!form.weekly && form.daily}
              onClick={() => setForm({ ...form, weekly: false, daily: true })}
            >
              Diaria
            </button>
            <button
              type="button"
              className={'chip' + (!form.weekly && !form.daily ? ' is-on' : '')}
              aria-pressed={!form.weekly && !form.daily}
              onClick={() => setForm({ ...form, weekly: false, daily: false })}
            >
              Días específicos
            </button>
            <button
              type="button"
              className={'chip' + (form.weekly ? ' is-on' : '')}
              aria-pressed={form.weekly}
              onClick={() => set('weekly', true)}
            >
              Veces por semana
            </button>
          </div>
          {form.weekly && (
            <div className="days" role="group" aria-label="Veces por semana">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  type="button"
                  key={n}
                  className={'day' + (form.times === n ? ' is-on' : '')}
                  aria-pressed={form.times === n}
                  onClick={() => set('times', n)}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          {!form.weekly && !form.daily && (
            <div className="days">
              {DAYS.map((d) => (
                <button
                  type="button"
                  key={d}
                  className={'day' + (form.days.includes(d) ? ' is-on' : '')}
                  aria-pressed={form.days.includes(d)}
                  aria-label={WEEKDAY_NAME[d]}
                  onClick={() => toggleDay(d)}
                >
                  {WEEKDAY_SHORT[d]}
                </button>
              ))}
            </div>
          )}
        </fieldset>

        <fieldset className="field">
          <legend>Meta numérica (opcional)</legend>
          <label className="switch-row">
            <input type="checkbox" checked={form.hasTarget} onChange={(e) => set('hasTarget', e.target.checked)} />
            <span>Tiene una meta</span>
          </label>
          {form.hasTarget && (
            <div className="target-row">
              <input
                inputMode="numeric"
                value={form.targetValue}
                onChange={(e) => set('targetValue', e.target.value.replace(/[^\d,.\s]/g, ''))}
                placeholder="20"
                aria-label="Cantidad"
              />
              <input
                value={form.targetUnit}
                onChange={(e) => set('targetUnit', e.target.value)}
                list="unidades"
                aria-label="Unidad"
              />
              <datalist id="unidades">
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
          )}
        </fieldset>

        <fieldset className="field">
          <legend>Qué querés anotar</legend>
          <div className="chips">
            {TRACKINGS.map((t) => (
              <button
                type="button"
                key={t.id}
                className={'chip' + (form.tracking === t.id ? ' is-on' : '')}
                aria-pressed={form.tracking === t.id}
                onClick={() => set('tracking', t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {form.tracking === 'study' && <StudyEditor areas={form.study} onChange={(v) => set('study', v)} />}
          {form.tracking === 'checklist' && <ItemsEditor items={form.items} onChange={(v) => set('items', v)} />}
          {form.tracking === 'reading' && <BooksEditor />}
          {form.tracking === 'sleep' && (
            <div className="sleep-edit">
              {(
                [
                  ['bed', 'Acostarme'],
                  ['latest', 'A más tardar'],
                  ['wake', 'Levantarme'],
                ] as const
              ).map(([k, label]) => (
                <label className="field" key={k}>
                  <small>{label}</small>
                  <input
                    type="time"
                    value={form.sleep[k]}
                    onChange={(e) => e.target.value && set('sleep', { ...form.sleep, [k]: e.target.value })}
                  />
                </label>
              ))}
              <label className="field">
                <small>Horas mínimas</small>
                <input
                  type="number"
                  min={4}
                  max={10}
                  step={0.5}
                  value={form.sleep.minHours}
                  onChange={(e) => set('sleep', { ...form.sleep, minHours: Number(e.target.value) || 7 })}
                />
              </label>
            </div>
          )}
        </fieldset>

        <label className="field">
          <span>Versión mínima</span>
          <input
            value={form.minimum}
            onChange={(e) => set('minimum', e.target.value)}
            placeholder="Leer 1 página"
          />
          <small>Lo que hacés en un mal día para no romper la cadena.</small>
        </label>

        <label className="field">
          <span>Encadenamiento</span>
          <div className="prefixed">
            <span>Después de</span>
            <input
              value={form.after}
              onChange={(e) => set('after', e.target.value)}
              placeholder="servirme el café"
            />
          </div>
        </label>

        <fieldset className="field">
          <legend>Ícono</legend>
          <div className="icon-grid">
            {HABIT_ICONS.map((name) => (
              <button
                type="button"
                key={name}
                className={'icon-pick' + (form.icon === name ? ' is-on' : '')}
                aria-pressed={form.icon === name}
                aria-label={name}
                onClick={() => set('icon', name)}
              >
                <Icon name={name} size={20} />
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Color</legend>
          <div className="colors">
            {HABIT_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                className={'swatch' + (form.color === c ? ' is-on' : '')}
                style={{ background: c }}
                aria-pressed={form.color === c}
                aria-label={`Color ${c}`}
                onClick={() => set('color', c)}
              />
            ))}
          </div>
        </fieldset>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn-gold">
            {id ? 'Guardar cambios' : 'Crear hábito'}
          </button>
          {id && (
            <button type="button" className="btn btn-ghost" onClick={() => void archive()}>
              <Archive size={16} aria-hidden /> {archived ? 'Restaurar' : 'Archivar'}
            </button>
          )}
          {id && !losing && (
            <button type="button" className="btn btn-ghost btn-danger" onClick={() => void askDelete()}>
              <Trash2 size={16} aria-hidden /> Eliminar
            </button>
          )}
        </div>
        {losing && (
          <div className="card delete-box" role="alert" ref={showBox}>
            <strong>¿Eliminar este hábito?</strong>
            <p>
              {losing.days
                ? `Se borra también lo que anotaste en ${losing.days === 1 ? '1 día' : `${losing.days} días`}, y deja de contar en tu progreso.`
                : 'Todavía no anotaste nada en él.'}
              {losing.goals > 0 && ' Tenés una meta en Visión que se mide con este hábito: su avance queda en cero.'}
              {form.tracking === 'reading' && ' Tus libros se conservan, pero pierden su historial de lecturas.'} No se puede deshacer.
              {losing.days > 0 && !archived && ' Si solo querés dejar de verlo, archivalo: así conservás el historial.'}
            </p>
            <div className="form-actions">
              <button type="button" className="btn btn-danger-solid" onClick={() => void remove()}>
                Sí, eliminar
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setLosing(null)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
        {id && !archived && !losing && (
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>
            Archivar lo saca de Hoy y conserva su historial. Eliminar lo borra todo.
          </p>
        )}
      </form>
    </div>
  );
}
