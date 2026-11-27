import { Link } from 'react-router-dom';
import type { ChatThreadRowDto } from '@/api/dto/chat';
import { Badge } from '@/components/ui';
import { CHAT_STATE_LABELS } from '@/domain/chat';
import { cn } from '@/lib/cn';
import { formatDate, formatTime } from '@/lib/format';
import { STATE_TONE } from '../chatStaffUi';
import { teacherChatPath } from '../chatUi';
import styles from '../chatStaff.module.css';

/** Today: the time; another day: "24 Oct". */
function whenText(at: number, now: number = Date.now()): string {
  return new Date(at).toDateString() === new Date(now).toDateString() ? formatTime(at) : formatDate(at).replace(/ \d{4}$/, '');
}

const nameOf = (r: ChatThreadRowDto): string => `${r.other.name}, ${r.other.roleLabel.toLowerCase()}, ${r.student.divisionLabel}`;

interface Props {
  rows: ChatThreadRowDto[];
  schoolId: string;
  /** The open thread, marked as the current row. */
  activeId: string;
  /** The filter and search kept in the address when a row is opened. */
  query: string;
}

/** One row per thread (the server sorts unread first, then the newest message): who, the child's class, the last words, the time, how many are new. */
export function TeacherChatList({ rows, schoolId, activeId, query }: Props) {
  return (
    <ul className={styles.threadList} aria-label="Your chats with parents">
      {rows.map((r) => (
        <li key={r.id}>
          <Link
            to={teacherChatPath(schoolId, r.id, query)}
            className={cn(styles.threadRow, r.id === activeId && styles.threadRowActive)}
            aria-current={r.id === activeId ? 'page' : undefined}
            aria-label={`${nameOf(r)}${r.unread > 0 ? `, ${r.unread} new ${r.unread === 1 ? 'message' : 'messages'}` : ''}`}
          >
            <span className={styles.rowTop}>
              <span className={cn(styles.strong, r.unread > 0 && styles.unreadName)}>{r.other.name}</span>
              {r.lastMessageAt !== null && <span className={styles.small}>{whenText(r.lastMessageAt)}</span>}
            </span>
            <span className={styles.small}>{`${r.other.roleLabel} · Class ${r.student.divisionLabel}`}</span>
            {r.lastPreview !== null ? <span className={styles.preview}>{`${r.lastMine ? 'You: ' : ''}${r.lastPreview}`}</span> : <span className={styles.small}>No message yet.</span>}
            {(r.unread > 0 || r.state !== 'open') && (
              <span className={styles.chips}>
                {r.unread > 0 && <Badge tone="accent">{`${r.unread} new`}</Badge>}
                {r.state !== 'open' && <Badge tone={STATE_TONE[r.state]}>{CHAT_STATE_LABELS[r.state]}</Badge>}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
