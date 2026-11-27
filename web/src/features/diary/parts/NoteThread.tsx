import { useRef, useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { NoteDetailDto } from '@/api/dto/diaryNotes';
import { useReplyToParentMutation } from '@/api/endpoints/diaryNotes';
import { Alert, Badge, Button, Card, TextArea, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { id as newId } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import { LANG_ATTR, REPLY_MAX } from './noteHelpers';
import styles from './note.module.css';

interface Props {
  schoolId: string;
  note: NoteDetailDto;
  /** Called when the server says the note cannot be replied to any more, so the page shows the new state. */
  onStale: () => void;
}

/** The conversation between one family and the writer (names only, no phone number), and the "Reply to the parent" box (PV6). */
export function NoteThread({ schoolId, note, onStale }: Props) {
  const toast = useToast();
  const [reply, { isLoading }] = useReplyToParentMutation();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const requestId = useRef(newId('req'));

  const send = async () => {
    if (isLoading) return;
    setFormError(null);
    const t = text.trim();
    const problem = !t
      ? 'Write a reply'
      : t.length > REPLY_MAX
        ? `Use at most ${REPLY_MAX} characters.`
        : null;
    setError(problem ?? undefined);
    if (problem) return;
    try {
      const r = await reply({
        schoolId,
        noteId: note.id,
        body: { text: t, clientRequestId: requestId.current },
      }).unwrap();
      toast(r.message || 'Reply sent');
      setText('');
      requestId.current = newId('req');
    } catch (e) {
      requestId.current = newId('req');
      const fields = serverFields(e);
      if (fields?.text) setError(fields.text);
      else {
        setFormError(errorMessage(e));
        const code = errorCode(e);
        if (code === 'NOTE_NOT_REPLYABLE' || code === 'YEAR_CLOSED' || code === 'NOT_ALLOWED')
          onStale();
      }
    }
  };

  return (
    <Card title="Conversation">
      <div className={styles.stack}>
        {note.thread.length === 0 ? (
          <p className={styles.small}>No replies yet.</p>
        ) : (
          <ol className={styles.thread} aria-label="Conversation">
            {note.thread.map((r) => (
              <li
                key={r.id}
                className={cn(styles.bubble, r.side === 'teacher' && styles.bubbleTeacher)}
              >
                <span className={styles.bubbleHead}>
                  <strong>{r.name}</strong>
                  <Badge tone={r.side === 'teacher' ? 'accent' : 'neutral'}>
                    {r.side === 'teacher' ? 'Teacher' : 'Parent'}
                  </Badge>
                  <span>{formatDateTime(r.sentAt)}</span>
                  {r.heldForQuietHours && <span>Held until the quiet hours end</span>}
                </span>
                <p className={styles.text} lang={LANG_ATTR[note.language]}>
                  {r.text}
                </p>
              </li>
            ))}
          </ol>
        )}
        {formError && <Alert tone="danger">{formError}</Alert>}
        {note.can.reply ? (
          <div className={styles.stack}>
            <TextArea
              label="Reply to the parent"
              rows={3}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(undefined);
              }}
              error={error}
              helper={`${text.trim().length} of ${REPLY_MAX}. The parent is told in the app. No phone numbers are shared.`}
              disabled={isLoading}
            />
            <div>
              <Button loading={isLoading} onClick={() => void send()}>
                Send reply
              </Button>
            </div>
          </div>
        ) : (
          note.replyReason && <p className={styles.reasonLine}>{note.replyReason}</p>
        )}
      </div>
    </Card>
  );
}
