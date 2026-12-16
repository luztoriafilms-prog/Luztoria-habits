import { motion } from 'framer-motion';
import { useId } from 'react';

interface Props<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}

/** Pestañas tipo píldora, con el indicador dorado deslizándose. */
export function Segmented<T extends string>({ options, value, onChange, label }: Props<T>) {
  const id = useId();
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          className={'segmented-opt' + (value === o.value ? ' is-on' : '')}
          onClick={() => onChange(o.value)}
        >
          {value === o.value && (
            <motion.span
              layoutId={`seg-${id}`}
              className="segmented-pill"
              transition={{ type: 'spring', stiffness: 480, damping: 38 }}
            />
          )}
          <span style={{ position: 'relative' }}>{o.label}</span>
        </button>
      ))}
    </div>
  );
}
