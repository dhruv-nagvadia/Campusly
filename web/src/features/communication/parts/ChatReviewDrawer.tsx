import { Download, Lock, RotateCw } from 'lucide-react';
import type { ChatReviewDto, ChatReviewMessageDto } from '@/api/dto/chat';
import { Alert, Badge, Button, Drawer } from '@/components/ui';
import { CHAT_REVIEW_MAX_MESSAGES, CHAT_STATE_LABELS } from '@/domain/chat';
import { STATE_TONE, stamp } from '../chatStaffUi';
import { ChatAccessList, ChatReviewMessages } from './ChatReviewMessages';
import styles from '../chatStaff.module.css';

interface Props {
  review: ChatReviewDto;
  /** The Download control is drawn at all (the Principal only; hidden for roles that can never use it). */
  showDownload: boolean;
  /** A dialog is open on top: Escape and the scrim close the dialog, not this panel. */
  locked: boolean;
  /** The answer of the last write tried here, shown above the messages. */
  notice: { tone: 'success' | 'danger'; text: string } | null;
  onClose: () => void;
  onCloseChat: () => void;
  onReopen: () => void;
  onDownload: () => void;
  onResolve: (m: ChatReviewMessageDto) => void;
}

/** The opened chat: who is in it, the messages (reported ones marked), who has opened it, and Close, Reopen and Download by what the server allows. The messages live in page state only. */
export function ChatReviewDrawer({ review, showDownload, locked, notice, onClose, onCloseChat, onReopen, onDownload, onResolve }: Props) {
  const t = review.thread;
  const closed = t.state === 'closed';
  const reasons = [!review.can.close && !closed ? review.reasons.close : null, closed && !review.can.reopen ? review.reasons.reopen : null, showDownload && !review.can.exportThread ? review.reasons.exportThread : null].filter(
    (r): r is string => r !== null && r !== '',
  );

  const footer = (
    <div className={styles.drawerFooter}>
      {reasons.map((r) => (
        <p key={r} className={styles.small}>
          {r}
        </p>
      ))}
      <div className={styles.actionRow}>
        {closed ? (
          <Button variant="secondary" iconLeft={<RotateCw size={16} aria-hidden="true" />} disabled={!review.can.reopen} onClick={onReopen}>
            Reopen chat
          </Button>
        ) : (
          <Button variant="dangerSoft" iconLeft={<Lock size={16} aria-hidden="true" />} disabled={!review.can.close} onClick={onCloseChat}>
            Close chat
          </Button>
        )}
        {showDownload && (
          <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} disabled={!review.can.exportThread} onClick={onDownload}>
            Download chat
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <Drawer open onClose={onClose} locked={locked} size="lg" title={`${t.student.name}, ${t.student.divisionLabel}`} subtitle={`${t.teacher.name} (${t.teacher.roleLabel})`} footer={footer}>
      <div className={styles.stack}>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <dl className={styles.facts}>
          <div className={styles.fact}>
            <dt>State</dt>
            <dd>
              <Badge tone={STATE_TONE[t.state]}>{CHAT_STATE_LABELS[t.state]}</Badge>
            </dd>
          </div>
          <div className={styles.fact}>
            <dt>Parents in this chat</dt>
            <dd>{t.guardianNames.length > 0 ? t.guardianNames.join(' and ') : 'No parent can use chat'}</dd>
          </div>
          <div className={styles.fact}>
            <dt>Messages</dt>
            <dd>{t.messageCount}</dd>
          </div>
          <div className={styles.fact}>
            <dt>Started</dt>
            <dd>{stamp(t.startedAt)}</dd>
          </div>
        </dl>
        {review.closed && (
          <Alert tone="warning" title={`Closed by ${review.closed.by}, ${stamp(review.closed.at)}`}>
            {`Reason: ${review.closed.reason}. Both sides see only that the school closed this chat.`}
          </Alert>
        )}
        {t.state === 'read_only' && <Alert tone="info">This chat is read only. Nothing more can be sent in it.</Alert>}
        <p className={styles.small}>You are reading this chat. You cannot write in it. Messages held for the quiet hours are shown and marked.</p>
        <h3 className={styles.sectionTitle}>Messages</h3>
        {review.truncated && <p className={styles.small}>{`Showing the latest ${CHAT_REVIEW_MAX_MESSAGES} messages.`}</p>}
        {review.messages.length === 0 ? <p className={styles.muted}>No message has been written in this chat yet.</p> : <ChatReviewMessages messages={review.messages} canResolve={review.can.resolve} busy={locked} onResolve={onResolve} />}
        <h3 className={styles.sectionTitle}>Who has opened this chat</h3>
        {review.accessLog.length === 0 ? <p className={styles.muted}>Nobody has opened this chat yet.</p> : <ChatAccessList entries={review.accessLog} label="Who has opened this chat, newest first" />}
      </div>
    </Drawer>
  );
}
