import { Link } from 'react-router-dom';
import type { NoteRowDto } from '@/api/dto/diaryNotes';
import { Badge, type BadgeTone } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { CATEGORY_LABEL, LANG_ATTR, plural, seenLine, STATUS_LABEL } from './noteHelpers';
import styles from './note.module.css';

const SEEN_TONE: Record<string, BadgeTone> = {
  seen: 'success',
  not_seen: 'warning',
  phone: 'info',
  undelivered: 'danger',
};

/** The status of a note as text chips (never colour alone): status, seen state, reply wait. */
export function NoteStatusChips({
  row,
}: {
  row: Pick<NoteRowDto, 'status' | 'seen' | 'needsReply' | 'requestNo' | 'replyCount'>;
}) {
  return (
    <ul className={styles.chips} aria-label="Status">
      {row.status !== 'sent' && (
        <li>
          <Badge
            tone={
              row.status === 'awaiting'
                ? 'warning'
                : row.status === 'returned'
                  ? 'danger'
                  : 'neutral'
            }
          >
            {row.status === 'awaiting' && row.requestNo
              ? `${STATUS_LABEL.awaiting} · ${row.requestNo}`
              : STATUS_LABEL[row.status]}
          </Badge>
        </li>
      )}
      {row.status === 'sent' && row.seen && (
        <li>
          <Badge tone={SEEN_TONE[row.seen] ?? 'neutral'}>
            {row.seen === 'seen'
              ? 'Seen'
              : row.seen === 'not_seen'
                ? 'Not seen'
                : row.seen === 'phone'
                  ? 'Informed by phone'
                  : 'Could not deliver'}
          </Badge>
        </li>
      )}
      {row.needsReply && (
        <li>
          <Badge tone="accent">Needs reply</Badge>
        </li>
      )}
      {row.replyCount > 0 && (
        <li>
          <span className={styles.small}>{plural(row.replyCount, 'reply', 'replies')}</span>
        </li>
      )}
    </ul>
  );
}

interface Props {
  schoolId: string;
  rows: NoteRowDto[];
  label: string;
  /** Always name the writer (the class list); otherwise only for notes the caller did not write. */
  showWriter?: boolean;
}

const dateOf = (r: NoteRowDto): string => formatDate(r.sentAt ?? r.createdAt);

/** One card per note; the whole card opens the note (b10). The status sits under the text on a phone and at the right from a wide container. */
export function NoteCards({ schoolId, rows, label, showWriter = false }: Props) {
  return (
    <ul className={styles.cards} aria-label={label}>
      {rows.map((r) => (
        <li key={r.id}>
          <Link className={styles.card} to={`/schools/${schoolId}/diary/notes/${r.id}`}>
            <span className={styles.cardMain}>
              <span
                className={styles.cardTitle}
              >{`${r.studentName} · ${r.divisionLabel}${r.roll !== null ? ` · Roll ${r.roll}` : ''}`}</span>
              <span className={styles.chipRow}>
                <Badge tone="accent">{CATEGORY_LABEL[r.category]}</Badge>
                <span className={styles.small}>{dateOf(r)}</span>
                {(showWriter || !r.mine) && (
                  <span className={styles.small}>{`Written by ${r.writer.name}`}</span>
                )}
              </span>
              <span className={styles.preview} lang={LANG_ATTR[r.language]}>
                {r.preview || (r.hasVoice ? 'Voice note' : '')}
              </span>
              {r.preview && r.hasVoice && <span className={styles.small}>Voice note attached</span>}
            </span>
            <span className={styles.cardSide}>
              <NoteStatusChips row={r} />
              {seenLine(r) && <span>{seenLine(r)}</span>}
              {r.lastReplyAt !== null && r.lastReplySide && (
                <span
                  className={styles.small}
                >{`Last reply from the ${r.lastReplySide === 'parent' ? 'parent' : 'teacher'}, ${formatDate(r.lastReplyAt)}`}</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
