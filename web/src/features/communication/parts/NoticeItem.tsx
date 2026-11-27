import { AlertTriangle, Paperclip } from 'lucide-react';
import { useId } from 'react';
import type { NoticeRowDto } from '@/api/dto/communication';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDateTime, formatFileSize } from '@/lib/format';
import styles from './Notice.module.css';

interface Props {
  notice: NoticeRowDto;
  open: boolean;
  onToggle: () => void;
}

/** One staff notice: a heading button (unread dot and the word Unread, tags, sender, time) that opens the whole text and the attachments. */
export function NoticeItem({ notice: n, open, onToggle }: Props) {
  const bodyId = useId();
  return (
    <li className={cn(styles.item, n.unread && styles.itemUnread)}>
      <button type="button" className={styles.head} aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <span className={styles.titleRow}>
          {n.unread && (
            <>
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.unreadWord}>Unread</span>
            </>
          )}
          {n.emergency && (
            <Badge tone="danger">
              <AlertTriangle size={12} aria-hidden="true" /> Emergency
            </Badge>
          )}
          {n.tag && <Badge tone="warning">{n.tag}</Badge>}
          <span className={cn(styles.title, n.unread && styles.titleUnread)}>{n.title}</span>
        </span>
        <span className={styles.meta}>
          <span>{`${n.sender.name}, ${n.sender.role}`}</span>
          <span>{formatDateTime(n.at)}</span>
          <span>{n.number}</span>
        </span>
        {!open && <span className={styles.preview}>{n.body}</span>}
      </button>
      {open && (
        <div id={bodyId} className={styles.body}>
          <p className={styles.text}>{n.body}</p>
          {n.attachments.length > 0 && (
            <>
              <h3 className={styles.attachTitle}>Attachments</h3>
              <ul className={styles.files}>
                {n.attachments.map((a, i) => (
                  <li key={`${a.name}-${i}`} className={styles.file}>
                    <Paperclip size={16} aria-hidden="true" />
                    <span>{`${a.name}, ${formatFileSize(a.size)}`}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </li>
  );
}
