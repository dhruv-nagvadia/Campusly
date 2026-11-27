import { Link } from 'react-router-dom';
import { useGetParentChatUnreadQuery } from '@/api/endpoints/chat';
import { cn } from '@/lib/cn';
import { PARENT_CALENDAR_PATH } from '../../communication/calendarUi';
import { CHAT_POLL_MS } from '../../communication/parts/chatThreadText';
import { PARENT_CHAT_PATH } from '../../communication/chatUi';
import styles from '../messages.module.css';
import { CIRCULARS_PATH } from './paths';

interface MessagesTabsProps {
  unread: number;
  /** The tab of the page that draws the strip. Default Circulars. */
  current?: 'circulars' | 'chat' | 'calendar';
}

/**
 * Circulars, Chat and Calendar, each a link; the current one is plain text. Chat (14a-4) links to `/parent/chat` and shows "Chat (2)" from the unread
 * chat count (`useGetParentChatUnreadQuery`; the count is cheap, and on the chat page itself it is asked again every `CHAT_POLL_MS`). While the count
 * is not known, or the call fails, the label is plain "Chat". (The shared Tabs has no link tab yet.)
 */
export function MessagesTabs({ unread, current = 'circulars' }: MessagesTabsProps) {
  const chatCount = useGetParentChatUnreadQuery(undefined, current === 'chat' ? { pollingInterval: CHAT_POLL_MS, skipPollingIfUnfocused: true } : {});
  const chatUnread = chatCount.data?.unread ?? 0;
  const circulars = unread > 0 ? `Circulars (${unread})` : 'Circulars';
  const chat = chatUnread > 0 ? `Chat (${chatUnread})` : 'Chat';
  return (
    <div className={styles.stack}>
      <ul className={styles.tabs} aria-label="Messages">
        <li>
          {current === 'circulars' ? (
            <span className={cn(styles.tab, styles.tabCurrent)} aria-current="page">
              {circulars}
            </span>
          ) : (
            <Link className={styles.tab} to={CIRCULARS_PATH}>
              {circulars}
            </Link>
          )}
        </li>
        <li>
          {current === 'chat' ? (
            <span className={cn(styles.tab, styles.tabCurrent)} aria-current="page">
              {chat}
            </span>
          ) : (
            <Link className={styles.tab} to={PARENT_CHAT_PATH}>
              {chat}
            </Link>
          )}
        </li>
        <li>
          {current === 'calendar' ? (
            <span className={cn(styles.tab, styles.tabCurrent)} aria-current="page">
              Calendar
            </span>
          ) : (
            <Link className={styles.tab} to={PARENT_CALENDAR_PATH}>
              Calendar
            </Link>
          )}
        </li>
      </ul>
    </div>
  );
}
