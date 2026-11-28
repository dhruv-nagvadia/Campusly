import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ScrollView } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useGetChatThreadQuery, useMarkChatReadMutation, useSendChatMessageMutation } from '@/redux/api/chat/chatApi';
import type { ChatMessage } from '@/redux/api/chat/types';
import { dayKey, formatRelativeDay, formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ChatRow, ChatThreadScreenProps } from './types';

/** New parent replies show up within a few seconds. */
const POLL_MS = 3000;

const toRows = (messages: ChatMessage[]): ChatRow[] =>
  messages.reduce<ChatRow[]>((rows, message, index) => {
    if (index === 0 || dayKey(messages[index - 1].at) !== dayKey(message.at)) {
      rows.push({ kind: 'day', id: `day_${dayKey(message.at)}`, label: formatRelativeDay(message.at) });
    }
    rows.push({ kind: 'bubble', id: message.id, mine: message.from === 'teacher', text: message.text, time: formatTime(message.at) });
    return rows;
  }, []);

export const useChatThreadScreen = ({ navigation, route }: ChatThreadScreenProps) => {
  const toast = useToast();
  const scrollRef = useRef<ScrollView>(null);
  const [draft, setDraft] = useState('');
  const { data, isLoading, isError, error, refetch } = useGetChatThreadQuery(route.params.id, { pollingInterval: POLL_MS });
  const [sendMessage, { isLoading: isSending }] = useSendChatMessageMutation();
  const [markRead] = useMarkChatReadMutation();

  useLayoutEffect(() => {
    if (data) navigation.setOptions({ title: data.thread.parentName });
  }, [data, navigation]);

  useEffect(() => {
    if (data && data.thread.unread > 0) markRead({ threadId: data.thread.id });
  }, [data, markRead]);

  const onSend = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    try {
      await sendMessage({ threadId: route.params.id, text }).unwrap();
    } catch (sendError) {
      setDraft(text);
      toast(getErrorMessage(sendError), 'danger');
    }
  };

  return {
    thread: data
      ? { teacherName: data.thread.parentName, roleLabel: data.thread.studentLabel, replyWindow: data.quietHours }
      : undefined,
    rows: toRows(data?.messages ?? []),
    draft,
    canSend: draft.trim().length > 0 && !isSending,
    scrollRef,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onChangeDraft: setDraft,
    onSend,
    onContentSizeChange: () => scrollRef.current?.scrollToEnd({ animated: true }),
  };
};
