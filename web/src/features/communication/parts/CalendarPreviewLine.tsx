import type { CalendarPreviewDto } from '@/api/dto/calendar';
import { Alert } from '@/components/ui';
import { clockText } from '../calendarEntryForm';
import styles from '../calendarDrawer.module.css';

interface Props {
  preview: CalendarPreviewDto | null;
  /** The preview call was refused (for example the new date has passed). */
  error?: string | null;
  /** Shown while the answer is awaited. */
  waiting?: boolean;
}

/** "Who will be told": the line from the preview call, the number of families, the credit warning and the quiet-hours line. A live region; never a reason to block saving. */
export function PreviewLine({ preview, error, waiting }: Props) {
  if (error) {
    return (
      <p className={styles.muted} role="status">
        {error}
      </p>
    );
  }
  if (!preview) {
    return (
      <p className={styles.muted} role="status">
        {waiting ? 'Checking who will be told…' : ''}
      </p>
    );
  }
  return (
    <div className={styles.preview} role="status">
      <p className={styles.previewLine}>{preview.line}</p>
      {preview.tells && <span>{`${preview.families} ${preview.families === 1 ? 'family' : 'families'}, up to ${preview.estimate} messages`}</span>}
      {preview.tells && preview.quietUntil && <span>{`WhatsApp and SMS wait until ${clockText(preview.quietUntil)}.`}</span>}
      {preview.creditWarning && <Alert tone="warning">{preview.creditWarning}</Alert>}
    </div>
  );
}
