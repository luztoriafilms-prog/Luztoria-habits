import { useLiveQuery } from 'dexie-react-hooks';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../db/schema';
import { checkPin, isPin, removePin, setPin, waitLeft } from '../../lock/pin';

export function PinSection() {
  const has = useLiveQuery(async () => ({ pin: !!(await db.settings.get('pin')), sync: !!(await db.settings.get('sync')) }), []);
  const [mode, setMode] = useState<null | 'set' | 'remove'>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [error, setError] = useState('');
  if (!has) return null;

  const go = (m: typeof mode) => {
    setMode(m);
    setA('');
    setB('');
    setError('');
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'remove') {
      if (!(await checkPin(a))) return setError(waitLeft() ? `Esperá ${waitLeft()} s para intentar de nuevo.` : 'Ese no es el PIN.');
      await removePin();
      return go(null);
    }
    if (!isPin(a)) return setError('El PIN va de 4 a 6 números.');
    if (a !== b) return setError('Los dos PIN no son iguales.');
    await setPin(a);
    go(null);
  };
  const input = (label: string, value: string, set: (v: string) => void) => (
    <label className="field">
      <span>{label}</span>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={value}
        onChange={(e) => set(e.target.value.replace(/\D/g, ''))}
      />
    </label>
  );

  return (
    <section>
      <h2 className="section-title">PIN para abrir</h2>
      <div className="card set-card">
        <p className="set-help">
          {has.pin
            ? 'Activo en este dispositivo. Se pide al abrir la app y al volver después de un minuto afuera.'
            : 'Para que nadie que agarre tu dispositivo lea tu diario o tus finanzas. Cada dispositivo lleva su propio PIN.'}
        </p>
        {!has.pin && !has.sync && (
          <p className="set-help">
            Conectá primero la sincronización: si algún día olvidás el PIN, entrás con tu clave. Sin ella, habría que borrar los
            datos de este dispositivo.
          </p>
        )}
        {!mode ? (
          <button className={'btn' + (has.pin ? '' : ' btn-gold')} onClick={() => go(has.pin ? 'remove' : 'set')}>
            <Lock size={16} /> {has.pin ? 'Quitar PIN' : 'Poner un PIN'}
          </button>
        ) : (
          <form className="sync-form" onSubmit={submit} noValidate>
            {input(mode === 'set' ? 'PIN nuevo (4 a 6 números)' : 'Tu PIN actual', a, setA)}
            {mode === 'set' && input('Repetilo', b, setB)}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="set-actions">
              <button className="btn btn-gold">{mode === 'set' ? 'Guardar PIN' : 'Quitar PIN'}</button>
              <button type="button" className="btn btn-ghost" onClick={() => go(null)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
