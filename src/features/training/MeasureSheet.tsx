import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { setSetting } from '../../db/actions';
import { deleteMeasure, saveMeasure } from '../../db/trainingActions';
import type { BodyMeasure, ISODate } from '../../db/types';
import { bmiOf } from '../../domain/body';
import { formatQty } from '../../domain/tracking';
import { Sheet } from '../../components/ui/Sheet';

type Field = 'weight' | 'fat' | 'muscle' | 'visceral' | 'waist' | 'bmi';
const FIELDS: { k: Field; label: string; unit: string; hint: string }[] = [
  { k: 'weight', label: 'Peso', unit: 'kg', hint: '78,4' },
  { k: 'fat', label: 'Grasa corporal', unit: '%', hint: '18,5' },
  { k: 'muscle', label: 'Masa muscular', unit: 'kg', hint: '35,2' },
  { k: 'visceral', label: 'Grasa visceral', unit: 'nivel', hint: '7' },
  { k: 'waist', label: 'Cintura', unit: 'cm', hint: '84' },
];

const parse = (s: string): number | undefined => {
  const n = Number(s.replace(/\s/g, '').replace(',', '.'));
  return s.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : undefined;
};
const text = (n?: number) => (n === undefined ? '' : formatQty(n));

interface Props {
  measure?: BodyMeasure;
  today: ISODate;
  heightCm?: number;
  onClose: () => void;
}

/** Anotar lo que dio la báscula. Todo es opcional: poné lo que tengás. */
export function MeasureSheet({ measure, today, heightCm, onClose }: Props) {
  const [date, setDate] = useState(measure?.date ?? today);
  const [vals, setVals] = useState<Record<Field, string>>(() => ({
    weight: text(measure?.weight),
    fat: text(measure?.fat),
    muscle: text(measure?.muscle),
    visceral: text(measure?.visceral),
    waist: text(measure?.waist),
    bmi: text(measure?.bmi),
  }));
  const [height, setHeight] = useState(heightCm ? String(heightCm) : '');
  const [note, setNote] = useState(measure?.note ?? '');
  const [error, setError] = useState('');
  const auto = bmiOf(parse(vals.weight), parse(height));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const nums = Object.fromEntries(FIELDS.map(({ k }) => [k, parse(vals[k])]).filter(([, v]) => v !== undefined));
    const bmi = parse(vals.bmi);
    if (!Object.keys(nums).length && !bmi) return setError('Anotá al menos una medida.');
    const h = parse(height);
    if (h && h !== heightCm) await setSetting('heightCm', h);
    await saveMeasure({ id: measure?.id ?? crypto.randomUUID(), date, ...nums, ...(bmi ? { bmi } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
    onClose();
  };

  return (
    <Sheet title={measure ? 'Medición' : 'Nueva medición'} eyebrow="Medición corporal" onClose={onClose}>
      <form className="log-form measure-form" onSubmit={save} noValidate>
        <label className="field">
          <span>Fecha</span>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <div className="measure-grid">
          {FIELDS.map(({ k, label, unit, hint }) => (
            <label className="field" key={k}>
              <span>{label}</span>
              <div className="measure-input">
                <input
                  inputMode="decimal"
                  value={vals[k]}
                  placeholder={hint}
                  onChange={(e) => {
                    setVals((v) => ({ ...v, [k]: e.target.value }));
                    setError('');
                  }}
                />
                <small>{unit}</small>
              </div>
            </label>
          ))}
          <label className="field">
            <span>IMC</span>
            <div className="measure-input">
              <input inputMode="decimal" value={vals.bmi} placeholder={auto ? formatQty(auto) : 'auto'} onChange={(e) => setVals((v) => ({ ...v, bmi: e.target.value }))} />
            </div>
          </label>
        </div>
        <label className="field">
          <span>Tu estatura</span>
          <div className="measure-input">
            <input inputMode="decimal" value={height} placeholder="175" onChange={(e) => setHeight(e.target.value)} />
            <small>cm</small>
          </div>
          <small>Con la estatura, el IMC se calcula solo si la báscula no lo da.</small>
        </label>
        <label className="field">
          <span>Nota (opcional)</span>
          <input value={note} maxLength={200} placeholder="En ayunas, después de entrenar…" onChange={(e) => setNote(e.target.value)} />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button className="btn btn-gold">Guardar</button>
          {measure && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                if (!confirm('¿Borrar esta medición?')) return;
                await deleteMeasure(measure.id);
                onClose();
              }}
            >
              <Trash2 size={16} aria-hidden /> Borrar
            </button>
          )}
        </div>
      </form>
    </Sheet>
  );
}
