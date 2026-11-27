import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { describedBy, useFieldIds } from './Field';
import styles from './Checkbox.module.css';

type CheckboxProps = Omit<ComponentProps<'input'>, 'type' | 'className'> & {
  label: ReactNode;
  helper?: ReactNode;
  error?: string;
};

export function Checkbox({ label, helper, error, id, disabled, ...input }: CheckboxProps) {
  const ids = useFieldIds(id);
  return (
    <div className={styles.wrap}>
      <label className={cn(styles.row, disabled && styles.disabled)} htmlFor={ids.id}>
        <input {...input} id={ids.id} type="checkbox" disabled={disabled} aria-invalid={!!error || undefined} aria-describedby={describedBy(ids, helper, error)} className={styles.box} />
        <span>{label}</span>
      </label>
      {error ? (
        <p id={ids.errorId} role="alert" className={styles.error}>
          {error}
        </p>
      ) : helper ? (
        <p id={ids.helperId} className={styles.helper}>
          {helper}
        </p>
      ) : null}
    </div>
  );
}
