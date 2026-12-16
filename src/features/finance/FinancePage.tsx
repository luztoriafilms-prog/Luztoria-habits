import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Download, Plus, Tags } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../db/schema';
import { DEFAULT_FX, downloadText } from '../../db/financeActions';
import { setSetting } from '../../db/actions';
import type { Currency, FinanceCategory, Transaction } from '../../db/types';
import { amountIn, byCategory, inMonth, shiftMonth, summarize, toCSV, trend12 } from '../../domain/finance';
import { formatAmount, formatInt, formatNumber, formatPercent, parseMoney } from '../../domain/format';
import { formatLongDate, fromISODate } from '../../domain/dates';
import { Donut } from '../../components/charts/Donut';
import { CountUp } from '../../components/motion/CountUp';
import { Segmented } from '../../components/ui/Segmented';
import { Icon } from '../../components/ui/Icon';
import { useSetting } from '../../hooks/useSettings';
import { useCalendarDate } from '../../hooks/useToday';
import './finance.css';

const monthFmt = new Intl.DateTimeFormat('es-CR', { month: 'long', year: 'numeric' });
const MONTHS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export function FinancePage() {
  const today = useCalendarDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [cur, setCur] = useState<Currency>('CRC');
  const txs = useLiveQuery(() => db.transactions.toArray(), []);
  const cats = useLiveQuery(() => db.financeCategories.toArray(), []);
  const fx = useSetting<{ crcPerUsd: number }>('fx', { crcPerUsd: DEFAULT_FX }).crcPerUsd;

  const monthTx = useMemo(() => inMonth(txs ?? [], month), [txs, month]);
  if (!txs || !cats) return <div className="page" />;

  const s = summarize(monthTx, cur);
  const expenses = byCategory(monthTx, cats, 'gasto', cur);
  const trend = trend12(txs, month, cur);
  const label = monthFmt.format(fromISODate(`${month}-01`)).replace(' de ', ' ');
  // En colones se redondea a colones enteros (también mientras los números cuentan).
  const money = (n: number) => formatAmount(cur === 'CRC' ? Math.round(n / 100) * 100 : n, cur);

  return (
    <div className="page finance">
      <header className="fin-head">
        <div>
          <p className="eyebrow">Mis números</p>
          <h1 className="page-title">Finanzas</h1>
        </div>
        <Segmented
          label="Moneda"
          value={cur}
          onChange={setCur}
          options={[
            { value: 'CRC', label: '₡' },
            { value: 'USD', label: '$' },
          ]}
        />
      </header>

      <div className="fin-toolbar">
        <div className="period-nav">
          <button className="icon-btn" aria-label="Mes anterior" onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={18} />
          </button>
          <span className="period-label">{label[0].toUpperCase() + label.slice(1)}</span>
          <button
            className="icon-btn"
            aria-label="Mes siguiente"
            disabled={month >= today.slice(0, 7)}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <FxChip fx={fx} />
      </div>

      {/* Resumen */}
      <section className="fin-summary">
        <div className="fin-balance card">
          <span>Balance del mes</span>
          <strong className={s.balance < 0 ? 'neg' : ''}>
            <CountUp key={month + cur} value={s.balance} format={money} />
          </strong>
          <small>Ingresos − gastos − inversión</small>
        </div>
        <div className="fin-kpis">
          {(
            [
              ['Ingresos', s.ingreso, 'ing'],
              ['Gastos', s.gasto, 'gas'],
              ['Inversión', s.inversion, 'inv'],
            ] as const
          ).map(([l, v, cls]) => (
            <div key={l} className={'card fin-kpi ' + cls}>
              <span>{l}</span>
              <strong>
                <CountUp key={month + cur} value={v} format={money} />
              </strong>
            </div>
          ))}
        </div>
        {s.ingreso > 0 && (
          <p className="fin-rate">
            Gastaste el <b>{formatPercent(s.gasto / s.ingreso)}</b> de lo que entró
            {s.inversion > 0 && (
              <>
                {' '}
                e invertiste el <b>{formatPercent(s.inversion / s.ingreso)}</b>
              </>
            )}
            .
          </p>
        )}
      </section>

      {/* Dona */}
      <section>
        <h2 className="section-title">Gasto por categoría</h2>
        {expenses.length === 0 ? (
          <p className="muted">Sin gastos registrados este mes.</p>
        ) : (
          <div className="card donut-card">
            <Donut
              key={month + cur}
              size={190}
              slices={expenses.map((e) => ({
                key: e.category.id,
                value: e.total,
                color: e.category.color,
                label: `${e.category.name} ${formatPercent(e.share)}`,
              }))}
            >
              <div>
                <span className="donut-caption">Gastos</span>
                <strong className="donut-total">{money(s.gasto)}</strong>
              </div>
            </Donut>
            <ul className="donut-legend">
              {expenses.map((e) => (
                <li key={e.category.id}>
                  <i style={{ background: e.category.color }} />
                  <span className="dl-name">{e.category.name}</span>
                  <span className="dl-pct">{formatPercent(e.share)}</span>
                  <span className="dl-amt">{money(e.total)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Tendencia */}
      <section>
        <h2 className="section-title">Últimos 12 meses</h2>
        <TrendChart key={month + cur} data={trend} money={money} />
      </section>

      {/* Movimientos */}
      <section>
        <div className="fin-list-head">
          <h2 className="section-title">Movimientos</h2>
          <div className="fin-actions">
            <Link to="/finanzas/categorias" className="icon-btn" aria-label="Editar categorías" title="Categorías">
              <Tags size={16} />
            </Link>
            <button
              className="icon-btn"
              aria-label="Exportar CSV"
              title="Exportar CSV"
              disabled={txs.length === 0}
              onClick={() => downloadText(`finanzas-luztoria-${today}.csv`, toCSV(txs, cats))}
            >
              <Download size={16} />
            </button>
          </div>
        </div>
        <TxList txs={monthTx} cats={cats} cur={cur} />
      </section>

      <Link to={`/finanzas/nuevo?mes=${month}`} className="fab" aria-label="Agregar movimiento">
        <Plus size={26} />
      </Link>
    </div>
  );
}

function FxChip({ fx }: { fx: number }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState('');
  if (editing) {
    return (
      <form
        className="fx-edit"
        onSubmit={(e) => {
          e.preventDefault();
          const n = parseMoney(val);
          if (n && n > 0) void setSetting('fx', { crcPerUsd: n / 100, updatedAt: Date.now() });
          setEditing(false);
        }}
      >
        <span>$1 = ₡</span>
        <input autoFocus inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} onBlur={(e) => e.currentTarget.form?.requestSubmit()} />
      </form>
    );
  }
  return (
    <button
      className="fx-chip"
      onClick={() => {
        setVal(formatNumber(fx, 2));
        setEditing(true);
      }}
      title="Tipo de cambio manual. Tocá para cambiarlo."
    >
      TC <b>₡{formatNumber(fx, fx % 1 ? 2 : 0)}</b>
    </button>
  );
}

function TrendChart({ data, money }: { data: ReturnType<typeof trend12>; money: (n: number) => string }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.ingreso, d.gasto]));
  const [sel, setSel] = useState<number | null>(null);
  const shown = sel ?? data.length - 1;
  const d = data[shown];
  return (
    <div className="card chart-card">
      <div className="trend-legend">
        <span>
          <i className="ing" /> Ingresos
        </span>
        <span>
          <i className="gas" /> Gastos
        </span>
        <span className="trend-sel">
          {monthFmt.format(fromISODate(`${d.month}-01`)).replace(' de ', ' ')}: {money(d.ingreso)} / {money(d.gasto)}
        </span>
      </div>
      <div className="trend">
        {data.map((m, i) => (
          <button key={m.month} className={'trend-col' + (i === shown ? ' is-sel' : '')} onClick={() => setSel(i)} aria-label={`${m.month}: ingresos ${money(m.ingreso)}, gastos ${money(m.gasto)}`}>
            <span className="trend-bars">
              <motion.span
                className="tb ing"
                initial={{ scaleY: 0 }}
                whileInView={{ scaleY: m.ingreso / max }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }}
              />
              <motion.span
                className="tb gas"
                initial={{ scaleY: 0 }}
                whileInView={{ scaleY: m.gasto / max }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.05 + i * 0.04, ease: [0.22, 1, 0.36, 1] }}
              />
            </span>
            <span className="trend-label">{MONTHS[Number(m.month.slice(5)) - 1]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function TxList({ txs, cats, cur }: { txs: Transaction[]; cats: FinanceCategory[]; cur: Currency }) {
  if (txs.length === 0) return <p className="muted">Todavía no hay movimientos este mes. Tocá + para agregar uno.</p>;
  const byDay = new Map<string, Transaction[]>();
  [...txs]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .forEach((t) => byDay.set(t.date, [...(byDay.get(t.date) ?? []), t]));

  return (
    <div className="tx-days">
      {[...byDay.entries()].map(([date, list]) => (
        <div key={date} className="tx-day">
          <h3 className="tx-date">{formatLongDate(date)}</h3>
          <ul className="card tx-list">
            {list.map((t) => {
              const c = cats.find((x) => x.id === t.categoryId);
              const sign = t.type === 'ingreso' ? '+' : t.type === 'gasto' ? '−' : '';
              const other = t.currency !== cur;
              return (
                <li key={t.id}>
                  <Link to={`/finanzas/${t.id}`} className="tx">
                    <span className="tx-icon" style={{ color: c?.color, background: `color-mix(in srgb, ${c?.color ?? '#888'} 14%, transparent)` }}>
                      <Icon name={c?.icon ?? 'plus'} size={17} />
                    </span>
                    <span className="tx-text">
                      <span className="tx-cat">{c?.name ?? 'Sin categoría'}</span>
                      {t.note && <span className="tx-note">{t.note}</span>}
                    </span>
                    <span className={'tx-amt ' + t.type}>
                      {sign}
                      {formatAmount(amountIn(t, cur), cur)}
                      {other && <small>{formatAmount(t.amount, t.currency)} · TC {formatInt(t.fxRate)}</small>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
