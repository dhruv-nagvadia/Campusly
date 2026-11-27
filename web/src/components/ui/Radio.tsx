import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { describedBy, useFieldIds } from './Field';
import styles from './Radio.module.css';

type RadioProps = Omit<ComponentProps<'input'>, 'type' | 'className'> & {
  label: ReactNode;
  helper?: ReactNode;
};

/** One option of a radio group. Give every option of a group the same `name` (react-hook-form `register`). */
export function Radio({ label, helper, id, disabled, ...input }: RadioProps) {
  const ids = useFieldIds(id);
  return (
    <div className={styles.wrap}>
      <label className={cn(styles.row, disabled && styles.disabled)} htmlFor={ids.id}>
        <input {...input} id={ids.id} type="radio" disabled={disabled} aria-describedby={describedBy(ids, helper)} className={styles.radio} />
        <span>{label}</span>
      </label>
      {helper && (
        <p id={ids.helperId} className={styles.helper}>
          {helper}
        </p>
      )}
    </div>
  );
}

interface RadioGroupProps {
  legend: string;
  children: ReactNode;
  error?: string;
  /** Lay the options out in a row on wide screens. */
  inline?: boolean;
}

/** `fieldset` with a legend around Radio options. */
export function RadioGroup({ legend, children, error, inline }: RadioGroupProps) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={cn(styles.options, inline && styles.inline)}>{children}</div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
