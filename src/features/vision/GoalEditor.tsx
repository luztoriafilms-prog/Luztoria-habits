import { ArrowLeft, Trash2 } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { db } from '../../db/schema';
import type { GoalArea, GoalMeasure } from '../../db/types';
import { createGoal, deleteGoal, updateGoal } from '../../db/visionActions';
import { Segmented } from '../../components/ui/Segmented';
import { AREAS } from './constants';
import '../habits/habits.css';

type Kind = GoalMeasure['kind'];

const toNum = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.')) || 0;

export function GoalEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const habits = useLiveQuery(() => db.habits.where('archived').equals(0).sortBy('order'), []);

  const [loaded, setLoaded] = useState(!id);
  const [year, setYear] = useState(Number(params.get('anio')) || new Date().getFullYear());
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const [area, setArea] = useState<GoalArea>('mente');
  const [kind, setKind] = useState<Kind>('number');
  const [target, setTarget] = useState('');
  const [unit, setUnit] = useState('');
  const [current, setCurrent] = useState('0');
  const [habitId, setHabitId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    void db.goals.get(id).then((g) => {
      if (!g) return navigate('/vision', { replace: true });
      setYear(g.year);
      setTitle(g.title);
      setWhy(g.why);
      setArea(g.area);
      setKind(g.measure.kind);
      if (g.measure.kind === 'number') {
        setTarget(String(g.measure.target));
        setUnit(g.measure.unit);
        setCurrent(String(g.measure.current));
      }
      if (g.measure.kind === 'habit') {
        setTarget(String(g.measure.target));
        setHabitId(g.measure.habitId);
      }
      setLoaded(true);
    });
  }, [id, navigate]);

  useEffect(() => {
    if (kind === 'habit' && !habitId && habits?.length) setHabitId(habits[0].id);
  }, [kind, habitId, habits]);

  if (!loaded) return <div className="page" />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Escribí la meta.');
    let measure: GoalMeasure;
    if (kind === 'check') measure = { kind: 'check' };
    else if (kind === 'number') {
      if (toNum(target) <= 0) return setError('Poné una cantidad mayor que cero.');
      measure = { kind: 'number', target: toNum(target), unit: unit.trim() || 'veces', current: toNum(current) };
    } else {
      if (!habitId) return setError('Elegí un hábito.');
      if (toNum(target) <= 0) return setError('¿Cuántas veces en el año?');
      measure = { kind: 'habit', habitId, target: Math.round(toNum(target)) };
    }
    const draft = { title: title.trim(), why: why.trim(), area, measure, year };
    if (id) await updateGoal(id, draft);
    else await createGoal(draft);
    navigate('/vision');
  };

  return (
    <div className="page">
      <Link to="/vision" className="back-link">
        <ArrowLeft size={16} aria-hidden /> Visión
      </Link>
      <h1 className="page-title">{id ? 'Editar meta' : 'Nueva meta'}</h1>

      <form className="habit-form" onSubmit={save} noValidate>
        <label className="field">
          <span>Meta para {year}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Leer 24 libros" autoFocus={!id} />
        </label>

        <label className="field">
          <span>¿Por qué es importante?</span>
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Para pensar mejor y contar mejores historias" />
        </label>

        <fieldset className="field">
          <legend>Área</legend>
          <div className="chips">
            {AREAS.map((a) => (
              <button
                type="button"
                key={a.id}
                className={'chip' + (area === a.id ? ' is-on' : '')}
                aria-pressed={area === a.id}
                onClick={() => setArea(a.id)}
              >
                {a.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>¿Cómo se mide?</legend>
          <Segmented
            label="Medición"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'number', label: 'Cantidad' },
              { value: 'habit', label: 'Con un hábito' },
              { value: 'check', label: 'Sí / No' },
            ]}
          />
          <small style={{ marginTop: 8 }}>
            {kind === 'number' && 'Vas sumando el avance a mano: libros, kilos, colones ahorrados…'}
            {kind === 'habit' && 'El avance se calcula solo con las veces que cumplís ese hábito en el año.'}
            {kind === 'check' && 'Se marca cuando la lograste: correr una maratón, lanzar el sitio web…'}
          </small>
        </fieldset>

        {kind === 'number' && (
          <div className="target-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <label className="field">
              <span>Meta</span>
              <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="24" />
            </label>
            <label className="field">
              <span>Unidad</span>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="libros" />
            </label>
            <label className="field">
              <span>Llevo</span>
              <input inputMode="decimal" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </label>
          </div>
        )}

        {kind === 'habit' && (
          <div className="target-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
            <label className="field">
              <span>Hábito</span>
              <select className="select" value={habitId} onChange={(e) => setHabitId(e.target.value)}>
                {habits?.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Veces en el año</span>
              <input inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="200" />
            </label>
          </div>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn-gold">
            {id ? 'Guardar cambios' : 'Crear meta'}
          </button>
          {id && (
            <button
              type="button"
              className="btn btn-ghost btn-danger"
              onClick={async () => {
                if (!confirm('¿Borrar esta meta? No se puede deshacer.')) return;
                await deleteGoal(id);
                navigate('/vision');
              }}
            >
              <Trash2 size={16} aria-hidden /> Borrar
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
