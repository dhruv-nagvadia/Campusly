import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { describedBy, Field, useFieldIds, type FieldShellProps } from './Field';
import styles from './Field.module.css';

export type TextFieldProps = FieldShellProps &
  Omit<ComponentProps<'input'>, 'className'> & {
    prefixNode?: ReactNode;
    suffixNode?: ReactNode;
  };

/** Single-line text input. Works with react-hook-form's `register` (ref is a normal prop in React 19). */
export function TextField({ label, required, helper, error, hideLabel, className, prefixNode, suffixNode, id, disabled, ...input }: TextFieldProps) {
  const ids = useFieldIds(id);
  return (
    <Field {...ids} label={label} required={required} helper={helper} error={error} hideLabel={hideLabel} className={className}>
      <div className={cn(styles.control, !!error && styles.invalid, disabled && styles.disabled)}>
        {prefixNode && <span className={styles.affix}>{prefixNode}</span>}
        <input
          {...input}
          id={ids.id}
          disabled={disabled}
          required={required}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(ids, helper, error)}
          className={styles.input}
        />
        {suffixNode}
      </div>
    </Field>
  );
}
