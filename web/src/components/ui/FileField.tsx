import { FileText, Upload, X } from 'lucide-react';
import { useRef } from 'react';
import { cn } from '@/lib/cn';
import { formatFileSize } from '@/lib/format';
import { IconButton } from './Button';
import { describedBy, Field, useFieldIds, type FieldShellProps } from './Field';
import styles from './FileField.module.css';

/** A chosen file. A file chosen earlier and kept by name only has no size. */
export interface FileInfo {
  name: string;
  size?: number;
}

type FileFieldProps = FieldShellProps & {
  file: FileInfo | null;
  onFile: (file: File | null) => void;
  /** Comma-separated types for the picker, e.g. ".pdf,.jpg,.jpeg,.png". */
  accept?: string;
  disabled?: boolean;
  id?: string;
};

/** Pick one file. Shows the chosen file with its size and a remove button. Validation is done by the caller. */
export function FileField({ label, required, helper, error, hideLabel, className, file, onFile, accept, disabled, id }: FileFieldProps) {
  const ids = useFieldIds(id);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Field {...ids} label={label} required={required} helper={helper} error={error} hideLabel={hideLabel} className={className}>
      <input
        ref={input}
        id={ids.id}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(ids, helper, error)}
        onChange={(e) => {
          onFile(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
      {file ? (
        <div className={cn(styles.chosen, !!error && styles.invalid)}>
          <FileText size={20} aria-hidden="true" />
          <span className={styles.name}>{file.name}</span>
          {file.size !== undefined && <span className={styles.size}>{formatFileSize(file.size)}</span>}
          <IconButton label={`Remove ${file.name}`} icon={<X size={16} />} size="sm" disabled={disabled} onClick={() => onFile(null)} />
        </div>
      ) : (
        <button type="button" className={cn(styles.drop, !!error && styles.invalid)} disabled={disabled} onClick={() => input.current?.click()}>
          <Upload size={20} aria-hidden="true" />
          <span>Choose a file</span>
        </button>
      )}
    </Field>
  );
}
