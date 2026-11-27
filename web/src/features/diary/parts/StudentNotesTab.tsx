import { Lock, Mic, NotebookText } from 'lucide-react';
import { useState } from 'react';
import type { StudentNoteDto, StudentNotesDto } from '@/api/dto/diaryNotes';
import { useGetStudentNotesQuery } from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Card, EmptyState, Select } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime } from '@/lib/format';
import styles from '../noteExtras.module.css';
import { voiceText } from './noteExtraHelpers';
import { CATEGORY_LABEL, LANG_ATTR, plural, seenLine, STATUS_LABEL } from './noteHelpers';

const CLOSED_LINE = 'This year is closed. Notes are read only.';

/**
 * Flow 14b-II, screen b18: the Notes tab of the student page. The year's notes with their replies and whether a parent has seen them,
 * the behaviour points for the staff who may see them, and earlier years read only. A role that may not read notes gets the hidden card
 * (the server sends no note data to it).
 */
export function StudentNotesTab({ schoolId, studentId, studentName }: { schoolId: string; studentId: string; studentName: string }) {
  const [yearId, setYearId] = useState<string | undefined>(undefined);
  const { data, isLoading, isFetching, error, refetch } = useGetStudentNotesQuery({ schoolId, studentId, ...(yearId ? { yearId } : {}) });

  return (
    <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={6}>
      {data &&
        (data.visible ? (
          <NotesBody data={data} studentName={studentName} fetching={isFetching} selectedYear={yearId ?? data.yearId} onYear={setYearId} />
        ) : (
          <Card title="Notes">
            <EmptyState icon={Lock} title={data.hiddenText ?? 'Notes are visible to the class teacher, coordinators and the office.'} />
          </Card>
        ))}
    </QueryState>
  );
}

interface BodyProps {
  data: StudentNotesDto;
  studentName: string;
  fetching: boolean;
  /** The year the user picked; the list below still shows the previous one until the new one arrives. */
  selectedYear: string;
  onYear: (yearId: string) => void;
}

function NotesBody({ data, studentName, fetching, selectedYear, onYear }: BodyProps) {
  return (
    <div className={cn(styles.stack, fetching && styles.busy)} aria-busy={fetching}>
      {data.years.length > 1 && (
        <div className={styles.yearRow}>
          <Select
            label="Academic year"
            value={selectedYear}
            onChange={(e) => onYear(e.target.value)}
            disabled={fetching}
            options={data.years.map((y) => ({ value: y.id, label: `${y.name}${y.current ? ' (current)' : ''}` }))}
          />
        </div>
      )}
      {data.closed && <Alert tone="info">{data.readOnlyReason ?? CLOSED_LINE}</Alert>}
      {!data.closed && data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      <div className={styles.summary}>
        <p className={styles.summaryMain}>{`${plural(data.count, 'note', 'notes')} ${data.closed ? `in ${data.yearName}` : 'this year'}`}</p>
        {data.byCategory.some((c) => c.count > 0) && (
          <ul className={styles.tags} aria-label="Notes by category">
            {data.byCategory
              .filter((c) => c.count > 0)
              .map((c) => (
                <li key={c.category}>
                  <Badge tone="neutral">{`${CATEGORY_LABEL[c.category]} ${c.count}`}</Badge>
                </li>
              ))}
          </ul>
        )}
        {data.behaviourPoints !== null && (
          <>
            <p className={styles.muted}>{`Behaviour points ${data.closed ? `in ${data.yearName}` : 'this year'}: ${data.behaviourPoints > 0 ? '+' : ''}${data.behaviourPoints}`}</p>
            <p className={styles.small}>Points are for staff only.</p>
          </>
        )}
      </div>

      {data.items.length === 0 ? (
        <EmptyState icon={NotebookText} title={data.closed ? `No notes in ${data.yearName}.` : 'No notes this year.'}>
          {`Notes written about ${studentName} appear here.`}
        </EmptyState>
      ) : (
        <ul className={styles.plain} aria-label="Notes">
          {data.items.map((n) => (
            <NoteItem key={n.id} note={n} yearTag={data.closed ? data.yearName : null} />
          ))}
        </ul>
      )}
    </div>
  );
}

function NoteItem({ note, yearTag }: { note: StudentNoteDto; yearTag: string | null }) {
  const seen = seenLine({ status: note.status, seen: note.seen, seenBy: note.seenBy, seenAt: note.seenAt, daysSinceSent: null });
  return (
    <li>
      <article className={styles.note}>
        <ul className={styles.tags} aria-label="Status">
          <li>
            <Badge tone="accent">{CATEGORY_LABEL[note.category]}</Badge>
          </li>
          {note.status !== 'sent' && (
            <li>
              <Badge tone={note.status === 'withdrawn' ? 'neutral' : note.status === 'returned' ? 'danger' : 'warning'}>{note.status === 'awaiting' && note.requestNo ? `${STATUS_LABEL.awaiting} · ${note.requestNo}` : STATUS_LABEL[note.status]}</Badge>
            </li>
          )}
          {yearTag && (
            <li>
              <Badge tone="info">{yearTag}</Badge>
            </li>
          )}
        </ul>
        <h3 className={styles.noteTitle}>{`${CATEGORY_LABEL[note.category]} note · ${formatDate(note.sentAt ?? note.createdAt)}`}</h3>
        <p className={styles.small}>{`Written by ${note.writer.name}`}</p>
        {note.text && (
          <p className={styles.noteText} lang={LANG_ATTR[note.language]}>
            {note.text}
          </p>
        )}
        {note.voice && (
          <p className={styles.voice}>
            <Mic size={16} aria-hidden="true" />
            {voiceText(note.voice)}
          </p>
        )}
        {seen && <p className={styles.muted}>{seen}</p>}
        {note.status === 'withdrawn' && <p className={styles.muted}>{`Withdrawn${note.withdrawnBy ? ` by ${note.withdrawnBy}` : ''}${note.withdrawnReason ? `: ${note.withdrawnReason}` : ''}`}</p>}
        {note.replies.length > 0 && (
          <ul className={styles.replies} aria-label={plural(note.replies.length, 'reply', 'replies')}>
            {note.replies.map((r) => (
              <li key={r.id} className={styles.reply}>
                <span className={styles.replyHead}>{`${r.name} (${r.side === 'parent' ? 'parent' : 'teacher'}) · ${formatDateTime(r.sentAt)}`}</span>
                <span className={styles.noteText}>{r.text}</span>
              </li>
            ))}
          </ul>
        )}
      </article>
    </li>
  );
}
