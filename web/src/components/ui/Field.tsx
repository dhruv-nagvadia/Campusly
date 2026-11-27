import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './Field.module.css';

export interface FieldShellProps {
  label: string;
  required?: boolean;
  helper?: ReactNode;
  error?: string;
  /** Hide the visible label (keep it for screen readers). */
  hideLabel?: boolean;
  className?: string;
}

/** Ids a control needs to connect itself to its label, helper text and error. */
export function useFieldIds(explicit?: string) {
  const auto = useId();
  const id = explicit ?? auto;
  return { id, helperId: `${id}-helper`, errorId: `${id}-error` };
}

interface FieldProps extends FieldShellProps {
  id: string;
  helperId: string;
  errorId: string;
  children: ReactNode;
}

/** Label + control + helper/error text. Every form control is wrapped in this. */
export function Field({ id, helperId, errorId, label, required, helper, error, hideLabel, className, children }: FieldProps) {
  return (
    <div className={cn(styles.field, className)}>
      <label htmlFor={id} className={cn(styles.label, hideLabel && 'sr-only')}>
        {label}
        {required && (
          <span className={styles.required} aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      ) : helper ? (
        <p id={helperId} className={styles.helper}>
          {helper}
        </p>
      ) : null}
    </div>
  );
}

/** `aria-describedby` value for a control. */
export function describedBy(ids: { helperId: string; errorId: string }, helper: ReactNode, error?: string) {
  return error ? ids.errorId : helper ? ids.helperId : undefined;
}
