import { Ban, Mic, NotebookText } from 'lucide-react';
import { useState } from 'react';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { ParentNoteRowDto } from '@/api/dto/diaryNotes';
import { useAcknowledgeNoteMutation, useGetParentNotesQuery } from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, EmptyState, useToast } from '@/components/ui';
import { CATEGORY_LABEL, LANG_ATTR } from '@/features/diary/parts/noteHelpers';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import styles from '../parentNotes.module.css';
import { ChildNotFound } from './ChildNotFound';
import { ACK_HELPER, isNewNote, listText, NOTES_EMPTY_TITLE, OPEN_TO_READ, repliesText, seenText, VOICE_NOTE, voiceLine } from './notesText';
import { notePath } from './paths';

/** The notes about one child, newest first, with Acknowledge on the new ones (b16). Opening the list never marks a note read; only the note page does. */
export function ChildNotes({ studentId }: { studentId: string }) {
  const [page, setPage] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const { data, isLoading, isFetching, error, refetch } = useGetParentNotesQuery({ studentId, page });

  if (error && isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND')) return <ChildNotFound />;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
      {data && (
        <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
          {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
          {problem && <Alert tone="danger">{problem}</Alert>}
          {data.items.length === 0 ? (
            <EmptyState icon={NotebookText} title={NOTES_EMPTY_TITLE}>
              {`When a teacher writes a note about ${data.childName}, it shows here.`}
            </EmptyState>
          ) : (
            <ul className={styles.list} aria-label="Notes">
              {data.items.map((n) => (
                <NoteCard key={n.id} note={n} onProblem={setProblem} onDone={() => void refetch()} />
              ))}
            </ul>
          )}
          {pages > 1 && (
            <nav className={styles.pager} aria-label="Pages">
              <Button variant="secondary" size="sm" disabled={page <= 1 || isFetching} onClick={() => setPage(page - 1)}>
                Newer
              </Button>
              <span className={styles.small}>{`Page ${data.page} of ${pages}`}</span>
              <Button variant="secondary" size="sm" disabled={page >= pages || isFetching} onClick={() => setPage(page + 1)}>
                Older
              </Button>
            </nav>
          )}
        </div>
      )}
    </QueryState>
  );
}

interface CardProps {
  note: ParentNoteRowDto;
  onProblem: (message: string | null) => void;
  /** The server said the note was already acknowledged: reload so the card matches. */
  onDone: () => void;
}

function NoteCard({ note, onProblem, onDone }: CardProps) {
  const toast = useToast();
  const [acknowledge, { isLoading }] = useAcknowledgeNoteMutation();
  const withdrawn = note.status === 'withdrawn';
  const isNew = isNewNote(note);
  const shown = note.text ? listText(note.text) : null;
  const seen = seenText(note);

  const ack = async () => {
    onProblem(null);
    try {
      const r = await acknowledge({ noteId: note.id }).unwrap();
      toast(r.message);
    } catch (e) {
      if (errorCode(e) === 'ALREADY_ACKNOWLEDGED') onDone();
      else onProblem(errorMessage(e));
    }
  };

  return (
    <li>
      <article className={cn(styles.card, isNew && styles.cardNew, withdrawn && styles.cardWithdrawn)}>
        <ul className={styles.tags} aria-label="Status">
          <li>
            <Badge tone="accent">{CATEGORY_LABEL[note.category]}</Badge>
          </li>
          {isNew && (
            <li>
              <Badge tone="warning">New</Badge>
            </li>
          )}
          {withdrawn && (
            <li>
              <Badge tone="neutral">Withdrawn</Badge>
            </li>
          )}
        </ul>
        <h3 className={styles.cardTitle}>{`${CATEGORY_LABEL[note.category]} note · ${formatDateTime(note.sentAt)}`}</h3>
        <p className={styles.meta}>{`From ${note.writerName}`}</p>
        {withdrawn ? (
          <p className={styles.withdrawnLine}>
            <Ban size={16} aria-hidden="true" />
            {note.withdrawnText ?? 'This note was withdrawn by the school'}
          </p>
        ) : (
          <>
            {shown && shown.text && (
              <p className={styles.text} lang={LANG_ATTR[note.language]}>
                {shown.text}
              </p>
            )}
            {shown?.cut && <p className={styles.small}>{OPEN_TO_READ}</p>}
            {note.voice && (
              <p className={styles.voice}>
                <span className={styles.voiceLine}>
                  <Mic size={16} aria-hidden="true" />
                  {voiceLine(note.voice)}
                </span>
                <span className={styles.small}>{VOICE_NOTE}</span>
              </p>
            )}
          </>
        )}
        {(seen || note.replyCount > 0) && <p className={styles.status}>{[seen, note.replyCount > 0 ? repliesText(note.replyCount) : ''].filter(Boolean).join(' · ')}</p>}
        <div className={styles.actions}>
          {isNew && !withdrawn && (
            <Button loading={isLoading} onClick={() => void ack()}>
              Acknowledge
              <span className="sr-only">{` the ${CATEGORY_LABEL[note.category]} note`}</span>
            </Button>
          )}
          <ButtonLink to={notePath(note.id)} variant="secondary">
            Open note
            <span className="sr-only">{` ${CATEGORY_LABEL[note.category]}, ${formatDateTime(note.sentAt)}`}</span>
          </ButtonLink>
        </div>
        {isNew && !withdrawn && <p className={styles.ackHelp}>{ACK_HELPER}</p>}
      </article>
    </li>
  );
}
