import { useState, type ReactNode } from 'react';
import { Alert, Button, Modal, TextArea } from '@/components/ui';
import { reasonProblem } from '../chatStaffUi';
import styles from '../chatStaff.module.css';

/** What a refused call tells the dialog: the sentence, and whether it belongs to the text box. */
export interface ReasonFailure {
  text: string;
  field: boolean;
}

interface Props {
  title: string;
  description: ReactNode;
  /** Label of the box: "Reason", "Note". */
  label: string;
  /** 0 = the text is optional. */
  min: number;
  max: number;
  /** Shown above the box when it is needed to know what the text is for. */
  helper?: string;
  /** Lines shown above the box (a fixed reason, a warning). */
  notice?: ReactNode;
  /** The box is not needed (an opening for a reported chat): the dialog only asks to confirm. */
  hideBox?: boolean;
  submitLabel: string;
  tone?: 'primary' | 'danger';
  /** Returns null when the call worked (the page closes the dialog), or why it did not. */
  onSubmit: (text: string) => Promise<ReasonFailure | null>;
  onClose: () => void;
}

/** One reason dialog for Open chat, Close chat, Reopen chat, Resolve and Download chat: the text is checked before sending; the server's answer is kept in the dialog. */
export function ChatReasonDialog({ title, description, label, min, max, helper, notice, hideBox, submitLabel, tone = 'primary', onSubmit, onClose }: Props) {
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReasonFailure | null>(null);

  const problem = hideBox ? null : reasonProblem(text, min, max);
  const shown = (tried ? problem : null) ?? (failure?.field ? failure.text : null) ?? undefined;
  const count = text.trim().length;

  const submit = async () => {
    setTried(true);
    setFailure(null);
    if (problem !== null) return;
    setBusy(true);
    try {
      const out = await onSubmit(text.trim());
      if (out) setFailure(out);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      size="md"
      title={title}
      description={description}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={tone} loading={busy} onClick={() => void submit()}>
            {submitLabel}
          </Button>
        </div>
      }
    >
      <div className={styles.dialogStack}>
        {notice}
        {failure && !failure.field && <Alert tone="danger">{failure.text}</Alert>}
        {!hideBox && (
          <TextArea
            label={label}
            required={min > 0}
            rows={3}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setFailure(null);
            }}
            disabled={busy}
            error={shown}
            helper={`${helper ? `${helper} ` : ''}${count} of ${max} characters.${min > 0 ? ` Write ${min} to ${max}.` : ''}`}
          />
        )}
      </div>
    </Modal>
  );
}
