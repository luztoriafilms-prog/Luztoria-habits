import { useLiveQuery } from 'dexie-react-hooks';
import { CloudOff, Copy, Eye, EyeOff, Link2, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../db/schema';
import { cleanPassphrase } from '../../sync/crypto';
import {
  cleanRepo,
  connect,
  disconnect,
  makeLinkCode,
  readLinkCode,
  syncNow,
  useSyncState,
  type SyncConfig,
} from '../../sync/engine';
import { SyncError } from '../../sync/github';

const timeFmt = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const MIN_PASS = 12;

export function SyncSection() {
  const state = useSyncState();
  const cfg = useLiveQuery(async () => ({ v: (await db.settings.get('sync'))?.value as SyncConfig | undefined }), []);
  const [mode, setMode] = useState<null | 'first' | 'code'>(null);
  if (!cfg) return null;

  return (
    <section id="sincronizacion">
      <h2 className="section-title">Celular y computadora</h2>
      <div className="card set-card">
        {cfg.v ? (
          <Connected repo={cfg.v.repo} state={state} onFix={() => setMode('first')} />
        ) : (
          <>
            <p className="set-help">
              Conectá los dos dispositivos y lo que anotés en uno aparece en el otro. La copia viaja cifrada con una clave tuya a
              un repositorio privado de tu GitHub: sin la clave nadie la puede leer.
            </p>
            {!mode && (
              <div className="set-actions">
                <button className="btn btn-gold" onClick={() => setMode('first')}>
                  <Link2 size={16} /> Conectar el primero
                </button>
                <button className="btn" onClick={() => setMode('code')}>
                  <Smartphone size={16} /> Tengo un código
                </button>
              </div>
            )}
          </>
        )}
        {mode === 'first' && <ConnectForm initialRepo={cfg.v?.repo} onDone={() => setMode(null)} />}
        {mode === 'code' && <CodeForm onDone={() => setMode(null)} />}
      </div>
    </section>
  );
}

function Connected({ repo, state, onFix }: { repo: string; state: ReturnType<typeof useSyncState>; onFix: () => void }) {
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const bad = state.status === 'error';

  const copy = async () => {
    const c = await makeLinkCode();
    setCode(c);
    try {
      await navigator.clipboard.writeText(c);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <p className={'backup-status' + (bad ? ' is-due' : '')} role="status">
        {bad ? <CloudOff size={18} aria-hidden /> : <ShieldCheck size={18} aria-hidden />}
        {state.status === 'syncing'
          ? 'Sincronizando…'
          : bad
            ? state.error?.message
            : state.lastAt
              ? `Al día · ${timeFmt.format(new Date(state.lastAt))}`
              : 'Conectado'}
      </p>
      <p className="set-help">Copia cifrada en {repo}. Se actualiza sola al abrir la app y después de cada cambio.</p>
      <div className="set-actions">
        <button className="btn btn-gold" onClick={() => void syncNow()} disabled={state.status === 'syncing'}>
          <RefreshCw size={16} /> Sincronizar ahora
        </button>
        <button className="btn" onClick={() => void copy()}>
          <Copy size={16} /> Código para el otro
        </button>
        {bad && (state.error?.kind === 'auth' || state.error?.kind === 'repo' || state.error?.kind === 'key') && (
          <button className="btn" onClick={onFix}>
            Cambiar el permiso
          </button>
        )}
        <button
          className="btn btn-ghost"
          onClick={() => {
            if (confirm('Este dispositivo deja de sincronizarse. Tus datos se quedan aquí y la copia sigue en GitHub. ¿Seguís?'))
              void disconnect();
          }}
        >
          Desconectar
        </button>
      </div>
      {code && (
        <div className="import-confirm">
          <p>
            {copied ? 'Código copiado. ' : 'Copiá este código. '}
            Mandátelo a vos mismo y pegalo en el otro dispositivo: <b>Ajustes → Tengo un código</b>. Ahí te pide tu clave; no la
            mandés junto con el código.
          </p>
          <textarea className="j-input sync-code" readOnly value={code} rows={3} onFocus={(e) => e.target.select()} aria-label="Código" />
        </div>
      )}
    </>
  );
}

function PassField({ value, onChange, label, hint, fresh }: { value: string; onChange: (v: string) => void; label: string; hint?: string; fresh?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <div className="prefixed">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={fresh ? 'new-password' : 'off'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <button type="button" className="pass-eye" onClick={() => setShow(!show)} aria-label={show ? 'Ocultar' : 'Mostrar'}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {hint && <small>{hint}</small>}
    </label>
  );
}

function useSubmit(run: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return {
    busy,
    error,
    setError,
    submit: async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        await run();
      } catch (err) {
        if (!(err instanceof SyncError)) console.error(err);
        setError(err instanceof SyncError ? err.message : 'No se pudo conectar. Intentá de nuevo.');
      } finally {
        setBusy(false);
      }
    },
  };
}

function FormEnd({ busy, error, label, onCancel }: { busy: boolean; error: string; label: string; onCancel: () => void }) {
  return (
    <>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="set-actions">
        <button className="btn btn-gold" disabled={busy}>
          {busy ? 'Conectando…' : label}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>
    </>
  );
}

function ConnectForm({ initialRepo, onDone }: { initialRepo?: string; onDone: () => void }) {
  const [repo, setRepo] = useState(initialRepo ?? '');
  const [token, setToken] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [isNew, setIsNew] = useState(false);
  const f = useSubmit(async () => {
    if (!cleanRepo(repo) || !token.trim()) throw new SyncError('repo', 'Faltan el repositorio o el permiso.');
    if (cleanPassphrase(pass).length < MIN_PASS)
      throw new SyncError('key', `La clave necesita al menos ${MIN_PASS} caracteres. Cuatro o cinco palabras al azar funcionan muy bien.`);
    if (isNew && cleanPassphrase(pass) !== cleanPassphrase(pass2)) throw new SyncError('key', 'Las dos claves no son iguales.');
    const r = await connect({ repo, token, passphrase: pass, confirmed: isNew });
    if (r === 'new') setIsNew(true);
    else onDone();
  });

  return (
    <form className="sync-form" onSubmit={f.submit} noValidate>
      <label className="field">
        <span>Repositorio privado</span>
        <input
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder="usuario/luztoria-datos"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </label>
      <PassField label="Permiso de GitHub" value={token} onChange={setToken} hint="Empieza con github_pat_" />
      <PassField
        label="Tu clave"
        value={pass}
        onChange={(v) => {
          setPass(v);
          setIsNew(false);
        }}
        fresh
        hint="Guardala en un lugar seguro: si se pierde, la copia de internet no se puede abrir."
      />
      {isNew && <PassField label="Repetí tu clave" value={pass2} onChange={setPass2} fresh hint="Es la primera copia, así que confirmala." />}
      <FormEnd busy={f.busy} error={f.error} label={isNew ? 'Crear la copia' : 'Conectar'} onCancel={onDone} />
    </form>
  );
}

function CodeForm({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [pass, setPass] = useState('');
  const f = useSubmit(async () => {
    const remote = await readLinkCode(code, pass);
    const r = await connect({ ...remote, passphrase: pass, confirmed: false });
    if (r === 'new') throw new SyncError('repo', 'Todavía no hay copia en GitHub. Abrí Luztoria en el primer dispositivo y sincronizá.');
    onDone();
  });
  return (
    <form className="sync-form" onSubmit={f.submit} noValidate>
      <label className="field">
        <span>Código del otro dispositivo</span>
        <textarea
          className="j-input sync-code"
          rows={3}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="LUZ1.…"
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>
      <PassField label="Tu clave" value={pass} onChange={setPass} hint="La misma que usaste en el otro dispositivo." />
      <FormEnd busy={f.busy} error={f.error} label="Conectar" onCancel={onDone} />
    </form>
  );
}
