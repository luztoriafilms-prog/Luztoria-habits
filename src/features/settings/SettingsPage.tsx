import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Download, FileDown, Send, ShieldCheck, Upload } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { db } from '../../db/schema';
import { setSetting } from '../../db/actions';
import {
  BackupError,
  canShareFiles,
  downloadBackup,
  mergeBackup,
  parseBackup,
  replaceWithBackup,
  shareBackup,
  wipeAll,
} from '../../db/backup';
import { DEFAULT_FX, downloadText } from '../../db/financeActions';
import type { BackupFile } from '../../domain/backup';
import { toCSV } from '../../domain/finance';
import { formatInt, formatNumber, parseMoney } from '../../domain/format';
import { today } from '../../domain/dates';
import { daysSince } from './backupReminder';
import { useSetting } from '../../hooks/useSettings';
import { HAPTICS_KEY } from '../../hooks/haptics';
import { disconnect, useSyncState } from '../../sync/engine';
import { PinSection } from './PinSection';
import { SyncSection } from './SyncSection';
import '../habits/habits.css';
import '../journal/journal.css';
import { VersionCard } from './VersionCard';
import './settings.css';

const dateFmt = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true });

export function SettingsPage() {
  const profile = useSetting<{ name: string }>('profile', { name: 'Pablo' });
  const fx = useSetting<{ crcPerUsd: number }>('fx', { crcPerUsd: DEFAULT_FX }).crcPerUsd;
  const lastBackup = useSetting<number | null>('lastBackupAt', null);
  const haptics = useSetting<boolean>('haptics', true);
  const counts = useLiveQuery(async () => ({
    habits: await db.habits.count(),
    logs: await db.habitLogs.count(),
    journal: await db.journal.count(),
    txs: await db.transactions.count(),
    sessions: await db.focusSessions.count(),
  }));

  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const share = canShareFiles();
  const days = daysSince(lastBackup);
  const synced = useSyncState().status !== 'off';

  const onFile = async (f?: File) => {
    if (!f) return;
    setMsg(null);
    try {
      setPending(await parseBackup(f));
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof BackupError ? e.message : 'No se pudo leer el archivo.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const doMerge = async () => {
    if (!pending) return;
    const s = await mergeBackup(pending);
    setPending(null);
    const parts = [s.added && `${formatInt(s.added)} nuevos`, s.updated && `${formatInt(s.updated)} actualizados`, s.removed && `${formatInt(s.removed)} borrados`].filter(Boolean);
    setMsg({ kind: 'ok', text: parts.length ? `Listo: ${parts.join(', ')}.` : 'Listo: ya tenías todo al día.' });
  };

  const doReplace = async () => {
    if (!pending) return;
    if (!confirm(
        'Esto reemplaza TODO lo de este dispositivo por el respaldo. ¿Seguís?' +
          (synced ? ' También lo desconecta de la sincronización, para que la copia de internet no vuelva a traer lo reemplazado.' : ''),
      )) return;
    if (synced) await disconnect();
    await replaceWithBackup(pending);
    setPending(null);
    setMsg({ kind: 'ok', text: 'Listo: este dispositivo quedó igual al respaldo.' });
  };

  return (
    <div className="page settings">
      <header>
        <p className="eyebrow">Tu app, tus reglas</p>
        <h1 className="page-title">Ajustes</h1>
      </header>

      <SyncSection />
      <PinSection />

      {/* Respaldo */}
      <section>
        <h2 className="section-title">Respaldo</h2>
        <div className="card set-card">
          <p className={'backup-status' + (days === null || days >= 7 ? ' is-due' : '')}>
            <ShieldCheck size={18} aria-hidden />
            {lastBackup
              ? `Último respaldo: ${dateFmt.format(new Date(lastBackup))}${days ? ` (hace ${days} ${days === 1 ? 'día' : 'días'})` : ''}.`
              : 'Todavía no has hecho ningún respaldo.'}
          </p>
          <p className="set-help">
            {synced
              ? 'La sincronización ya guarda una copia cifrada. Este archivo es un seguro extra y no va cifrado: guardalo en un lugar privado.'
              : 'Tus datos viven solo en este dispositivo. El respaldo es un archivo con todo; guardalo en Drive o mandátelo a vos mismo.'}
          </p>
          <div className="set-actions">
            {share && (
              <button className="btn btn-gold" onClick={() => void shareBackup()}>
                <Send size={16} /> Enviar a mi otro dispositivo
              </button>
            )}
            <button className={'btn' + (share ? '' : ' btn-gold')} onClick={() => void downloadBackup()}>
              <Download size={16} /> Descargar respaldo
            </button>
          </div>
        </div>

        <div className="card set-card">
          <h3 className="set-sub">Importar</h3>
          <p className="set-help">
            Para pasar lo de la computadora al celular (o al revés): enviá el respaldo desde un dispositivo y abrilo aquí en el
            otro. Al <b>fusionar</b>, de cada cosa queda la versión más reciente y nada se duplica.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.txt,application/json,text/plain"
            hidden
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <button className="btn" onClick={() => fileRef.current?.click()}>
            <Upload size={16} /> Elegir archivo de respaldo
          </button>

          <AnimatePresence>
            {pending && (
              <motion.div className="import-confirm" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <p>
                  Respaldo del <b>{dateFmt.format(new Date(pending.exportedAt))}</b>:{' '}
                  {formatInt(pending.tables.habits?.length ?? 0)} hábitos, {formatInt(pending.tables.habitLogs?.length ?? 0)} marcas,{' '}
                  {formatInt(pending.tables.journal?.length ?? 0)} días de journal, {formatInt(pending.tables.transactions?.length ?? 0)}{' '}
                  movimientos.
                </p>
                <div className="set-actions">
                  <button className="btn btn-gold" onClick={() => void doMerge()}>
                    Importar y fusionar
                  </button>
                  <button className="btn btn-ghost" onClick={() => void doReplace()}>
                    Reemplazar todo
                  </button>
                  <button className="btn btn-ghost" onClick={() => setPending(null)}>
                    Cancelar
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {msg && (
            <p className={'set-msg ' + msg.kind} role={msg.kind === 'error' ? 'alert' : 'status'}>
              {msg.text}
            </p>
          )}
        </div>
      </section>

      {/* Preferencias */}
      <section>
        <h2 className="section-title">Preferencias</h2>
        <div className="card set-list">
          <label className="set-row">
            <span>Tu nombre</span>
            <input
              defaultValue={profile.name}
              key={profile.name}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== profile.name) void setSetting('profile', { name });
              }}
            />
          </label>
          <FxRow fx={fx} />
          <div className="set-row">
            <span>La semana empieza</span>
            <b className="set-fixed">el lunes</b>
          </div>
          <label className="set-row">
            <span>Vibración al marcar</span>
            <input
              type="checkbox"
              className="switch"
              checked={haptics}
              onChange={(e) => {
                localStorage.setItem(HAPTICS_KEY, e.target.checked ? '1' : '0');
                void setSetting('haptics', e.target.checked);
              }}
            />
          </label>
        </div>
      </section>

      {/* Exportar */}
      <VersionCard />

      <section>
        <h2 className="section-title">Exportar</h2>
        <div className="card set-card">
          <p className="set-help">Tus movimientos de finanzas en una hoja para Excel o Google Sheets.</p>
          <button
            className="btn"
            disabled={!counts?.txs}
            onClick={async () => {
              const [txs, cats] = await Promise.all([db.transactions.toArray(), db.financeCategories.toArray()]);
              downloadText(`finanzas-luztoria-${today()}.csv`, toCSV(txs, cats));
            }}
          >
            <FileDown size={16} /> Finanzas en CSV
          </button>
        </div>
      </section>

      <DangerZone />

      <p className="set-about">
        Luztoria · hecha para Pablo · {counts && `${formatInt(counts.logs)} marcas, ${formatInt(counts.journal)} días de journal`}
        <br />
        {synced
          ? 'Sin rastreo. Fuera de tus dispositivos solo hay una copia cifrada en tu GitHub.'
          : 'Sin servidores, sin cuentas, sin rastreo. Todo queda en este dispositivo.'}
      </p>
    </div>
  );
}

