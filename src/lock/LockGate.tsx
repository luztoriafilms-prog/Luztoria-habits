import { motion, useAnimationControls } from 'framer-motion';
import { Delete } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../db/schema';
import { wipeAll } from '../db/backup';
import { Logo } from '../components/brand/Logo';
import { HAPTIC, vibrate } from '../hooks/haptics';
import { isSyncPassphrase } from '../sync/engine';
import { checkPin, getPin, removePin, waitLeft } from './pin';
import '../features/habits/habits.css';
import './lock.css';

/** Al volver después de este rato afuera, se pide el PIN otra vez. */
const RELOCK_AFTER = 60_000;

/**
 * Si hay PIN, no monta la app hasta que se escriba. Al bloquear de nuevo la
 * app sigue montada pero oculta, para no perder algo a medio escribir.
 */
export function LockGate({ initialLength, children }: { initialLength: number | null; children: React.ReactNode }) {
  const [length, setLength] = useState(initialLength);
  const [opened, setOpened] = useState(initialLength === null);
  const locked = length !== null;

  useEffect(() => {
    let hiddenAt = 0;
    const onChange = async () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      if (!hiddenAt || Date.now() - hiddenAt < RELOCK_AFTER) return;
      const pin = await getPin();
      if (pin) setLength(pin.length);
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  const unlock = useCallback(() => {
    setOpened(true);
    setLength(null);
  }, []);

  return (
    <>
      {opened && (
        <div className="lock-content" style={locked ? { visibility: 'hidden' } : undefined} inert={locked}>
          {children}
        </div>
      )}
      {locked && <LockScreen length={length} onUnlock={unlock} />}
    </>
  );
}

function LockScreen({ length, onUnlock }: { length: number; onUnlock: () => void }) {
  const [pin, setPinText] = useState('');
  const [wait, setWait] = useState(waitLeft);
  const [forgot, setForgot] = useState(false);
  const [wrong, setWrong] = useState(false);
  const busy = useRef(false);
  const shake = useAnimationControls();
  const dialog = useRef<HTMLDialogElement>(null);

  // <dialog> modal: queda por encima incluso de una hoja abierta.
  useEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);

  useEffect(() => {
    if (!wait) return;
    const id = window.setInterval(() => setWait(waitLeft()), 500);
    return () => window.clearInterval(id);
  }, [wait]);

  const press = useCallback(
    async (d: string) => {
      if (busy.current || waitLeft()) return;
      const next = (pin + d).slice(0, length);
      setPinText(next);
      setWrong(false);
      if (next.length < length) return;
      busy.current = true;
      const ok = await checkPin(next);
      busy.current = false;
      if (ok) return onUnlock();
      vibrate(HAPTIC.complete);
      setWrong(true);
      setPinText('');
      setWait(waitLeft());
      void shake.start({ x: [0, -10, 10, -6, 6, 0], transition: { duration: 0.4 } });
    },
    [pin, length, onUnlock, shake],
  );

  useEffect(() => {
    if (forgot) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) void press(e.key);
      else if (e.key === 'Backspace') setPinText((p) => p.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, forgot]);

  return (
    <dialog ref={dialog} className="lock" aria-label="Luztoria está bloqueada" onCancel={(e) => e.preventDefault()}>
      <div className="lock-body">
        <Logo height={40} />
        {forgot ? (
          <Forgot onBack={() => setForgot(false)} onUnlock={onUnlock} />
        ) : (
          <>
            <p className="lock-msg" role="status">
              {wait ? `Esperá ${wait} s para intentar de nuevo` : wrong ? 'Ese no es' : 'Escribí tu PIN'}
            </p>
            <motion.div className="lock-dots" animate={shake} aria-label={`${pin.length} de ${length} números`}>
              {Array.from({ length }, (_, i) => (
                <span key={i} className={i < pin.length ? 'is-on' : ''} />
              ))}
            </motion.div>
            <div className="lock-pad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button key={d} onClick={() => void press(d)} disabled={wait > 0}>
                  {d}
                </button>
              ))}
              <button className="lock-text" onClick={() => setForgot(true)}>
                Lo olvidé
              </button>
              <button onClick={() => void press('0')} disabled={wait > 0}>
                0
              </button>
              <button className="lock-text" onClick={() => setPinText(pin.slice(0, -1))} aria-label="Borrar">
                <Delete size={22} />
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

/** Con la clave de sincronización se quita el PIN; sin ella, solo queda borrar este dispositivo. */
function Forgot({ onBack, onUnlock }: { onBack: () => void; onUnlock: () => void }) {
  const [hasSync, setHasSync] = useState<boolean | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void db.settings.get('sync').then((s) => setHasSync(!!s));
  }, []);
  if (hasSync === null) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    if (hasSync) {
      if (await isSyncPassphrase(text)) {
        await removePin();
        return onUnlock();
      }
      setError('Esa no es la clave de sincronización.');
    } else if (text.trim().toUpperCase() === 'BORRAR') {
      await wipeAll();
      location.hash = '#/';
      return location.reload();
    } else setError('Escribí BORRAR para confirmar.');
    setBusy(false);
  };

  return (
    <form className="lock-forgot" onSubmit={submit}>
      <p>
        {hasSync
          ? 'Escribí la clave de sincronización. Se quita el PIN y podés poner otro en Ajustes.'
          : 'Sin el PIN, la única salida es borrar los datos de este dispositivo y volver a cargar tu último respaldo. Esto no se puede deshacer. Para hacerlo, escribí BORRAR.'}
      </p>
      <div className="field">
        <input
          type={hasSync ? 'password' : 'text'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
          autoCapitalize="none"
          aria-label={hasSync ? 'Clave de sincronización' : 'Escribí BORRAR'}
        />
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button className={'btn ' + (hasSync ? 'btn-gold' : 'btn-danger')} disabled={busy}>
          {hasSync ? 'Entrar' : 'Borrar este dispositivo'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Volver
        </button>
      </div>
    </form>
  );
}
