import { Clock, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clockOf, formatTime } from '../../domain/tracking';
import './timefield.css';

interface Props {
  /** 'HH:MM', o vacío */
  value?: string;
  /** "Hora de Leer" */
  label: string;
  /** Hora con la que se abre si está vacío; si no, la actual */
  initial?: string;
  onChange: (time: string) => void;
  /** Si está, se puede quitar la hora */
  onClear?: () => void;
  /** Ancho completo, dentro de un formulario */
  block?: boolean;
}

/** Hora en a. m. y p. m. El campo del sistema usa 24 horas si el dispositivo está así. */
export function TimeField({ value, label, initial, onChange, onClear, block }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <span className={'time-field' + (block ? ' is-block' : '')}>
      <button type="button" className={'time-pick' + (value ? ' is-set' : '')} aria-label={`${label}: ${value ? formatTime(value) : 'sin hora'}`} onClick={() => setOpen(true)}>
        <Clock size={15} aria-hidden /> {value ? formatTime(value) : 'Poner hora'}
      </button>
      {value && onClear && (
        <button type="button" className="time-clear" aria-label={`Quitar: ${label}`} onClick={onClear}>
          <X size={15} />
        </button>
      )}
      {open &&
        createPortal(
          <Picker
            label={label}
            start={value || initial || clockOf(new Date())}
            onClose={() => setOpen(false)}
            onSave={(t) => {
              setOpen(false);
              onChange(t);
            }}
          />,
          document.body,
        )}
    </span>
  );
}

const two = (n: number) => String(n).padStart(2, '0');
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

function Picker({ label, start, onSave, onClose }: { label: string; start: string; onSave: (t: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [time, setTime] = useState(start);
  const [h, m] = time.split(':').map(Number);
  const pm = h >= 12;
  const set = (hour12: number, minute: number, afternoon: boolean) => setTime(`${two((hour12 % 12) + (afternoon ? 12 : 0))}:${two(minute)}`);

  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="time-dialog"
      aria-label={label}
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Los eventos de React suben hasta la hoja de donde salió.
        e.stopPropagation();
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="time-body">
        <p>{label}</p>
        <div className="time-wheels">
          <select aria-label="Hora" value={h % 12 || 12} onChange={(e) => set(Number(e.target.value), m, pm)}>
            {HOURS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          <b aria-hidden>:</b>
          <select aria-label="Minutos" value={m} onChange={(e) => set(h, Number(e.target.value), pm)}>
            {Array.from({ length: 60 }, (_, x) => (
              <option key={x} value={x}>
                {two(x)}
              </option>
            ))}
          </select>
          <div className="time-half" role="group" aria-label="Mañana o tarde">
            <button type="button" aria-pressed={!pm} onClick={() => set(h, m, false)}>
              a. m.
            </button>
            <button type="button" aria-pressed={pm} onClick={() => set(h, m, true)}>
              p. m.
            </button>
          </div>
        </div>
        <div className="time-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn" onClick={() => setTime(clockOf(new Date()))}>
            Ahora
          </button>
          <button type="button" className="btn btn-gold" onClick={() => onSave(time)}>
            Listo
          </button>
        </div>
      </div>
    </dialog>
  );
}
