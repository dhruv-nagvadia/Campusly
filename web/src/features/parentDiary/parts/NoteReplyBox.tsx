import { useRef, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ParentNoteDto } from '@/api/dto/diaryNotes';
import { useReplyToTeacherMutation } from '@/api/endpoints/diaryNotes';
import { Alert, Button, TextArea, useToast } from '@/components/ui';
import { id as newId } from '@/lib/ids';
import styles from '../parentNotes.module.css';
import { checkReply } from './notesText';

const TODAY_USED = 'You have sent the most replies allowed on this note today. Try again tomorrow.';
const RELOAD_CODES: readonly string[] = ['NOTE_NOT_REPLYABLE', 'YEAR_CLOSED', 'RATE_LIMIT'];

/** "Reply to the teacher" (b17): the box with its limits, or the reason there is no box. A reply also tells the teacher the note was read. */
export function NoteReplyBox({ note, onReload }: { note: ParentNoteDto; onReload: () => void }) {
  const toast = useToast();
  const [reply, { isLoading }] = useReplyToTeacherMutation();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | null>(null);
  const requestId = useRef(newId('rep'));

  if (!note.canReply) return note.replyReason ? <p className={styles.muted}>{note.replyReason}</p> : null;

  const noneLeft = note.repliesLeftToday <= 0;
  const helper = `Up to ${note.replyMax.toLocaleString('en-IN')} characters.${note.youAcknowledged ? '' : ' Sending a reply also tells the teacher you have read the note.'}`;

  const submit = async () => {
    setProblem(null);
    const bad = checkReply(text, note.replyMax);
    if (bad) {
      setError(bad);
      return;
    }
    setError(undefined);
    try {
      const res = await reply({ noteId: note.id, body: { text: text.trim(), clientRequestId: requestId.current } }).unwrap();
      requestId.current = newId('rep');
      setText('');
      toast(res.message);
    } catch (e) {
      // A lost connection keeps the id, so a repeat cannot send twice; an answer from the server is final for this try.
      if (!isApiError(e)) {
        setProblem(errorMessage(e));
        return;
      }
      requestId.current = newId('rep');
      if (e.data.fields?.text) setError(e.data.fields.text);
      else setProblem(e.data.message);
      if (RELOAD_CODES.includes(e.data.code)) onReload();
    }
  };

  return (
    <form
      noValidate
      className={styles.reply}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {problem && <Alert tone="danger">{problem}</Alert>}
      <TextArea
        label="Reply to the teacher"
        value={text}
        rows={4}
        onChange={(e) => {
          setText(e.target.value);
          setError(undefined);
        }}
        disabled={noneLeft || isLoading}
        error={error}
        helper={noneLeft ? TODAY_USED : helper}
        autoComplete="off"
      />
      <p className={styles.small}>{`${text.length.toLocaleString('en-IN')} of ${note.replyMax.toLocaleString('en-IN')} characters`}</p>
      {!noneLeft && <p className={styles.small}>{`You can send ${note.repliesLeftToday} more ${note.repliesLeftToday === 1 ? 'reply' : 'replies'} on this note today.`}</p>}
      {note.quietHoursLine && <p className={styles.small}>{note.quietHoursLine}</p>}
      <div className={styles.replyButtons}>
        <Button type="submit" loading={isLoading} disabled={noneLeft}>
          Send reply
        </Button>
      </div>
    </form>
  );
}
