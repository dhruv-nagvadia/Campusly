import { useState } from 'react';
import type { AttachmentDto } from '@/api/dto/communication';
import { FileField } from '@/components/ui';
import { checkAttachments, extensionOf } from '@/domain/communication';
import { formatFileSize } from '@/lib/format';
import styles from '../circularCompose.module.css';

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

interface Props {
  files: AttachmentDto[];
  onChange: (files: AttachmentDto[]) => void;
  maxFiles: number;
  maxMb: number;
  /** A message from the server about the attachments (FILE_INVALID, ATTACHMENT_LIMIT). */
  error?: string | undefined;
}

/** Attachments of a circular: names and sizes only. Limits and messages are the exact copy of R3. */
export function CircularAttachments({ files, onChange, maxFiles, maxMb, error }: Props) {
  const [problem, setProblem] = useState<string | undefined>();

  const add = (f: File | null) => {
    if (!f) return;
    const next: AttachmentDto = { name: f.name, size: f.size, type: f.type || MIME[extensionOf(f.name)] || 'application/octet-stream' };
    const found = checkAttachments([...files, next], maxFiles, maxMb);
    if (found) return setProblem(found.message);
    setProblem(undefined);
    onChange([...files, next]);
  };

  const limits = `PDF, JPG, PNG, DOCX or XLSX. Up to ${maxFiles} files of ${maxMb} MB each. A file added twice is sent twice.`;
  return (
    <div className={styles.group}>
      {files.length > 0 && (
        <ul className={styles.files} aria-label="Attached files">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <FileField label={`Attachment ${i + 1}`} hideLabel file={{ name: f.name, size: f.size }} onFile={() => onChange(files.filter((_, n) => n !== i))} />
            </li>
          ))}
        </ul>
      )}
      {files.length < maxFiles ? (
        <FileField label={files.length === 0 ? 'Attachments (optional)' : 'Add another file'} hideLabel={files.length > 0} file={null} onFile={add} accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" helper={limits} error={problem ?? error} />
      ) : (
        <p className={styles.small}>{`You attached ${maxFiles} files, the most one circular can carry. ${formatFileSize(files.reduce((n, f) => n + f.size, 0))} in all.`}</p>
      )}
    </div>
  );
}
