import { Clock, X } from 'lucide-react';
import { useState } from 'react';
import { formatTime } from '../../domain/tracking';
import './timefield.css';

interface Props {
  /** 'HH:MM', o vacío */
  value?: string;
  /** "Hora de Leer" */
  label: string;
  onChange: (time: string | undefined) => void;
}

/**
 * Botón que dice «Poner hora» o la hora elegida. El campo del sistema va encima,
 * invisible: vacío, en Android se ve como un cuadro en blanco y no se entiende.
 */
export function TimeField({ value, label, onChange }: Props) {
  // Sin controlar, para no cortar a quien escribe la hora con el teclado.
  const [cleared, setCleared] = useState(0);
  return (
    <span className="time-field">
      <span className={'time-pick' + (value ? ' is-set' : '')}>
        <Clock size={15} aria-hidden />
        <span aria-hidden>{value ? formatTime(value) : 'Poner hora'}</span>
        <input
          key={cleared}
          type="time"
          defaultValue={value ?? ''}
          aria-label={label}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker();
            } catch {
              /* el sistema ya lo abre solo */
            }
          }}
          onChange={(e) => e.target.value && onChange(e.target.value)}
        />
      </span>
      {value && (
        <button
          type="button"
          className="time-clear"
          aria-label={`Quitar: ${label}`}
          onClick={() => {
            onChange(undefined);
            setCleared((n) => n + 1);
          }}
        >
          <X size={15} />
        </button>
      )}
    </span>
  );
}
