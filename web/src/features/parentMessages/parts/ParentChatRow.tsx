import { Link } from 'react-router-dom';
import type { ChatThreadRowDto } from '@/api/dto/chat';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/cn';
import { parentChatPath } from '../../communication/chatUi';
import styles from '../parentChat.module.css';
import { childLine, previewOf, rowLabel, rowTime, stateTag } from './parentChatText';

interface ParentChatRowProps {
  row: ChatThreadRowDto;
  /** The row of the thread open on the right (from 1024). */
  active: boolean;
  /** The list's own address parts (`child`, `filter`, `q`), kept when a thread opens so Back returns to the same list. */
  query: string;
}

/** One chat of the list: teacher and role, the child, the last message, the time, the unread count and the Closed or Read only tag. */
export function ParentChatRow({ row, active, query }: ParentChatRowProps) {
  const tag = stateTag(row.state);
  return (
    <li>
      <Link
        to={parentChatPath(row.id, query)}
        className={cn(styles.row, row.unread > 0 && styles.rowUnread, active && styles.rowActive)}
        aria-label={rowLabel(row)}
        {...(active ? { 'aria-current': 'page' as const } : {})}
      >
        <span className={styles.rowTop}>
          <span className={styles.rowName}>{row.other.name}</span>
          <span className={styles.rowTime}>{rowTime(row.lastMessageAt)}</span>
        </span>
        <span className={styles.rowMeta}>{`${row.other.roleLabel} · ${childLine(row)}`}</span>
        <span className={styles.rowPreview}>
          <span className={cn(styles.previewText, row.unread > 0 && styles.previewUnread)}>{previewOf(row)}</span>
          {row.unread > 0 && (
            <span className={styles.unread} aria-hidden="true">
              {row.unread}
            </span>
          )}
        </span>
        {(tag || row.awayText) && (
          <span className={styles.rowTags}>
            {tag && <Badge tone="neutral">{tag}</Badge>}
            {row.awayText && <span className={styles.small}>{row.awayText}</span>}
          </span>
        )}
      </Link>
    </li>
  );
}
