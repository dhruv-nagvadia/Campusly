import { Check, CheckCheck, Clock, Flag, TriangleAlert } from 'lucide-react';
import type { ChatMessageDto } from '@/api/dto/chat';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/format';
import { CHAT_NOT_SENT, bubbleName, tickOf, type ChatTickInfo } from './chatThreadText';
import styles from './ChatThread.module.css';

/** The state of a message still on its way (or lost) on this device: shown as a bubble at once and replaced by the saved one. */
export type ChatPendingState = 'sending' | 'failed';

/** The tick of an own message: an icon and the state in words (never the icon alone). */
export function ChatThreadTick({ tick }: { tick: ChatTickInfo }) {
  const icon =
    tick.kind === 'read' ? (
      <CheckCheck size={14} aria-hidden="true" className={styles.tickRead} />
    ) : tick.kind === 'delivered' ? (
      <CheckCheck size={14} aria-hidden="true" />
    ) : tick.kind === 'sent' ? (
      <Check size={14} aria-hidden="true" />
    ) : tick.kind === 'sending' ? (
      <Clock size={14} aria-hidden="true" />
    ) : (
      <TriangleAlert size={14} aria-hidden="true" className={styles.tickFailed} />
    );
  return (
    <span className={cn(styles.tick, tick.kind === 'failed' && styles.tickFailed)}>
      {icon}
      <span>{tick.label}</span>
    </span>
  );
}

interface ChatThreadBubbleProps {
  message: ChatMessageDto;
  pending?: ChatPendingState;
  /** The Report control is offered (thread `can.report` and the message `canReport`). */
  canReport?: boolean;
  onReport?: (message: ChatMessageDto) => void;
  onResend?: () => void;
}

/**
 * One message. The caller's side is on the right with a tick state; the other side on the left. The text is plain text with line breaks kept (never
 * HTML). Marks: "Reported" (the caller's own report; the other side never sees a flag, CH17), the delivery time of a message held for quiet hours, and
 * "Not sent. Try again." with Resend for a message that did not reach the server.
 */
export function ChatThreadBubble({ message, pending, canReport, onReport, onResend }: ChatThreadBubbleProps) {
  const tick = message.mine ? tickOf(message, pending) : null;
  const held = message.mine && message.state === 'held' && !pending;
  return (
    <div
      className={cn(styles.bubble, message.mine ? styles.mine : styles.theirs, held && styles.held, pending === 'failed' && styles.failed)}
      role="group"
      aria-label={bubbleName(message, tick)}
    >
      <span className={styles.bubbleHead}>
        <span className={styles.bubbleName}>{message.senderName}</span>
        <span>{formatTime(message.sentAt)}</span>
      </span>
      <p className={styles.text}>{message.text}</p>
      <span className={styles.bubbleFoot}>
        {tick && <ChatThreadTick tick={tick} />}
        {tick?.detail && <span className={styles.heldLine}>{tick.detail}</span>}
        {message.reported && <Badge tone="warning">Reported</Badge>}
        {canReport && !message.reported && onReport && (
          <Button variant="ghost" size="sm" className={styles.reportButton} iconLeft={<Flag size={14} aria-hidden="true" />} onClick={() => onReport(message)}>
            Report
            <span className="sr-only">{` message from ${message.senderName}, ${formatTime(message.sentAt)}`}</span>
          </Button>
        )}
      </span>
      {pending === 'failed' && (
        <span className={styles.failedLine} role="alert">
          <span>{CHAT_NOT_SENT}</span>
          {onResend && (
            <Button variant="secondary" size="sm" className={styles.reportButton} onClick={onResend}>
              Resend
            </Button>
          )}
        </span>
      )}
    </div>
  );
}
