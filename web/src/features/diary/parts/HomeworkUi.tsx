import { FileText, Link2, Mic } from 'lucide-react';
import type { HomeworkAttachmentDto, HomeworkRowDto, SubmissionStatus } from '@/api/dto/diary';
import { Badge, Button, type BadgeTone } from '@/components/ui';
import { IST_MS } from '@/domain/communication';
import { dayMonth, dueStateOf } from '@/domain/diary';
import { formatDateTime, formatFileSize } from '@/lib/format';
import styles from '../diary.module.css';

/** "20 Oct 2026" from a yyyy-mm-dd date (no time zone shift). */
export const fullDate = (date: string): string => `${dayMonth(date)} ${date.slice(0, 4)}`;

/** "20 Oct 2026, 2:30 pm" from epoch milliseconds. */
export const whenText = (at: number): string => formatDateTime(at);

/** "Page 2 of 5" needs the number of pages. */
export const pageCount = (total: number, pageSize: number): number =>
  Math.max(1, Math.ceil(total / Math.max(1, pageSize)));

export const SUBMISSION_LABEL: Record<SubmissionStatus, string> = {
  submitted: 'Submitted',
  reviewed: 'Reviewed',
  redo: 'Redo asked',
};
export const SUBMISSION_TONE: Record<SubmissionStatus, BadgeTone> = {
  submitted: 'info',
  reviewed: 'success',
  redo: 'warning',
};

/** Type, Edited, Withdrawn and how it is done, as text chips (never colour alone). */
export function HomeworkChips({
  row,
  detail = false,
}: {
  row: Pick<
    HomeworkRowDto,
    'type' | 'status' | 'edited' | 'editedAt' | 'online' | 'attachmentCount'
  >;
  detail?: boolean;
}) {
  return (
    <ul className={styles.chips} aria-label="Status">
      {row.type === 'classwork' && (
        <li>
          <Badge tone="accent">Classwork</Badge>
        </li>
      )}
      {row.status === 'withdrawn' && (
        <li>
          <Badge tone="neutral">Withdrawn</Badge>
        </li>
      )}
      {row.edited && (
        <li>
          <Badge tone="info">
            {row.editedAt ? `Edited ${formatDateTime(row.editedAt)}` : 'Edited'}
          </Badge>
        </li>
      )}
      {detail && row.type === 'homework' && (
        <li>
          <Badge tone={row.online ? 'success' : 'neutral'}>
            {row.online ? 'Online' : 'In notebook'}
          </Badge>
        </li>
      )}
      {detail && row.attachmentCount > 0 && (
        <li>
          <Badge tone="neutral">{`${row.attachmentCount} ${row.attachmentCount === 1 ? 'file' : 'files'}`}</Badge>
        </li>
      )}
    </ul>
  );
}

/** "Due 24 Oct 2026" for homework, "Taught 20 Oct 2026" for classwork. */
export const dueText = (row: Pick<HomeworkRowDto, 'type' | 'dueDate' | 'taughtOn'>): string =>
  row.type === 'classwork'
    ? row.taughtOn
      ? `Taught ${fullDate(row.taughtOn)}`
      : 'Classwork'
    : row.dueDate
      ? `Due ${fullDate(row.dueDate)}`
      : '-';

/** "Seen by 82%" (a dash when nobody could see it). */
export const seenText = (percent: number | null): string =>
  percent === null ? 'Seen by -' : `Seen by ${percent}%`;

/** "Seen by 82% · 24/38 submitted · 6 to review · 2 late · 1 redo" for online homework (zero parts after the first are left out), "Seen by 82% · In notebook" for notebook homework, "Seen by 82%" for classwork. */
export function figuresText(
  row: Pick<
    HomeworkRowDto,
    'type' | 'online' | 'seenPercent' | 'submitted' | 'students' | 'toReview' | 'late' | 'redo'
  >,
): string {
  const parts = [seenText(row.seenPercent)];
  if (row.type === 'homework') {
    if (row.online) {
      parts.push(`${row.submitted}/${row.students} submitted`);
      if (row.toReview > 0) parts.push(`${row.toReview} to review`);
      if (row.late > 0) parts.push(`${row.late} late`);
      if (row.redo > 0) parts.push(`${row.redo} redo`);
    } else parts.push('In notebook');
  }
  return parts.join(' · ');
}

/** Today in India as yyyy-mm-dd (the day the server counts "due" from). */
export const istToday = (now: number = Date.now()): string =>
  new Date(now + IST_MS).toISOString().slice(0, 10);

/** The due line of a homework card: "Due 14 Oct" (amber while it is still to come), "Due today", "Was due 14 Oct"; classwork "Taught on 14 Oct". */
export function DueChip({
  row,
  today,
}: {
  row: Pick<HomeworkRowDto, 'type' | 'dueDate' | 'taughtOn'>;
  today: string;
}) {
  if (row.type === 'classwork')
    return (
      <span className={styles.small}>
        {row.taughtOn ? `Taught on ${dayMonth(row.taughtOn)}` : 'Classwork'}
      </span>
    );
  if (!row.dueDate) return null;
  const state = dueStateOf(row.dueDate, today);
  if (state === 'past') return <Badge tone="neutral">{`Was due ${dayMonth(row.dueDate)}`}</Badge>;
  return (
    <Badge tone="warning">{state === 'today' ? 'Due today' : `Due ${dayMonth(row.dueDate)}`}</Badge>
  );
}

/** The "Previous page" and "Next page" row under a list. */
export function HomeworkPager({
  page,
  pages,
  total,
  noun,
  onPage,
  previous = 'Previous page',
  next = 'Next page',
}: {
  page: number;
  pages: number;
  total: number;
  noun: string;
  onPage: (page: number) => void;
  previous?: string;
  next?: string;
}) {
  if (total === 0) return null;
  return (
    <nav className={styles.pager} aria-label="Pages">
      <span className={styles.small}>{`Page ${page} of ${pages} · ${total} ${noun}`}</span>
      <span className={styles.pagerButtons}>
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {previous}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          {next}
        </Button>
      </span>
    </nav>
  );
}

/** "1 min 20 s" from seconds. */
export const lengthText = (sec: number): string =>
  sec >= 60 ? `${Math.floor(sec / 60)} min${sec % 60 ? ` ${sec % 60} s` : ''}` : `${sec} s`;

/** The attachments of a homework as a read-only list: name and size, a voice note with its length, a link with its address. */
export function AttachmentList({
  files,
  label = 'Attachments',
}: {
  files: HomeworkAttachmentDto[];
  label?: string;
}) {
  if (files.length === 0) return null;
  return (
    <ul className={styles.files} aria-label={label}>
      {files.map((a, i) => (
        <li key={`${a.name}-${i}`} className={styles.file}>
          {a.kind === 'link' ? (
            <Link2 size={16} aria-hidden="true" />
          ) : a.kind === 'voice' ? (
            <Mic size={16} aria-hidden="true" />
          ) : (
            <FileText size={16} aria-hidden="true" />
          )}
          <span className={styles.fileName}>{a.kind === 'link' ? (a.url ?? a.name) : a.name}</span>
          <span className={styles.small}>
            {a.kind === 'link'
              ? 'Link'
              : a.kind === 'voice'
                ? `Voice note, ${lengthText(a.durationSec ?? 0)}`
                : formatFileSize(a.size)}
          </span>
        </li>
      ))}
    </ul>
  );
}
