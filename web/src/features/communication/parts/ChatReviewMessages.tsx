import { Flag } from 'lucide-react';
import type { ChatAccessEntryDto, ChatReviewMessageDto } from '@/api/dto/chat';
import { Badge, Button } from '@/components/ui';
import { formatTime } from '@/lib/format';
import { dayHeading, stamp } from '../chatStaffUi';
import styles from '../chatStaff.module.css';

const SIDE_WORD = { parent: 'Parent', teacher: 'Teacher' } as const;
const ACTION_WORD: Record<ChatAccessEntryDto['action'], string> = { opened: 'Opened', closed: 'Closed', reopened: 'Reopened', exported: 'Downloaded', resolved: 'Resolved a report' };

interface MessageProps {
  message: ChatReviewMessageDto;
  /** Resolve is offered only when the server allows it for this thread. */
  canResolve: boolean;
  busy: boolean;
  onResolve: (m: ChatReviewMessageDto) => void;
}

/** One message as a leader reads it. The reported mark is words and an icon; a held message says when it reaches the other side. */
function ReviewMessage({ message: m, canResolve, busy, onResolve }: MessageProps) {
  const report = m.report;
  const open = report !== null && !report.resolved;
  return (
    <li className={styles.reviewMessage} data-side={m.side}>
      <div className={styles.messageHead}>
        <strong className={styles.who}>{m.senderName}</strong>
        <Badge tone={m.side === 'parent' ? 'info' : 'neutral'}>{SIDE_WORD[m.side]}</Badge>
        <span className={styles.small}>{stamp(m.sentAt)}</span>
        {m.state === 'held' && <Badge tone="warning">{m.heldUntil !== null ? `Held until ${formatTime(m.heldUntil)}` : 'Held'}</Badge>}
      </div>
      <p className={styles.messageText}>{m.text}</p>
      {report && (
        <div className={open ? styles.reportOpen : styles.reportDone}>
          <p className={styles.reportLine}>
            <Flag size={14} aria-hidden="true" />
            <span>
              <strong>Reported</strong>
              {` by ${report.by}, ${stamp(report.at)}`}
              {report.reason !== '' ? `: ${report.reason}` : '. No reason was given.'}
            </span>
          </p>
          {report.resolved ? (
            <p className={styles.small}>
              {`Resolved by ${report.resolvedBy ?? 'a leader'}${report.resolvedAt !== null ? `, ${stamp(report.resolvedAt)}` : ''}${report.resolvedNote ? `. Note: ${report.resolvedNote}` : '.'}`}
            </p>
          ) : (
            canResolve && (
              <div>
                <Button size="sm" variant="secondary" disabled={busy} aria-label={`Resolve the report on the message of ${m.senderName}`} onClick={() => onResolve(m)}>
                  Resolve
                </Button>
              </div>
            )
          )}
        </div>
      )}
    </li>
  );
}

interface ListProps {
  messages: ChatReviewMessageDto[];
  canResolve: boolean;
  busy: boolean;
  onResolve: (m: ChatReviewMessageDto) => void;
}

/** Oldest first, with a heading for each day. */
export function ChatReviewMessages({ messages, canResolve, busy, onResolve }: ListProps) {
  const groups: { heading: string; items: ChatReviewMessageDto[] }[] = [];
  for (const m of messages) {
    const heading = dayHeading(m.sentAt);
    const last = groups[groups.length - 1];
    if (last && last.heading === heading) last.items.push(m);
    else groups.push({ heading, items: [m] });
  }
  return (
    <div className={styles.stack}>
      {groups.map((g) => (
        <section key={g.heading + g.items[0]?.id} aria-label={g.heading} className={styles.dayGroup}>
          <h4 className={styles.dayHeading}>{g.heading}</h4>
          <ul className={styles.reviewList}>
            {g.items.map((m) => (
              <ReviewMessage key={m.id} message={m} canResolve={canResolve} busy={busy} onResolve={onResolve} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Who has opened a chat or done something to it: name, role, time, reason. */
export function ChatAccessList({ entries, label }: { entries: ChatAccessEntryDto[]; label: string }) {
  return (
    <ul className={styles.accessList} aria-label={label}>
      {entries.map((e) => (
        <li key={e.id} className={styles.accessRow}>
          <strong>{`${e.person.name} (${e.person.roleLabel})`}</strong>
          <span className={styles.small}>{`${ACTION_WORD[e.action]}, ${stamp(e.at)}`}</span>
          <span className={styles.small}>{`Reason: ${e.reason}`}</span>
        </li>
      ))}
    </ul>
  );
}
