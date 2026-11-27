import type { Ref } from 'react';
import type { ChatMessageDto } from '@/api/dto/chat';
import { groupByDay } from './chatThreadText';
import { ChatThreadBubble, type ChatPendingState } from './ChatThreadBubble';
import styles from './ChatThread.module.css';

/** A message in the list: the saved one, or one on its way on this device (`requestId` is what a resend sends again). */
export interface ChatThreadEntry {
  message: ChatMessageDto;
  pending?: ChatPendingState;
  requestId?: string;
}

interface ChatThreadMessagesProps {
  entries: ChatThreadEntry[];
  /** "Messages with Isha Menon" */
  label: string;
  canReport: boolean;
  onReport: (message: ChatMessageDto) => void;
  onResend: (requestId: string) => void;
  /** The empty element after the last message, for scroll-to-latest. */
  endRef?: Ref<HTMLDivElement>;
}

/** Oldest first, grouped by day with a date heading. A `log` region, so a new message is announced politely. */
export function ChatThreadMessages({ entries, label, canReport, onReport, onResend, endRef }: ChatThreadMessagesProps) {
  const groups = groupByDay(entries, (e) => e.message.sentAt);
  return (
    <div className={styles.log} role="log" aria-live="polite" aria-label={label}>
      {groups.map((g) => (
        <section key={g.key} className={styles.day} aria-label={g.label}>
          <h3 className={styles.dayHeading}>
            <span>{g.label}</span>
          </h3>
          <ul className={styles.messages}>
            {g.items.map((e) => (
              <li key={e.requestId && e.pending ? e.requestId : e.message.id} className={styles.messageItem}>
                <ChatThreadBubble
                  message={e.message}
                  {...(e.pending ? { pending: e.pending } : {})}
                  canReport={canReport && e.message.canReport}
                  onReport={onReport}
                  {...(e.requestId ? { onResend: () => onResend(e.requestId as string) } : {})}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div ref={endRef} className={styles.end} aria-hidden="true" />
    </div>
  );
}
