import { FileQuestion, Mic } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { isApiError } from '@/api/dto/common';
import { useGetParentNoteQuery, useMarkNoteOpenedMutation } from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, ButtonLink, Card, EmptyState, PageHeader } from '@/components/ui';
import { CATEGORY_LABEL, LANG_ATTR } from '@/features/diary/parts/noteHelpers';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../parentNotes.module.css';
import { NoteAckBlock } from '../parts/NoteAckBlock';
import { NoteReplyBox } from '../parts/NoteReplyBox';
import { NoteThread } from '../parts/NoteThread';
import { isNewNote, NOTE_NOT_FOUND, VOICE_NOTE, voiceLine } from '../parts/notesText';
import { DIARY_PATH, NOTES_PATH, notesChildPath } from '../parts/paths';

const BACK = 'Back to Notes';

/** Flow 14b-II, screen b17: one note in full with Acknowledge, "Seen by", the reply thread and the reply box. Opening a Sent note records it as opened, once. */
export function ParentNotePage() {
  const { noteId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetParentNoteQuery({ noteId });
  const [markOpened] = useMarkNoteOpenedMutation();
  const openedFor = useRef<string | null>(null);
  useDocumentTitle('Note');

  // One "opened" call per opening: a GET never writes (D3). It waits until the note has loaded, so a not-found id never calls it.
  const sent = data?.status === 'sent';
  useEffect(() => {
    if (!sent || openedFor.current === noteId) return;
    openedFor.current = noteId;
    void markOpened({ noteId })
      .unwrap()
      .catch(() => undefined);
  }, [sent, noteId, markOpened]);

  if (error && isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND')) {
    return (
      <div className={styles.page}>
        <PageHeader title="Note" />
        <EmptyState
          icon={FileQuestion}
          title={NOTE_NOT_FOUND}
          actions={
            <ButtonLink to={NOTES_PATH} replace>
              {BACK}
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const backTo = data ? notesChildPath(data.studentId) : NOTES_PATH;
  const withdrawn = data?.status === 'withdrawn';

  return (
    <div className={styles.page}>
      <PageHeader title="Note" breadcrumb={[{ label: 'Diary', to: DIARY_PATH }, { label: 'Notes', to: backTo }, { label: data ? CATEGORY_LABEL[data.category] : 'Note' }]} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={styles.stack}>
            <Card>
              <div className={styles.stack}>
                <ul className={styles.tags} aria-label="Status">
                  <li>
                    <Badge tone="accent">{CATEGORY_LABEL[data.category]}</Badge>
                  </li>
                  {isNewNote(data) && (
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
                <p className={styles.meta}>{`From ${data.writerName} · ${formatDateTime(data.sentAt)}`}</p>
                <p className={styles.meta}>{`${data.studentName} · Class ${data.divisionLabel}`}</p>
                {withdrawn ? (
                  <Alert tone="warning" title={data.withdrawnText ?? 'This note was withdrawn by the school'} />
                ) : (
                  <>
                    {data.text && (
                      <p className={styles.text} lang={LANG_ATTR[data.language]}>
                        {data.text}
                      </p>
                    )}
                    {data.voice && (
                      <p className={styles.voice}>
                        <span className={styles.voiceLine}>
                          <Mic size={16} aria-hidden="true" />
                          {voiceLine(data.voice)}
                        </span>
                        <span className={styles.small}>{VOICE_NOTE}</span>
                      </p>
                    )}
                  </>
                )}
              </div>
            </Card>

            {!withdrawn && <NoteAckBlock note={data} onReload={() => void refetch()} />}

            <section className={styles.section} aria-label="Messages">
              <h2 className={styles.sectionTitle}>Messages with the teacher</h2>
              <NoteThread thread={data.thread} />
              <NoteReplyBox key={data.id} note={data} onReload={() => void refetch()} />
            </section>

            <div className={styles.footer}>
              <ButtonLink to={backTo} variant="secondary">
                {BACK}
              </ButtonLink>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
