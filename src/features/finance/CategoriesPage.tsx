import { Archive, ArchiveRestore, ArrowLeft, Check, Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../db/schema';
import { saveCategory, setCategoryArchived } from '../../db/financeActions';
import type { FinanceCategory, TxType } from '../../db/types';
import { Segmented } from '../../components/ui/Segmented';
import { HABIT_ICONS, Icon, ICONS } from '../../components/ui/Icon';
import { HABIT_COLORS } from '../habits/constants';
import '../habits/habits.css';
import './finance.css';

const CAT_ICONS = [...Object.keys(ICONS).filter((k) => !HABIT_ICONS.includes(k)), ...HABIT_ICONS];

export function CategoriesPage() {
  const [type, setType] = useState<TxType>('gasto');
  const cats = useLiveQuery(() => db.financeCategories.orderBy('order').toArray(), []);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const list = (cats ?? []).filter((c) => c.type === type);

  return (
    <div className="page">
      <Link to="/finanzas" className="back-link">
        <ArrowLeft size={16} aria-hidden /> Finanzas
      </Link>
      <h1 className="page-title">Categorías</h1>
      <div style={{ margin: '20px 0' }}>
        <Segmented
          label="Tipo"
          value={type}
          onChange={(t) => {
            setType(t);
            setEditing(null);
          }}
          options={[
            { value: 'gasto', label: 'Gastos' },
            { value: 'ingreso', label: 'Ingresos' },
            { value: 'inversion', label: 'Inversión' },
          ]}
        />
      </div>

      <ul className="card cat-edit-list">
        {list.map((c) =>
          editing === c.id ? (
            <li key={c.id}>
              <CatForm cat={c} type={type} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={c.id} className={c.archived ? 'is-archived' : ''}>
              <button className="cat-row" onClick={() => setEditing(c.id)}>
                <span className="tx-icon" style={{ color: c.color, background: `color-mix(in srgb, ${c.color} 14%, transparent)` }}>
                  <Icon name={c.icon} size={17} />
                </span>
                <span>{c.name}</span>
              </button>
              <button
                className="icon-btn"
                aria-label={c.archived ? `Restaurar ${c.name}` : `Archivar ${c.name}`}
                title={c.archived ? 'Restaurar' : 'Archivar'}
                onClick={() => void setCategoryArchived(c.id, !c.archived)}
              >
                {c.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
              </button>
            </li>
          ),
        )}
        {editing === 'new' && (
          <li>
            <CatForm type={type} onDone={() => setEditing(null)} />
          </li>
        )}
      </ul>
      {editing !== 'new' && (
        <button className="btn" style={{ marginTop: 12 }} onClick={() => setEditing('new')}>
          <Plus size={16} /> Nueva categoría
        </button>
      )}
      <p className="muted" style={{ fontSize: 13, marginTop: 16 }}>
        Archivar una categoría la quita de las opciones, pero los movimientos viejos la conservan.
      </p>
    </div>
  );
}

function CatForm({ cat, type, onDone }: { cat?: FinanceCategory; type: TxType; onDone: () => void }) {
  const [name, setName] = useState(cat?.name ?? '');
  const [icon, setIcon] = useState(cat?.icon ?? 'plus');
  const [color, setColor] = useState(cat?.color ?? HABIT_COLORS[0]);
  return (
    <form
      className="cat-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        await saveCategory({ id: cat?.id, type, name: name.trim(), icon, color });
        onDone();
      }}
    >
      <input className="j-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" autoFocus />
      <div className="icon-grid small">
        {CAT_ICONS.map((n) => (
          <button type="button" key={n} className={'icon-pick' + (icon === n ? ' is-on' : '')} onClick={() => setIcon(n)} aria-label={n} aria-pressed={icon === n}>
            <Icon name={n} size={17} />
          </button>
        ))}
      </div>
      <div className="colors">
        {HABIT_COLORS.map((c) => (
          <button type="button" key={c} className={'swatch' + (color === c ? ' is-on' : '')} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={color === c} />
        ))}
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-gold btn-sm">
          <Check size={14} /> Guardar
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
