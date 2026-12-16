import { ArrowLeft, Trash2 } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { db } from '../../db/schema';
import { createTx, deleteTx, updateTx } from '../../db/financeActions';
import type { Currency, TxType } from '../../db/types';
import { formatMoney, formatNumber, parseMoney } from '../../domain/format';
import { Segmented } from '../../components/ui/Segmented';
import { Icon } from '../../components/ui/Icon';
import { useCalendarDate } from '../../hooks/useToday';
import '../habits/habits.css';
import './finance.css';

export function TxEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const today = useCalendarDate();
  const cats = useLiveQuery(() => db.financeCategories.orderBy('order').toArray(), []);

  const [loaded, setLoaded] = useState(!id);
  const [type, setType] = useState<TxType>('gasto');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('CRC');
  const [categoryId, setCategoryId] = useState('');
  const mes = params.get('mes');
  const [date, setDate] = useState(mes && mes !== today.slice(0, 7) ? `${mes}-01` : today);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    void db.transactions.get(id).then((t) => {
      if (!t) return navigate('/finanzas', { replace: true });
      setType(t.type);
      setAmount(formatNumber(t.amount / 100, t.amount % 100 ? 2 : 0));
      setCurrency(t.currency);
      setCategoryId(t.categoryId);
      setDate(t.date);
      setNote(t.note ?? '');
      setLoaded(true);
    });
  }, [id, navigate]);

  const options = (cats ?? []).filter((c) => c.type === type && (!c.archived || c.id === categoryId));

  // Al cambiar de tipo, elegir la primera categoría de ese tipo.
  useEffect(() => {
    if (!cats || !loaded) return;
    if (!options.some((c) => c.id === categoryId)) setCategoryId(options[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, cats, loaded]);

  if (!loaded) return <div className="page" />;

  const parsed = parseMoney(amount);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed || parsed <= 0) return setError('Escribí un monto mayor que cero.');
    if (!categoryId) return setError('Elegí una categoría.');
    if (date > today) return setError('La fecha no puede ser futura.');
    const draft = { type, amount: parsed, currency, categoryId, date, note: note.trim() || undefined };
    if (id) await updateTx(id, draft);
    else await createTx(draft);
    navigate('/finanzas');
  };

  return (
    <div className="page">
      <Link to="/finanzas" className="back-link">
        <ArrowLeft size={16} aria-hidden /> Finanzas
      </Link>
      <h1 className="page-title">{id ? 'Editar movimiento' : 'Nuevo movimiento'}</h1>

      <form className="habit-form" onSubmit={save} noValidate>
        <Segmented
          label="Tipo"
          value={type}
          onChange={setType}
          options={[
            { value: 'gasto', label: 'Gasto' },
            { value: 'ingreso', label: 'Ingreso' },
            { value: 'inversion', label: 'Inversión' },
          ]}
        />

        <div className="amount-field">
          <div className="cur-toggle" role="radiogroup" aria-label="Moneda">
            {(['CRC', 'USD'] as const).map((c) => (
              <button
                type="button"
                key={c}
                role="radio"
                aria-checked={currency === c}
                className={currency === c ? 'is-on' : ''}
                onClick={() => setCurrency(c)}
              >
                {c === 'CRC' ? '₡' : '$'}
              </button>
            ))}
          </div>
          <input
            className="amount-input"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\s]/g, ''))}
            placeholder="0"
            autoFocus={!id}
            aria-label="Monto"
          />
        </div>
        <p className="amount-preview" aria-live="polite">
          {parsed ? formatMoney(parsed, currency) : 'Ej.: 15 000 o 15.000,50'}
        </p>

        <fieldset className="field">
          <legend>Categoría</legend>
          <div className="cat-grid">
            {options.map((c) => (
              <button
                type="button"
                key={c.id}
                className={'cat-pick' + (categoryId === c.id ? ' is-on' : '')}
                style={{ '--c': c.color } as React.CSSProperties}
                aria-pressed={categoryId === c.id}
                onClick={() => setCategoryId(c.id)}
              >
                <Icon name={c.icon} size={18} />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
          <Link to="/finanzas/categorias" className="muted" style={{ fontSize: 13 }}>
            Editar categorías
          </Link>
        </fieldset>

        <label className="field">
          <span>Fecha</span>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </label>

        <label className="field">
          <span>Nota (opcional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Súper de la semana" />
        </label>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn-gold">
            {id ? 'Guardar cambios' : 'Agregar'}
          </button>
          {id && (
            <button
              type="button"
              className="btn btn-ghost btn-danger"
              onClick={async () => {
                if (!confirm('¿Borrar este movimiento?')) return;
                await deleteTx(id);
                navigate('/finanzas');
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
