import { MessageCircle, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChatListFilter, ParentChatListDto } from '@/api/dto/chat';
import { Alert, Button, EmptyState, Tabs, TextField } from '@/components/ui';
import { CHAT_TEXTS } from '@/domain/chat';
import styles from '../parentChat.module.css';
import { CHAT_EMPTY_CAN_START, CHAT_EMPTY_CANNOT_START, CHAT_NO_MATCH, CHAT_NO_UNREAD } from './parentChatText';
import { ParentChatNotice } from './ParentChatNotice';
import { ParentChatRow } from './ParentChatRow';

const ALL_CHILDREN = 'all';
const SEARCH_DELAY_MS = 300;

export interface ParentChatListChanges {
  child?: string | null;
  filter?: ChatListFilter | null;
  q?: string | null;
  page?: number | null;
}

interface ParentChatListProps {
  data: ParentChatListDto;
  activeId: string | undefined;
  filter: ChatListFilter;
  q: string;
  page: number;
  /** The address parts of the list (`child=..&filter=..&q=..`), kept on each row's link. */
  query: string;
  onChange: (changes: ParentChatListChanges) => void;
  onNew: () => void;
}

/**
 * The list side of a18: the chat-off and year banners, the first-use notice, child chips (two or more children), the All / Unread filter, a search box,
 * New message (disabled with its reason printed beside it), the rows, and every empty state.
 */
export function ParentChatList({ data, activeId, filter, q, page, query, onChange, onNew }: ParentChatListProps) {
  const [term, setTerm] = useState(q);
  // The search waits for a pause in typing, then goes into the address; a change of the address from outside (Back, a link) comes into the box.
  useEffect(() => setTerm(q), [q]);
  useEffect(() => {
    if (term === q) return;
    const t = setTimeout(() => onChange({ q: term.trim() ? term : null, page: null }), SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [term, q, onChange]);

  const noticeOpen = !data.notice.accepted;
  const newReason = !data.enabled ? (data.offReason ?? CHAT_TEXTS.chatOff) : (data.startReason ?? (noticeOpen ? CHAT_TEXTS.noticeFirst : null));
  const newDisabled = !data.enabled || !data.can.start || noticeOpen;
  const kids = data.children;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const empty =
    q.trim() !== '' ? CHAT_NO_MATCH : filter === 'unread' ? CHAT_NO_UNREAD : data.can.start && data.enabled ? CHAT_EMPTY_CAN_START : CHAT_EMPTY_CANNOT_START;

  return (
    <div className={styles.stack}>
      {!data.enabled && (
        <Alert tone="warning" title={data.offReason ?? CHAT_TEXTS.chatOff}>
          You can still read your chats.
        </Alert>
      )}
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {noticeOpen && <ParentChatNotice notice={data.notice} />}

      {kids.length > 1 && (
        <Tabs
          label="Choose a child"
          items={[{ id: ALL_CHILDREN, label: 'All children' }, ...kids.map((c) => ({ id: c.studentId, label: c.name }))]}
          value={data.childId ?? ALL_CHILDREN}
          onChange={(id) => onChange({ child: id === ALL_CHILDREN ? null : id, page: null })}
        />
      )}

      <div className={styles.toolbar}>
        <Tabs
          label="Show"
          items={[
            { id: 'all', label: 'All' },
            { id: 'unread', label: 'Unread', ...(data.unread > 0 ? { count: data.unread } : {}) },
          ]}
          value={filter}
          onChange={(id) => onChange({ filter: id === 'unread' ? 'unread' : null, page: null })}
        />
        <div className={styles.searchRow}>
          <TextField
            label="Search chats"
            hideLabel
            type="search"
            placeholder="Search by teacher or child"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            prefixNode={<Search size={16} aria-hidden="true" />}
            autoComplete="off"
          />
        </div>
        <div className={styles.newRow}>
          <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={onNew} disabled={newDisabled} aria-describedby={newReason ? 'chat-new-reason' : undefined}>
            New message
          </Button>
          {newReason && (
            <p id="chat-new-reason" className={styles.small}>
              {newReason}
            </p>
          )}
        </div>
      </div>

      {data.items.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title={empty}
          actions={
            filter === 'unread' && q.trim() === '' ? (
              <Button variant="secondary" onClick={() => onChange({ filter: null })}>
                Show all chats
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className={styles.list} aria-label="Chats">
          {data.items.map((row) => (
            <ParentChatRow key={row.id} row={row} active={row.id === activeId} query={query} />
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className={styles.pager} aria-label="Pages of chats">
          <Button variant="secondary" size="sm" className={styles.touch} disabled={page <= 1} onClick={() => onChange({ page: page - 1 <= 1 ? null : page - 1 })}>
            Previous
          </Button>
          <span className={styles.small}>{`Page ${page} of ${pages}`}</span>
          <Button variant="secondary" size="sm" className={styles.touch} disabled={page >= pages} onClick={() => onChange({ page: page + 1 })}>
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
