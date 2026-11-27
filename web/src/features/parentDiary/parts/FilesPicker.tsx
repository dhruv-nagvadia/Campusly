import { Upload, X } from 'lucide-react';
import { useId, useRef } from 'react';
import type { SubmissionFileDto } from '@/api/dto/diary';
import { IconButton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatFileSize } from '@/lib/format';
import styles from '../parentDiary.module.css';
import { pickedWord } from './helpers';

interface FilesPickerProps {
  files: SubmissionFileDto[];
  onPick: (picked: File[]) => void;
  onRemove: (index: number) => void;
  /** The problem with the chosen files, if any. */
  error: string | null;
  helper: string;
  disabled?: boolean;
}

/**
 * Pick several files at once (the shared FileField picks one). The browser gives the name and size only: the demo keeps no file content.
 * The check is done by the caller; the problem is printed under the list and tied to the control.
 */
export function FilesPicker({ files, onPick, onRemove, error, helper, disabled }: FilesPickerProps) {
  const ids = useId();
  const input = useRef<HTMLInputElement>(null);
  const described = `${ids}-help${error ? ` ${ids}-error` : ''}`;
  return (
    <div className={styles.picker}>
      <span className={styles.pickLabel} id={`${ids}-label`}>
        Photos or PDF
      </span>
      <input
        ref={input}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onChange={(e) => {
          onPick(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      <button type="button" className={cn(styles.pick, !!error && styles.pickInvalid)} disabled={disabled} aria-labelledby={`${ids}-label ${ids}-pick`} aria-describedby={described} aria-invalid={!!error || undefined} onClick={() => input.current?.click()}>
        <Upload size={20} aria-hidden="true" />
        <span id={`${ids}-pick`}>{files.length > 0 ? 'Add more' : 'Choose photos or a PDF'}</span>
      </button>
      {files.length > 0 && (
        <ul className={styles.chosen} aria-label="Chosen files">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}`} className={styles.chosenRow}>
              <span className={styles.chosenName}>
                {f.name}
                <span className={styles.chosenKind}>{pickedWord(f.name, f.kind)}</span>
              </span>
              <span className={styles.chosenSize}>{formatFileSize(f.size)}</span>
              <IconButton label={`Remove ${f.name}`} icon={<X size={16} />} size="sm" disabled={disabled} onClick={() => onRemove(i)} />
            </li>
          ))}
        </ul>
      )}
      <p className={styles.small} id={`${ids}-help`}>
        {helper}
      </p>
      {error && (
        <p className={styles.error} id={`${ids}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
