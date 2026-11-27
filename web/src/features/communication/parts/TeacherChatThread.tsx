import { ArrowLeft } from 'lucide-react';
import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import {
  chatApi,
  useGetTeacherChatThreadQuery,
  useMarkTeacherChatReadMutation,
  useReportTeacherChatMessageMutation,
  useSendTeacherChatMessageMutation,
} from '@/api/endpoints/chat';
import type { ChatSendInputDto } from '@/api/dto/chat';
import { Alert, Badge, Button, Skeleton } from '@/components/ui';
import { CHAT_STATE_LABELS } from '@/domain/chat';
import { STATE_TONE } from '../chatStaffUi';
import { CHAT_POLL_MS } from './chatThreadText';
import { ChatThreadView } from './ChatThreadView';
import styles from '../chatStaff.module.css';

interface Props {
  schoolId: string;
  threadId: string;
  /** The list address (filter and search kept), for the way back on a phone. */
  backTo: string;
}

/** One thread of the teacher: the names, the state, and the shared thread view with the teacher's calls. The list does not mark anything read; the open thread does. */
export function TeacherChatThread({ schoolId, threadId, backTo }: Props) {
  const { data, isLoading, error, refetch } = useGetTeacherChatThreadQuery({ schoolId, threadId }, { pollingInterval: CHAT_POLL_MS, skipPollingIfUnfocused: true });
  const [sendMessage] = useSendTeacherChatMessageMutation();
  const [markRead] = useMarkTeacherChatReadMutation();
  const [reportMessage] = useReportTeacherChatMessageMutation();
  const [loadOlder] = chatApi.useLazyGetTeacherChatThreadQuery();

  const send = useCallback((body: ChatSendInputDto) => sendMessage({ schoolId, threadId, body }).unwrap(), [sendMessage, schoolId, threadId]);
  const report = useCallback((messageId: string, reason: string) => reportMessage({ schoolId, threadId, messageId, body: reason === '' ? {} : { reason } }).unwrap(), [reportMessage, schoolId, threadId]);
  const read = useCallback(() => markRead({ schoolId, threadId }).unwrap(), [markRead, schoolId, threadId]);
  const older = useCallback((before: string) => loadOlder({ schoolId, threadId, before }).unwrap(), [loadOlder, schoolId, threadId]);

  const back = (
    <Link className={styles.backLink} to={backTo}>
      <ArrowLeft size={16} aria-hidden="true" />
      All chats
    </Link>
  );

  if (isLoading) {
    return (
      <div className={styles.threadPane}>
        {back}
        <Skeleton lines={8} />
      </div>
    );
  }
  if (!data) {
    const gone = isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND');
    return (
      <div className={styles.threadPane}>
        {back}
        <Alert
          tone="danger"
          title={gone ? 'We could not find this chat' : 'We could not open this chat'}
          action={
            gone ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                Try again
              </Button>
            )
          }
        >
          {gone ? 'It may belong to another teacher, or it no longer exists. Choose a chat from the list.' : errorMessage(error)}
        </Alert>
      </div>
    );
  }

  const header = (
    <div className={styles.threadTitle}>
      {back}
      <h2 className={styles.threadName}>{data.other.name}</h2>
      <div className={styles.chips}>
        <span className={styles.small}>{`${data.other.roleLabel} · Class ${data.student.divisionLabel}`}</span>
        {data.state !== 'open' && <Badge tone={STATE_TONE[data.state]}>{CHAT_STATE_LABELS[data.state]}</Badge>}
      </div>
      {data.stateText && <p className={styles.small}>{data.stateText}</p>}
      {error && (
        <Alert tone="danger" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
          We could not refresh this chat.
        </Alert>
      )}
    </div>
  );

  return <ChatThreadView thread={data} side="teacher" header={header} messagesLabel={`Messages with ${data.other.name}`} send={send} report={report} markRead={read} fetchOlder={older} reload={() => void refetch()} />;
}
