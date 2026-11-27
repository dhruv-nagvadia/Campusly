import { Send } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Button, TextArea } from '@/components/ui';
import { cn } from '@/lib/cn';
import styles from './ChatThread.module.css';

interface ChatThreadComposerProps {
  /** The line under the box from the server: "Phone numbers are never shared." or the quiet-hours sentence. */
  hint: string;
  /** Parent side: "Teachers usually reply on school days between 08:00 and 16:00." */
  deskLine?: string | null;
  max: number;
  /** Messages this side may still send into this thread today. A line shows when it gets low. */
  leftToday: number;
  /**
   * Sends the text. Resolves with a sentence to show under the box when the message was refused (the text comes back into the box so it can be
   * edited), or null when it went (or is shown as "Not sent" with Resend in the list).
   */
  onSend: (text: string) => Promise<string | null>;
}

const LOW_LEFT = 5;
const n = (v: number): string => v.toLocaleString('en-IN');

/**
 * The message box: label "Message", a counter ("182 of 1,000"), Send (also Ctrl+Enter), the hint line and the reply hours. The text clears at once;
 * if the server refuses it, it is put back with the reason. Focus returns to the box after a send.
 */
export function ChatThreadComposer({ hint, deskLine, max, leftToday, onSend }: ChatThreadComposerProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const area = useRef<HTMLTextAreaElement>(null);
  const empty = text.trim().length === 0;
  const over = text.length > max;

  const submit = async () => {
    const value = text;
    setError(undefined);
    // The box clears at once (so a double click cannot send twice); a refused text comes back unless the person has started something new.
    setText('');
    const refused = await onSend(value);
    if (refused !== null) {
      setText((current) => (current === '' ? value : current));
      setError(refused);
    }
    area.current?.focus();
  };

  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void submit();
    }
  };

  return (
    <form
      noValidate
      className={styles.composer}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <TextArea
        ref={area}
        label="Message"
        value={text}
        rows={3}
        onChange={(e) => {
          setText(e.target.value);
          setError(undefined);
        }}
        onKeyDown={keys}
        error={error}
        helper={hint}
        autoComplete="off"
      />
      <div className={styles.composerFoot}>
        <p className={cn(styles.counter, over && styles.counterOver)} aria-live="off">
          {`${n(text.length)} of ${n(max)}`}
        </p>
        <Button type="submit" iconLeft={<Send size={16} aria-hidden="true" />} disabled={empty}>
          Send
        </Button>
      </div>
      {empty ? <p className={styles.small}>Write a message to send it.</p> : <p className={styles.small}>Ctrl+Enter also sends.</p>}
      {leftToday <= LOW_LEFT && <p className={styles.small}>{`You can send ${leftToday} more ${leftToday === 1 ? 'message' : 'messages'} in this chat today.`}</p>}
      {deskLine && <p className={styles.small}>{deskLine}</p>}
    </form>
  );
}
