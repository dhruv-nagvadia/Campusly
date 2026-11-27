import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { describedBy, Field, useFieldIds, type FieldShellProps } from './Field';
import fieldStyles from './Field.module.css';
import styles from './TextArea.module.css';

export type TextAreaProps = FieldShellProps & Omit<ComponentProps<'textarea'>, 'className'>;

/** Multi-line text input for notes and reasons. Same label, helper and error rules as TextField. */
export function TextArea({ label, required, helper, error, hideLabel, className, id, disabled, rows = 3, ...area }: TextAreaProps) {
  const ids = useFieldIds(id);
  return (
    <Field {...ids} label={label} required={required} helper={helper} error={error} hideLabel={hideLabel} className={className}>
      <div className={cn(fieldStyles.control, styles.wrap, !!error && fieldStyles.invalid, disabled && fieldStyles.disabled)}>
        <textarea
          {...area}
          id={ids.id}
          rows={rows}
          disabled={disabled}
          required={required}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy(ids, helper, error)}
          className={cn(fieldStyles.input, styles.area)}
        />
      </div>
    </Field>
  );
}
