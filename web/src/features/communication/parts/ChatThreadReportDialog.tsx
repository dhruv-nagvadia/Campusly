import { useState } from 'react';
import type { ChatMessageDto } from '@/api/dto/chat';
import { Alert, Button, Modal, TextArea } from '@/components/ui';
import { CHAT_REPORT_REASON_MAX } from '@/domain/chat';
import { formatTime } from '@/lib/format';
import styles from './ChatThread.module.css';

interface ChatThreadReportDialogProps {
  /** The message being reported; null closes the dialog. */
  message: ChatMessageDto | null;
  onClose: () => void;
  /** Sends the report. Resolves with a sentence when it failed, else null. */
  onConfirm: (message: ChatMessageDto, reason: string) => Promise<string | null>;
}

/** "Report this message?": an optional reason (0 to 200 characters). The person who wrote the message is never told (CH17). */
export function ChatThreadReportDialog({ message, onClose, onConfirm }: ChatThreadReportDialogProps) {
  if (!message) return null;
  return <Body key={message.id} message={message} onClose={onClose} onConfirm={onConfirm} />;
}

function Body({ message, onClose, onConfirm }: { message: ChatMessageDto; onClose: () => void; onConfirm: ChatThreadReportDialogProps['onConfirm'] }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const tooLong = reason.length > CHAT_REPORT_REASON_MAX;

  const confirm = async () => {
    if (tooLong) return;
    setBusy(true);
    setProblem(null);
    const failed = await onConfirm(message, reason.trim());
    setBusy(false);
    if (failed) setProblem(failed);
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      title="Report this message?"
      description="A school leader will look at this chat. The person who wrote the message is not told."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void confirm()} loading={busy} disabled={tooLong}>
            Report message
          </Button>
        </>
      }
    >
      <div className={styles.reportBody}>
        {problem && <Alert tone="danger">{problem}</Alert>}
        <p className={styles.reportQuote}>
          <span className={styles.small}>{`${message.senderName}, ${formatTime(message.sentAt)}`}</span>
          <span className={styles.quoteText}>{message.text}</span>
        </p>
        <TextArea
          label="Reason (optional)"
          value={reason}
          rows={3}
          onChange={(e) => setReason(e.target.value)}
          error={tooLong ? `Use at most ${CHAT_REPORT_REASON_MAX} characters.` : undefined}
          helper={`${reason.length} of ${CHAT_REPORT_REASON_MAX}`}
        />
      </div>
    </Modal>
  );
}
