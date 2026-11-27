import { ArrowLeft, ListFilter, MessageCircle, ScrollText, SearchX, Settings, ShieldX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ChatOversightFilter, ChatReviewDto, ChatReviewMessageDto } from '@/api/dto/chat';
import { errorMessage, isApiError } from '@/api/dto/common';
import {
  useCloseChatThreadMutation,
  useExportChatThreadMutation,
  useGetChatOversightQuery,
  useOpenChatForReviewMutation,
  useReopenChatThreadMutation,
  useResolveChatReportMutation,
} from '@/api/endpoints/chat';
import { useAppSelector } from '@/app/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Select, TextField, useToast } from '@/components/ui';
import {
  CHAT_ACCESS_REASON_MAX,
  CHAT_ACCESS_REASON_MIN,
  CHAT_CLOSE_REASON_MAX,
  CHAT_CLOSE_REASON_MIN,
  CHAT_OVERSIGHT_FILTERS,
  CHAT_OVERSIGHT_FILTER_LABELS,
  CHAT_RESOLVE_NOTE_MAX,
} from '@/domain/chat';
import { selectSession } from '@/features/session/sessionSlice';
import { downloadText } from '@/features/staff/importFile';
import { CSV_BOM } from '@/features/syllabus/progressUi';
import { cn } from '@/lib/cn';
import { id } from '@/lib/ids';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { chatOversightPath } from '../chatUi';
import { dialogFailure, reviewClosed, reviewReopened, reviewResolved } from '../chatStaffUi';
import { ChatAccessLogPanel } from '../parts/ChatAccessLogPanel';
import { ChatOversightRows } from '../parts/ChatOversightRows';
import { ChatOversightTiles } from '../parts/ChatOversightTiles';
import { ChatReasonDialog, type ReasonFailure } from '../parts/ChatReasonDialog';
import { ChatReviewDrawer } from '../parts/ChatReviewDrawer';
import { CircularPager } from '../parts/CircularList';
import { pageCount } from '../parts/CircularUi';
import styles from '../chatStaff.module.css';
import circulars from '../circulars.module.css';

const asState = (v: string | null): ChatOversightFilter => CHAT_OVERSIGHT_FILTERS.find((s) => s === v) ?? 'all';

type Dialog = { kind: 'close' | 'reopen' | 'download'; rid: string } | { kind: 'resolve'; rid: string; message: ChatReviewMessageDto };

