import { TimeField } from '../../components/ui/TimeField';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { CheckItem, StudyArea } from '../../db/types';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Campo de texto con «Agregar»; Enter también agrega, sin enviar el formulario. */
function AddRow({ label, placeholder, onAdd }: { label: string; placeholder: string; onAdd: (name: string) => void }) {
  const [value, setValue] = useState('');
  const add = () => {
    if (!value.trim()) return;
    onAdd(value.trim());
    setValue('');
  };
  return (
    <div className="add-row">
      <input
        value={value}
        maxLength={50}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          add();
        }}
      />
      <button type="button" className="btn" aria-label={label} disabled={!value.trim()} onClick={add}>
        <Plus size={16} aria-hidden /> Agregar
      </button>
    </div>
  );
}

/** Áreas de estudio con sus temas como botones. */
export function StudyEditor({ areas, onChange }: { areas: StudyArea[]; onChange: (a: StudyArea[]) => void }) {
  const setTopics = (name: string, topics: string[]) =>
    onChange(areas.map((a) => (a.name === name ? { ...a, topics } : a)));
  return (
    <div className="list-editor">
      <small>Esta es tu lista. Para marcar lo que estudiaste, tocá «Anotar lo de hoy», arriba.</small>
      {areas.map((a) => (
        <div key={a.name} className="card study-area" role="group" aria-label={a.name}>
          <div className="study-area-head">
            <strong>{a.name}</strong>
            <button type="button" aria-label={`Quitar el área ${a.name}`} onClick={() => onChange(areas.filter((x) => x.name !== a.name))}>
              <X size={16} />
            </button>
          </div>
          {a.topics.length > 0 && (
            <div className="chips">
              {a.topics.map((t) => (
                <span key={t} className="chip chip-edit">
                  {t}
                  <button type="button" aria-label={`Quitar ${t}`} onClick={() => setTopics(a.name, a.topics.filter((x) => x !== t))}>
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <AddRow
            label={`Agregar tema a ${a.name}`}
            placeholder="Curso o tema nuevo"
            onAdd={(t) => a.topics.some((x) => same(x, t)) || setTopics(a.name, [...a.topics, t])}
          />
        </div>
      ))}
      <AddRow
        label="Agregar área"
        placeholder="Área nueva, por ejemplo Inglés"
        onAdd={(name) => areas.some((a) => same(a.name, name)) || onChange([...areas, { name, topics: [] }])}
      />
      <small>Si quitás un tema, lo que ya anotaste se conserva en tu historial.</small>
    </div>
  );
}

/** Lista del día (pastillas…): una fila por cosa, con su hora. */
export function ItemsEditor({ items, onChange }: { items: CheckItem[]; onChange: (i: CheckItem[]) => void }) {
  const patch = (id: string, p: Partial<CheckItem>) => onChange(items.map((i) => (i.id === id ? { ...i, ...p } : i)));
  return (
    <div className="list-editor">
      {items.map((i) => (
        <div key={i.id} className="item-row">
          <TimeField value={i.time} label={`Hora de ${i.name}`} onChange={(t) => patch(i.id, { time: t })} onClear={() => patch(i.id, { time: undefined })} />
          <input value={i.name} maxLength={50} aria-label="Nombre" onChange={(e) => patch(i.id, { name: e.target.value })} />
          <button type="button" aria-label={`Quitar ${i.name}`} onClick={() => onChange(items.filter((x) => x.id !== i.id))}>
            <X size={16} />
          </button>
          {i.hint && <small>{i.hint}</small>}
        </div>
      ))}
      <AddRow
        label="Agregar a la lista"
        placeholder="Vitamina D"
        onAdd={(name) => onChange([...items, { id: crypto.randomUUID(), name }])}
      />
    </div>
  );
}
