import type { AttachmentDto } from '@/api/dto/communication';
import { formatFileSize } from '@/lib/format';
import styles from '../messages.module.css';
import { FILES_NOTE } from './paths';

/** Attachments by name and size. The demo keeps no file content, so they are not links and a line says so. */
export function AttachmentList({ attachments }: { attachments: AttachmentDto[] }) {
  if (attachments.length === 0) return null;
  return (
    <div className={styles.stack}>
      <h2 className={styles.sectionTitle}>Attachments</h2>
      <ul className={styles.files} aria-label="Attachments">
        {attachments.map((a) => (
          <li key={`${a.name}-${a.size}`} className={styles.file}>
            <span>{a.name}</span>
            <span className={styles.fileSize}>{formatFileSize(a.size)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.small}>{FILES_NOTE}</p>
    </div>
  );
}