function FxRow({ fx }: { fx: number }) {
  return (
    <label className="set-row">
      <span>
        Tipo de cambio
        <small>Colones por dólar, manual</small>
      </span>
      <span className="fx-input">
        ₡
        <input
          inputMode="decimal"
          defaultValue={formatNumber(fx, fx % 1 ? 2 : 0)}
          key={fx}
          onBlur={(e) => {
            const n = parseMoney(e.target.value);
            if (n && n > 0 && n / 100 !== fx) void setSetting('fx', { crcPerUsd: n / 100 });
            else e.target.value = formatNumber(fx, fx % 1 ? 2 : 0);
          }}
        />
      </span>
    </label>
  );
}

function DangerZone() {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [typed, setTyped] = useState('');
  return (
    <section>
      <h2 className="section-title">Zona de peligro</h2>
      <div className="card set-card danger">
        {step === 0 && (
          <>
            <p className="set-help">Borra todos tus hábitos, marcas, journal, focus, finanzas y revisiones de este dispositivo, y lo desconecta de la sincronización. La copia cifrada de internet no se borra.</p>
            <button className="btn btn-ghost btn-danger" onClick={() => setStep(1)}>
              Borrar todos los datos
            </button>
          </>
        )}
        {step === 1 && (
          <>
            <p className="danger-warn">
              <AlertTriangle size={18} /> ¿Seguro? Esto no se puede deshacer. Si querés conservar algo, descargá un respaldo primero.
            </p>
            <div className="set-actions">
              <button className="btn btn-danger-solid" onClick={() => setStep(2)}>
                Sí, quiero borrar
              </button>
              <button className="btn btn-ghost" onClick={() => setStep(0)}>
                Cancelar
              </button>
            </div>
          </>
        )}
        {step === 2 && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (typed.trim().toUpperCase() !== 'BORRAR') return;
              await wipeAll();
              localStorage.removeItem(HAPTICS_KEY);
              location.hash = '#/';
              location.reload();
            }}
          >
            <p className="danger-warn">
              Última confirmación: escribí <b>BORRAR</b>.
            </p>
            <input className="j-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus aria-label="Escribí BORRAR" />
            <div className="set-actions" style={{ marginTop: 12 }}>
              <button className="btn btn-danger-solid" disabled={typed.trim().toUpperCase() !== 'BORRAR'}>
                Borrar todo
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setStep(0)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
