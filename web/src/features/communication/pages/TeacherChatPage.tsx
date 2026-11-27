import { MessageCircle, Plus, SearchX, ShieldX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ChatListFilter, ChatStartResultDto } from '@/api/dto/chat';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetTeacherChatsQuery } from '@/api/endpoints/chat';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, EmptyState, PageHeader, Tabs, TextField, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { teacherChatPath } from '../chatUi';
import { CircularPager } from '../parts/CircularList';
import { pageCount } from '../parts/CircularUi';
import { CHAT_POLL_MS } from '../parts/chatThreadText';
import { TeacherChatList } from '../parts/TeacherChatList';
import { TeacherChatNewDialog } from '../parts/TeacherChatNewDialog';
import { TeacherChatThread } from '../parts/TeacherChatThread';
import styles from '../chatStaff.module.css';
import circulars from '../circulars.module.css';

const asFilter = (v: string | null): ChatListFilter => (v === 'unread' ? 'unread' : 'all');

/**
 * Flow 14a-4, screen a19: the teacher's chats with the parents of the children they teach. One page for both routes: the list, and the thread beside it from
 * 1024 wide; on a phone or tablet the list or the thread, never both. Phone numbers are never shown.
 */
export function TeacherChatPage() {
  const { schoolId } = useSchoolArea();
  const { threadId = '' } = useParams();
  useDocumentTitle('Chat with parents');
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const filter = asFilter(params.get('filter'));
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [composing, setComposing] = useState(false);

  const { data, isLoading, isFetching, error, refetch } = useGetTeacherChatsQuery(
    { schoolId, ...(filter === 'unread' ? { filter } : {}), ...(q ? { q } : {}), ...(page > 1 ? { page } : {}) },
    { skip: schoolId === '', pollingInterval: CHAT_POLL_MS, skipPollingIfUnfocused: true },
  );

  const go = (patch: Record<string, string>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );

  // The search box types freely; the address (and so the query) follows 300 ms after the last key.
  const [search, setSearch] = useState(q);
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => go({ q: search.trim(), page: '' }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` only calls the address setter
  }, [search, q]);

  const query = new URLSearchParams({ ...(filter === 'unread' ? { filter } : {}), ...(q ? { q } : {}) }).toString();
  const open = (id: string) => {
    setComposing(false);
    navigate(teacherChatPath(schoolId, id, query));
  };
  const started = (res: ChatStartResultDto) => {
    toast(res.notice);
    open(res.thread.id);
  };

  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED') && !data;
  const filtered = filter === 'unread' || q !== '';
  const clear = () => {
    setSearch('');
    go({ filter: '', q: '', page: '' });
  };

  const header = (
    <div className={cn(threadId !== '' && styles.hideNarrow)}>
      <PageHeader
        title="Chat with parents"
        subtitle="Write to the parents of the children you teach. Phone numbers are never shared."
        actions={
          data && (
            <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled={!data.can.start} onClick={() => setComposing(true)}>
              New message
            </Button>
          )
        }
      />
    </div>
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error) === 'You cannot see this page.' ? undefined : errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {error && (
              <Alert tone="danger" title="We could not refresh this" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
                {errorMessage(error)}
              </Alert>
            )}
            {!data.enabled && <Alert tone="warning">{data.offReason ?? 'Chat is switched off by the school.'} You can still read your chats.</Alert>}
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {!data.can.start && data.startReason && <p className={cn(styles.modeLine, threadId !== '' && styles.hideNarrow)}>{data.startReason}</p>}
            <div className={styles.split}>
              <section className={cn(styles.listPane, threadId !== '' && styles.hideNarrow)} aria-label="Chat list">
                <Card padded={false}>
                  <div className={styles.listTools}>
                    <Tabs
                      label="Show chats"
                      value={filter}
                      onChange={(v) => go({ filter: v === 'unread' ? 'unread' : '', page: '' })}
                      items={[
                        { id: 'all', label: 'All' },
                        { id: 'unread', label: 'Unread', count: data.unread },
                      ]}
                    />
                    <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Child or parent name" />
                  </div>
                  <div role="tabpanel" className={isFetching ? circulars.busy : undefined} aria-busy={isFetching || undefined}>
                    {data.items.length === 0 ? (
                      filtered ? (
                        <EmptyState icon={SearchX} title={q ? `No chat matches "${q}".` : 'No unread messages.'}>
                          <Button variant="secondary" size="sm" onClick={clear}>
                            Show all chats
                          </Button>
                        </EmptyState>
                      ) : (
                        <EmptyState icon={MessageCircle} title={data.can.start ? 'No chats yet.' : 'You do not have any chat yet.'}>
                          {data.can.start ? 'Choose New message to write to a parent.' : (data.startReason ?? undefined)}
                        </EmptyState>
                      )
                    ) : (
                      <>
                        <TeacherChatList rows={data.items} schoolId={schoolId} activeId={threadId} query={query} />
                        <CircularPager page={data.page} pages={pageCount(data.total, data.pageSize)} total={data.total} noun={data.total === 1 ? 'chat' : 'chats'} onPage={(n) => go({ page: n > 1 ? String(n) : '' })} />
                      </>
                    )}
                  </div>
                </Card>
              </section>
              <section className={cn(styles.threadCol, threadId === '' && styles.hideNarrow)} aria-label="Chat">
                {threadId !== '' ? (
                  <TeacherChatThread key={threadId} schoolId={schoolId} threadId={threadId} backTo={teacherChatPath(schoolId, undefined, query)} />
                ) : (
                  <div className={styles.pickAChat}>
                    <EmptyState icon={MessageCircle} title="Choose a chat to read it.">
                      Your unread chats are at the top of the list.
                    </EmptyState>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </QueryState>
      {composing && <TeacherChatNewDialog schoolId={schoolId} onDone={started} onOpenExisting={open} onClose={() => setComposing(false)} />}
    </div>
  );
}
