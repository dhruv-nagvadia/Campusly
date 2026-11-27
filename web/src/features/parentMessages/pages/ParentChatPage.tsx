import { FileQuestion, ShieldAlert, Users } from 'lucide-react';
import { useCallback } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { ChatListFilter } from '@/api/dto/chat';
import { isApiError } from '@/api/dto/common';
import { useGetParentChatsQuery } from '@/api/endpoints/chat';
import { useGetParentCircularsQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { PARENT_CHAT_PATH } from '../../communication/chatUi';
import { CHAT_POLL_MS } from '../../communication/parts/chatThreadText';
import styles from '../parentChat.module.css';
import { ParentChatList, type ParentChatListChanges } from '../parts/ParentChatList';
import { ParentChatNewDialog } from '../parts/ParentChatNewDialog';
import { ParentChatThreadPane } from '../parts/ParentChatThreadPane';
import { CHAT_CHILD_NOT_FOUND, CHAT_CHOOSE, CHAT_DENIED, CHAT_NO_CHILD, CHAT_SUBTITLE } from '../parts/parentChatText';
import { MessagesTabs } from '../parts/MessagesTabs';

/**
 * Flow 14a-4, screen a18: the parent's chats with the teachers of the children. One component for both routes: `/parent/chat` (the list) and
 * `/parent/chat/:threadId` (one thread). A phone shows the list or the thread; from 1024 the list sits left and the open thread right. The address keeps
 * the choices: `?child=<studentId>&filter=unread&q=<text>&page=<n>`, and `?new=1[&child=..&teacher=..]` opens the New message dialog.
 */
export function ParentChatPage() {
  useDocumentTitle('Chat');
  const { threadId } = useParams();
  const [params, setParams] = useSearchParams();
  const childParam = params.get('child') ?? undefined;
  const filter: ChatListFilter = params.get('filter') === 'unread' ? 'unread' : 'all';
  const q = params.get('q') ?? '';
  const pageParam = Number(params.get('page'));
  const page = Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1;
  const newOpen = params.get('new') === '1';
  const teacherParam = params.get('teacher') ?? undefined;

  const { data, isLoading, isFetching, error, refetch } = useGetParentChatsQuery(
    { ...(childParam ? { childId: childParam } : {}), ...(filter === 'unread' ? { filter } : {}), ...(q ? { q } : {}), ...(page > 1 ? { page } : {}) },
    { pollingInterval: CHAT_POLL_MS, skipPollingIfUnfocused: true },
  );
  const circulars = useGetParentCircularsQuery();

  const change = useCallback(
    (changes: ParentChatListChanges) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const set = (key: string, value: string | null | undefined) => {
            if (value) next.set(key, value);
            else next.delete(key);
          };
          if ('child' in changes) set('child', changes.child);
          if ('filter' in changes) set('filter', changes.filter === 'unread' ? 'unread' : null);
          if ('q' in changes) set('q', changes.q);
          if ('page' in changes) set('page', changes.page && changes.page > 1 ? String(changes.page) : null);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const closeNew = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('new');
        next.delete('teacher');
        return next;
      },
      { replace: true },
    );
  const openNew = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('new', '1');
        return next;
      },
      { replace: true },
    );

  // The parts of the address that belong to the list, for the row links and the back button.
  const listQuery = (() => {
    const keep = new URLSearchParams();
    for (const key of ['child', 'filter', 'q', 'page']) {
      const v = params.get(key);
      if (v) keep.set(key, v);
    }
    return keep.toString();
  })();

  const unknownChild = !!childParam && isApiError(error) && error.status === 404;
  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED');
  const noChild = !!data && data.children.length === 0;
  const hasThread = !!threadId;

  return (
    <div className={styles.page}>
      <div className={cn(styles.top, hasThread && styles.hideSmall)}>
        <PageHeader title="Chat" subtitle={CHAT_SUBTITLE} />
        <MessagesTabs unread={circulars.data?.unread ?? 0} current="chat" />
      </div>

      {denied ? (
        <EmptyState icon={ShieldAlert} title={CHAT_DENIED} actions={<ButtonLink to="/home" variant="secondary">Back to Home</ButtonLink>} />
      ) : unknownChild ? (
        <EmptyState
          icon={FileQuestion}
          title={CHAT_CHILD_NOT_FOUND}
          actions={
            <ButtonLink to={PARENT_CHAT_PATH} replace>
              Show all children
            </ButtonLink>
          }
        />
      ) : noChild ? (
        <EmptyState icon={Users} title={data?.emptyText ?? CHAT_NO_CHILD} actions={<ButtonLink to="/home" variant="secondary">Back to Home</ButtonLink>} />
      ) : (
        <div className={styles.split}>
          <section className={cn(styles.listPane, hasThread && styles.hideSmall, isFetching && !isLoading && styles.busy)} aria-label="Your chats" aria-busy={isFetching}>
            <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
              {data && <ParentChatList data={data} activeId={threadId} filter={filter} q={q} page={page} query={listQuery} onChange={change} onNew={openNew} />}
            </QueryState>
          </section>
          <section className={cn(styles.threadPane, !hasThread && styles.hideSmall)} aria-label="Open chat">
            {threadId ? <ParentChatThreadPane key={threadId} threadId={threadId} listQuery={listQuery} /> : <div className={styles.choose}>{CHAT_CHOOSE}</div>}
          </section>
        </div>
      )}

      <ParentChatNewDialog open={newOpen} onClose={closeNew} childId={childParam} staffId={teacherParam} />
    </div>
  );
}
