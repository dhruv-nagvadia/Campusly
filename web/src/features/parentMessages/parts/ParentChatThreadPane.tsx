import { ArrowLeft, FileQuestion, ShieldAlert } from 'lucide-react';
import { useCallback } from 'react';
import type { ChatThreadDto } from '@/api/dto/chat';
import { isApiError } from '@/api/dto/common';
import {
  chatApi,
  useGetParentChatTeachersQuery,
  useGetParentChatThreadQuery,
  useMarkParentChatReadMutation,
  useReportParentChatMessageMutation,
  useSendParentChatMessageMutation,
} from '@/api/endpoints/chat';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, ButtonLink, EmptyState } from '@/components/ui';
import { parentChatPath } from '../../communication/chatUi';
import { CHAT_POLL_MS } from '../../communication/parts/chatThreadText';
import { ChatThreadView } from '../../communication/parts/ChatThreadView';
import styles from '../parentChat.module.css';
import { CHAT_BACK, CHAT_DENIED, CHAT_NOT_FOUND, childLine, stateTag } from './parentChatText';
import { ParentChatNotice } from './ParentChatNotice';

const { useLazyGetParentChatThreadQuery } = chatApi;

interface ParentChatThreadPaneProps {
  threadId: string;
  /** The list's address parts, so "Back to chats" returns to the same list. */
  listQuery: string;
}

/** One thread of a18: the header (back arrow on a phone), the shared thread view, and the not-found, no-permission and notice states. */
export function ParentChatThreadPane({ threadId, listQuery }: ParentChatThreadPaneProps) {
  const { data, isLoading, error, refetch } = useGetParentChatThreadQuery({ threadId }, { pollingInterval: CHAT_POLL_MS, skipPollingIfUnfocused: true });
  const [sendMessage] = useSendParentChatMessageMutation();
  const [markRead] = useMarkParentChatReadMutation();
  const [reportMessage] = useReportParentChatMessageMutation();
  const [loadOlder] = useLazyGetParentChatThreadQuery();

  const send = useCallback((input: Parameters<typeof sendMessage>[0]['body']) => sendMessage({ threadId, body: input }).unwrap(), [sendMessage, threadId]);
  const report = useCallback((messageId: string, reason: string) => reportMessage({ threadId, messageId, body: reason ? { reason } : {} }).unwrap(), [reportMessage, threadId]);
  const read = useCallback(() => markRead({ threadId }).unwrap(), [markRead, threadId]);
  const older = useCallback((before: string) => loadOlder({ threadId, before }, true).unwrap(), [loadOlder, threadId]);
  const reload = useCallback(() => void refetch(), [refetch]);

  const back = (
    <ButtonLink to={parentChatPath(undefined, listQuery)} replace variant="secondary">
      {CHAT_BACK}
    </ButtonLink>
  );

  if (isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND')) {
    return <EmptyState icon={FileQuestion} title={CHAT_NOT_FOUND} actions={back} />;
  }
  if (isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED')) {
    return <EmptyState icon={ShieldAlert} title={CHAT_DENIED} actions={back} />;
  }

  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
      {data && (
        <ChatThreadView
          key={data.id}
          thread={data}
          side="parent"
          header={<Header thread={data} listQuery={listQuery} />}
          messagesLabel={`Messages with ${data.other.name}`}
          send={send}
          report={report}
          markRead={read}
          fetchOlder={older}
          reload={reload}
          {...(data.notice && !data.notice.accepted ? { gate: <ParentChatNotice notice={data.notice} /> } : {})}
          {...(data.state === 'read_only' ? { reasonAction: <NewTeacherAction thread={data} /> } : {})}
        />
      )}
    </QueryState>
  );
}

function Header({ thread, listQuery }: { thread: ChatThreadDto; listQuery: string }) {
  const tag = stateTag(thread.state);
  return (
    <div className={styles.head}>
      <ButtonLink to={parentChatPath(undefined, listQuery)} variant="ghost" iconLeft={<ArrowLeft size={18} aria-hidden="true" />} className={styles.backLink}>
        All chats
      </ButtonLink>
      <div className={styles.headText}>
        <h2 className={styles.headName}>{thread.other.name}</h2>
        <p className={styles.headMeta}>{`${thread.other.roleLabel} · ${childLine(thread)}`}</p>
        {thread.awayText && <p className={styles.small}>{thread.awayText}</p>}
      </div>
      {tag && <Badge tone="neutral">{tag}</Badge>}
    </div>
  );
}

/** A thread that is read only because the teacher no longer teaches the child: a button to write to the teacher who does. */
function NewTeacherAction({ thread }: { thread: ChatThreadDto }) {
  const { data } = useGetParentChatTeachersQuery({ childId: thread.student.id });
  const next = data?.children.find((c) => c.student.id === thread.student.id)?.teachers.find((t) => t.canStart && t.threadId !== thread.id);
  if (!next) return null;
  return next.threadId ? (
    <ButtonLink to={parentChatPath(next.threadId)}>{`Open chat with ${next.name}`}</ButtonLink>
  ) : (
    <ButtonLink to={parentChatPath(undefined, `new=1&child=${thread.student.id}&teacher=${next.staffId}`)}>{`Write to ${next.name}`}</ButtonLink>
  );
}
