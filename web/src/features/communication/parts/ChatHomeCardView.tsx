import type { ChatUnreadDto } from '@/api/dto/chat';
import { Badge, Button, ButtonLink, Card, Skeleton } from '@/components/ui';
import { CHAT_TEXTS } from '@/domain/chat';
import styles from '../chatHome.module.css';

interface Props {
  /** The card title, e.g. "Chat (2)". */
  title: string;
  data: ChatUnreadDto | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  /** Where the buttons lead: the chat list. */
  to: string;
}

/** "3 unread messages in 2 chats." */
export function unreadSentence(unread: number, threads: number): string {
  if (unread <= 0) return 'No unread messages.';
  return `${unread} unread ${unread === 1 ? 'message' : 'messages'} in ${threads} ${threads === 1 ? 'chat' : 'chats'}.`;
}

/**
 * Flow 14a-4: the body shared by the Parent Home card "Chat (n)" and the Teacher Home card "Parent chats". States: loading (skeleton), error (one
 * line with Try again), chat switched off (the sentence of the school switch; unread messages stay readable), nothing unread, and unread with a count.
 */
export function ChatHomeCardView({ title, data, isLoading, isError, onRetry, to }: Props) {
  if (isLoading) {
    return (
      <Card title={title}>
        <Skeleton lines={2} />
      </Card>
    );
  }
  if (isError || !data) {
    return (
      <Card title={title}>
        <div className={styles.stack}>
          <p className={styles.muted}>Chat could not be loaded.</p>
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </Card>
    );
  }
  const read = data.unread > 0;
  return (
    <Card
      title={title}
      actions={
        <ButtonLink to={to} size="sm" variant={read ? 'primary' : 'secondary'}>
          {read ? 'Read messages' : 'Open chat'}
        </ButtonLink>
      }
    >
      <div className={styles.stack}>
        {!data.enabled && <p className={styles.muted}>{CHAT_TEXTS.chatOff}</p>}
        <p className={styles.line}>
          {read && <Badge tone="accent">{`${data.unread} new`}</Badge>}
          <span>{unreadSentence(data.unread, data.threads)}</span>
        </p>
      </div>
    </Card>
  );
}