/** Flow 14a-4, screen a20: the leaders' list of chats (no message text), reported messages, opening a chat with a recorded reason, close, reopen, resolve, download and the access log. */
export function ChatOversightPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Chat oversight');
  const toast = useToast();
  const me = useAppSelector(selectSession)?.user.name ?? 'You';
  const [params, setParams] = useSearchParams();
  const state = asState(params.get('state'));
  const classId = params.get('classId') ?? '';
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const threadId = params.get('thread') ?? '';
  const logParam = params.get('log') === '1';

  const go = (patch: Record<string, string>, push = false) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: !push },
    );

  const { data, isLoading, isFetching, error, refetch } = useGetChatOversightQuery(
    { schoolId, ...(state !== 'all' ? { state } : {}), ...(q ? { q } : {}), ...(classId ? { classId } : {}), ...(page > 1 ? { page } : {}) },
    { skip: schoolId === '' },
  );

  const [openChat] = useOpenChatForReviewMutation();
  const [closeChat] = useCloseChatThreadMutation();
  const [reopenChat] = useReopenChatThreadMutation();
  const [resolveReport] = useResolveChatReportMutation();
  const [exportThread] = useExportChatThreadMutation();

  // The opened messages live in page state only; closing the drawer, or going back in the browser, forgets them.
  const [review, setReview] = useState<ChatReviewDto | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  if (threadId === '' && (review !== null || dialog !== null)) {
    setReview(null);
    setDialog(null);
    setNotice(null);
  }
  const shown = review !== null && review.thread.id === threadId ? review : null;

  // The search box types freely; the address (and so the query) follows 300 ms after the last key.
  const [search, setSearch] = useState(q);
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => go({ q: search.trim(), page: '' }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` only calls the address setter
  }, [search, q]);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtered = state !== 'all' || classId !== '' || q !== '';
  const clear = () => {
    setSearch('');
    go({ state: '', classId: '', q: '', page: '' });
  };

  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED') && !data;
  const logOpen = logParam && !!data?.can.viewLog;
  const askedRow = data?.items.find((r) => r.id === threadId) ?? null;
  const reportedChat = askedRow !== null && askedRow.openReports > 0;

  const openRequest = async (reason: string): Promise<ReasonFailure | null> => {
    try {
      const res = await openChat({ schoolId, threadId, body: reason === '' ? {} : { reason } }).unwrap();
      setReview(res);
      setNotice(null);
      return null;
    } catch (e) {
      return dialogFailure(e, 'reason');
    }
  };

  const closeRequest = async (reason: string, rid: string): Promise<ReasonFailure | null> => {
    if (!shown) return null;
    try {
      const res = await closeChat({ schoolId, threadId, body: { reason, clientRequestId: rid } }).unwrap();
      setReview((r) => (r ? reviewClosed(r, me, Date.now(), reason, data?.can.reopen ?? false) : r));
      setDialog(null);
      setNotice({ tone: 'success', text: res.message });
      toast(res.message);
      return null;
    } catch (e) {
      return dialogFailure(e, 'reason');
    }
  };

  const reopenRequest = async (reason: string, rid: string): Promise<ReasonFailure | null> => {
    try {
      const res = await reopenChat({ schoolId, threadId, body: { reason, clientRequestId: rid } }).unwrap();
      setReview((r) => (r ? reviewReopened(r, data?.can.close ?? true) : r));
      setDialog(null);
      setNotice({ tone: 'success', text: res.message });
      toast(res.message);
      return null;
    } catch (e) {
      return dialogFailure(e, 'reason');
    }
  };

  const resolveRequest = async (message: ChatReviewMessageDto, note: string): Promise<ReasonFailure | null> => {
    try {
      const res = await resolveReport({ schoolId, threadId, messageId: message.id, body: note === '' ? {} : { note } }).unwrap();
      setReview((r) => (r ? reviewResolved(r, message.id, me, Date.now(), note, res.openReports) : r));
      setDialog(null);
      setNotice({ tone: 'success', text: res.message });
      toast(res.message);
      return null;
    } catch (e) {
      return dialogFailure(e, 'note');
    }
  };

  const downloadRequest = async (reason: string): Promise<ReasonFailure | null> => {
    try {
      const res = await exportThread({ schoolId, threadId, body: { reason } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      setDialog(null);
      toast(res.message);
      return null;
    } catch (e) {
      return dialogFailure(e, 'reason');
    }
  };

  const startDialog = (kind: 'close' | 'reopen' | 'download') => {
    setDialog({ kind, rid: id('chs') });
  };

  const header = (
    <PageHeader
      title="Chat oversight"
      subtitle="Reported messages, closed chats and chats waiting for a reply. Every time a chat is opened it is recorded."
      breadcrumb={logOpen ? [{ label: 'Chat oversight', to: chatOversightPath(schoolId) }, { label: 'Access log' }] : undefined}
      actions={
        data && (
          <div className={styles.headerActions}>
            {logOpen ? (
              <Button variant="secondary" iconLeft={<ArrowLeft size={16} aria-hidden="true" />} onClick={() => go({ log: '', q: '', page: '' }, true)}>
                Back to chats
              </Button>
            ) : (
              data.can.viewLog && (
                <Button variant="secondary" iconLeft={<ScrollText size={16} aria-hidden="true" />} onClick={() => go({ log: '1', q: '', page: '' }, true)}>
                  Access log
                </Button>
              )
            )}
            {data.can.settings && (
              <ButtonLink variant="secondary" to={`/schools/${schoolId}/communication/rules`} iconLeft={<Settings size={16} aria-hidden="true" />}>
                Chat settings
              </ButtonLink>
            )}
          </div>
        )
      }
    />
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

  const openReason = data ? (data.can.open ? null : (data.readOnlyReason ?? 'Your role cannot open a chat.')) : null;
  const activeFilters = (state !== 'all' ? 1 : 0) + (classId !== '' ? 1 : 0) + (q !== '' ? 1 : 0);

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
            {!data.enabled && <Alert tone="warning">Chat is switched off by the school. Existing chats can still be read.</Alert>}
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            <p className={styles.modeLine}>{data.modeText}</p>
            {logParam && !data.can.viewLog && (
              <Alert tone="info" title="Only the Principal can read the access log.">
                You can still see who has opened a chat inside that chat, after you open it.
              </Alert>
            )}
            {logOpen ? (
              <ChatAccessLogPanel schoolId={schoolId} q={q} page={page} onChange={(patch) => go(patch)} />
            ) : (
              <>
                <ChatOversightTiles tiles={data.tiles} state={state} onState={(s) => go({ state: s === 'all' ? '' : s, page: '' })} />
                <Card padded={false}>
                  <div className={styles.filterBar}>
                    <Button
                      variant="secondary"
                      className={styles.filterToggle}
                      iconLeft={<ListFilter size={16} aria-hidden="true" />}
                      aria-expanded={filtersOpen}
                      aria-controls="chat-filters"
                      onClick={() => setFiltersOpen((o) => !o)}
                    >
                      {activeFilters > 0 ? `Filters (${activeFilters})` : 'Filters'}
                    </Button>
                    <form id="chat-filters" className={cn(styles.filters, filtersOpen && styles.filtersOpen)} role="search" aria-label="Filter the chats" onSubmit={(e) => e.preventDefault()}>
                      <Select
                        label="State"
                        value={state}
                        onChange={(e) => go({ state: e.target.value === 'all' ? '' : e.target.value, page: '' })}
                        options={CHAT_OVERSIGHT_FILTERS.map((s) => ({ value: s, label: CHAT_OVERSIGHT_FILTER_LABELS[s] }))}
                      />
                      {data.classes.length > 0 && (
                        <Select label="Class" value={classId} onChange={(e) => go({ classId: e.target.value, page: '' })} options={[{ value: '', label: 'All classes' }, ...data.classes.map((c) => ({ value: c.id, label: c.label }))]} />
                      )}
                      <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Student or teacher name" />
                    </form>
                  </div>
                  {filtered && (
                    <div className={styles.filterActions}>
                      <Button size="sm" variant="secondary" onClick={clear}>
                        Clear filters
                      </Button>
                    </div>
                  )}
                </Card>
                <Card padded={false}>
                  <div className={isFetching ? circulars.busy : undefined} aria-busy={isFetching || undefined}>
                    {data.items.length === 0 ? (
                      filtered ? (
                        <EmptyState icon={SearchX} title="No chat matches these filters.">
                          <Button variant="secondary" size="sm" onClick={clear}>
                            Show all chats
                          </Button>
                        </EmptyState>
                      ) : (
                        <EmptyState icon={MessageCircle} title="No chats have been started yet.">
                          Chats between parents and teachers appear here. You see who is talking, never what they wrote, until you open a chat.
                        </EmptyState>
                      )
                    ) : (
                      <>
                        <ChatOversightRows rows={data.items} mode={data.mode} canOpen={data.can.open} openReason={openReason} onOpen={(r) => go({ thread: r.id }, true)} />
                        <CircularPager page={data.page} pages={pageCount(data.total, data.pageSize)} total={data.total} noun={data.total === 1 ? 'chat' : 'chats'} onPage={(n) => go({ page: n > 1 ? String(n) : '' })} />
                      </>
                    )}
                  </div>
                </Card>
              </>
            )}
          </>
        )}
      </QueryState>

      {data && threadId !== '' && !shown && (
        <ChatReasonDialog
          key={threadId}
          title="Why are you opening this chat?"
          description={reportedChat ? 'Reason: Reported message. This will be recorded.' : 'This will be recorded with your name and the time.'}
          label="Reason"
          min={reportedChat ? 0 : CHAT_ACCESS_REASON_MIN}
          max={CHAT_ACCESS_REASON_MAX}
          hideBox={reportedChat}
          submitLabel="Open chat"
          onSubmit={openRequest}
          onClose={() => go({ thread: '' })}
        />
      )}
      {shown && (
        <ChatReviewDrawer
          review={shown}
          showDownload={data?.can.exportThread ?? false}
          locked={dialog !== null}
          notice={notice}
          onClose={() => go({ thread: '' })}
          onCloseChat={() => startDialog('close')}
          onReopen={() => startDialog('reopen')}
          onDownload={() => startDialog('download')}
          onResolve={(m) => {
            setDialog({ kind: 'resolve', rid: id('chr'), message: m });
          }}
        />
      )}
      {shown && dialog?.kind === 'close' && (
        <ChatReasonDialog
          key={dialog.rid}
          title="Close this chat?"
          description="Both sides will see that the school closed this chat. They will not see your reason."
          label="Reason"
          min={CHAT_CLOSE_REASON_MIN}
          max={CHAT_CLOSE_REASON_MAX}
          submitLabel="Close chat"
          tone="danger"
          onSubmit={(t) => closeRequest(t, dialog.rid)}
          onClose={() => setDialog(null)}
        />
      )}
      {shown && dialog?.kind === 'reopen' && (
        <ChatReasonDialog
          key={dialog.rid}
          title="Reopen this chat?"
          description="Both sides can write again. They are told that the chat is open."
          label="Reason"
          min={CHAT_CLOSE_REASON_MIN}
          max={CHAT_CLOSE_REASON_MAX}
          submitLabel="Reopen chat"
          onSubmit={(t) => reopenRequest(t, dialog.rid)}
          onClose={() => setDialog(null)}
        />
      )}
      {shown && dialog?.kind === 'resolve' && (
        <ChatReasonDialog
          key={dialog.rid}
          title="Mark this report as looked at?"
          description="The message stays marked as reported, with your name and the note. The reported person is not told."
          label="Note (optional)"
          min={0}
          max={CHAT_RESOLVE_NOTE_MAX}
          submitLabel="Resolve"
          onSubmit={(t) => resolveRequest(dialog.message, t)}
          onClose={() => setDialog(null)}
        />
      )}
      {shown && dialog?.kind === 'download' && (
        <ChatReasonDialog
          key={dialog.rid}
          title="Download this chat?"
          description="A CSV file of the messages, without any phone number. The download is recorded in the access log."
          label="Reason"
          min={CHAT_ACCESS_REASON_MIN}
          max={CHAT_ACCESS_REASON_MAX}
          helper="For example a dispute or a request from a regulator."
          submitLabel="Download chat"
          onSubmit={downloadRequest}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
