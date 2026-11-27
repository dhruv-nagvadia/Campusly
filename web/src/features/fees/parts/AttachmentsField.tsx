import { useState } from 'react';
import { FileField, type FileInfo } from '@/components/ui';
import { formatFileSize } from '@/lib/format';
import styles from '../fees.module.css';

export const MAX_ATTACHMENTS = 5;
const MAX_FILE = 5 * 1024 * 1024;
const FILE_OK = /\.(pdf|jpe?g|png)$/i;

export interface AttachedFile {
  name: string;
  size: number;
}

interface Props {
  files: AttachedFile[];
  onChange: (files: AttachedFile[]) => void;
  label?: string;
}

/** Up to five optional files (PDF, JPG or PNG, 5 MB each). Only the name and size are kept, as in the approvals reply dialog. */
export function AttachmentsField({ files, onChange, label = 'Attachment' }: Props) {
  const [error, setError] = useState<string | undefined>();
  const add = (f: File | null) => {
    if (!f) return;
    if (!FILE_OK.test(f.name)) return setError('Attach a PDF, JPG or PNG file.');
    if (f.size > MAX_FILE) return setError('Each file can be up to 5 MB.');
    if (files.length >= MAX_ATTACHMENTS) return setError('Attach up to 5 files.');
    setError(undefined);
    onChange([...files, { name: f.name, size: f.size }]);
  };
  return (
    <div className={styles.stackTight}>
      {files.map((f, i) => (
        <FileField key={`${f.name}-${i}`} label={i === 0 ? `${label} (optional)` : `${label} ${i + 1}`} file={{ name: f.name, size: f.size } satisfies FileInfo} onFile={() => onChange(files.filter((_, n) => n !== i))} />
      ))}
      {files.length < MAX_ATTACHMENTS && (
        <FileField label={files.length === 0 ? `${label} (optional)` : 'Add another file'} hideLabel={files.length > 0} file={null} onFile={add} accept=".pdf,.jpg,.jpeg,.png" error={error} helper={`PDF, JPG or PNG, up to ${MAX_ATTACHMENTS} files of ${formatFileSize(MAX_FILE)}`} />
      )}
    </div>
  );
}
