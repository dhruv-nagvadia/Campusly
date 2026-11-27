import type { ParentNoteReplyDto } from '@/api/dto/diaryNotes';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import styles from '../parentNotes.module.css';

/** The replies under one note, in time order: names only (no phone number on either side). The guardian's own replies are marked "You" and sit on the right. */
export function NoteThread({ thread }: { thread: ParentNoteReplyDto[] }) {
  if (thread.length === 0) return <p className={styles.muted}>No replies yet.</p>;
  return (
    <ol className={styles.thread} aria-label="Messages with the teacher">
      {thread.map((r) => (
        <li key={r.id} className={cn(styles.bubble, r.mine && styles.bubbleMine)}>
          <span className={styles.bubbleHead}>
            <span className={styles.bubbleName}>{r.mine ? `You (${r.name})` : r.name}</span>
            <span>{r.side === 'teacher' ? 'Teacher' : 'Parent'}</span>
            <span>{formatDateTime(r.sentAt)}</span>
          </span>
          <p className={styles.text}>{r.text}</p>
          {r.heldForQuietHours && <p className={styles.small}>Reaches the teacher in the morning.</p>}
        </li>
      ))}
    </ol>
  );
}
