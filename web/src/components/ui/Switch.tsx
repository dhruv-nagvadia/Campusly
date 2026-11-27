import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useFieldIds } from './Field';
import styles from './Switch.module.css';

type SwitchProps = Omit<ComponentProps<'input'>, 'type' | 'className' | 'role'> & {
  label: ReactNode;
  helper?: ReactNode;
};

/** On/off setting. Off is neutral, On uses the accent fill (selected-state rule). */
export function Switch({ label, helper, id, disabled, ...input }: SwitchProps) {
  const ids = useFieldIds(id);
  return (
    <div className={styles.wrap}>
      <label htmlFor={ids.id} className={cn(styles.row, disabled && styles.disabled)}>
        <input {...input} id={ids.id} type="checkbox" role="switch" disabled={disabled} className={styles.input} />
        <span className={styles.track} aria-hidden="true">
          <span className={styles.knob} />
        </span>
        <span className={styles.label}>{label}</span>
      </label>
      {helper && <p className={styles.helper}>{helper}</p>}
    </div>
  );
}
