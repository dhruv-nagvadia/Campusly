import { Check } from 'lucide-react';
import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { ParentNoteDto } from '@/api/dto/diaryNotes';
import { useAcknowledgeNoteMutation } from '@/api/endpoints/diaryNotes';
import { Alert, Button, useToast } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import styles from '../parentNotes.module.css';
import { ACK_HELPER } from './notesText';

/** Who has read the note, the read line, and the one-tap Acknowledge (it cannot be undone). The server says whether the button is offered and why not. */
export function NoteAckBlock({ note, onReload }: { note: ParentNoteDto; onReload: () => void }) {
  const toast = useToast();
  const [acknowledge, { isLoading }] = useAcknowledgeNoteMutation();
  const [problem, setProblem] = useState<string | null>(null);

  const ack = async () => {
    setProblem(null);
    try {
      const r = await acknowledge({ noteId: note.id }).unwrap();
      toast(r.message);
    } catch (e) {
      if (errorCode(e) === 'ALREADY_ACKNOWLEDGED') onReload();
      else {
        setProblem(errorMessage(e));
        onReload();
      }
    }
  };

  const done = note.youAcknowledged;
  return (
    <section className={styles.section} aria-label="Acknowledge">
      <h2 className={styles.sectionTitle}>Have you read this note?</h2>
      {problem && <Alert tone="danger">{problem}</Alert>}
      {note.acknowledgements.length > 0 && (
        <ul className={styles.ackList}>
          {note.acknowledgements.map((a, i) => (
            <li key={`${a.name}-${a.at}-${i}`} className={styles.ackItem}>
              <Check size={16} className={styles.ackIcon} aria-hidden="true" />
              <span>{`${a.you ? 'You' : a.name} acknowledged this note, ${formatDateTime(a.at)}`}</span>
            </li>
          ))}
        </ul>
      )}
      {note.acknowledgements.length > 0 && <p className={styles.small}>{note.readLine}</p>}
      {note.canAcknowledge ? (
        <div className={styles.stack}>
          <div className={styles.actions}>
            <Button loading={isLoading} onClick={() => void ack()}>
              Acknowledge
            </Button>
          </div>
          <p className={styles.ackHelp}>{ACK_HELPER}</p>
        </div>
      ) : (
        <div className={styles.stack}>
          <div className={styles.actions}>
            <Button disabled iconLeft={done ? <Check size={16} aria-hidden="true" /> : undefined}>
              {done ? 'Acknowledged' : 'Acknowledge'}
            </Button>
          </div>
          {!done && note.acknowledgeReason && <p className={styles.ackHelp}>{note.acknowledgeReason}</p>}
        </div>
      )}
    </section>
  );
}
