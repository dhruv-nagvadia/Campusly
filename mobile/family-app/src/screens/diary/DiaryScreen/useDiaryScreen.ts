import { useMemo, useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import {
  useGetDiaryQuery,
  useMarkHomeworkMutation,
  useMarkNotesReadMutation,
  useReplyToNoteMutation,
} from '@/redux/api/diary/diaryApi';
import type { DiaryEntry } from '@/redux/api/diary/types';
import { dayKey, formatDayHeading, formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { toHomeworkCard } from '@/utils/homeworkView';

import type { DiaryItemView, DiarySection, DiaryTab } from './types';

const toView = (entry: DiaryEntry): DiaryItemView =>
  entry.kind === 'note'
    ? { kind: 'note', id: entry.id, title: entry.title, text: entry.text, footer: `${entry.teacherName} · ${formatTime(entry.postedAt)}` }
    : { kind: 'homework', ...toHomeworkCard(entry) };

/** Newest day first; inside a day, in the order the teachers posted them. */
const byDayThenTime = (a: DiaryEntry, b: DiaryEntry) =>
  dayKey(b.postedAt).localeCompare(dayKey(a.postedAt)) || a.postedAt.localeCompare(b.postedAt);

const groupByDay = (entries: DiaryEntry[]): DiarySection[] =>
  [...entries].sort(byDayThenTime).reduce<DiarySection[]>((sections, entry) => {
    const key = dayKey(entry.postedAt);
    const last = sections[sections.length - 1];
    if (last?.key === key) last.items.push(toView(entry));
    else sections.push({ key, heading: formatDayHeading(entry.postedAt), items: [toView(entry)] });
    return sections;
  }, []);

export const useDiaryScreen = () => {
  const { navigation } = useAppNavigation();
  const toast = useToast();
  const [tab, setTab] = useState<DiaryTab>('homework');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [replyNoteId, setReplyNoteId] = useState<string | null>(null);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetDiaryQuery();
  const [markHomework] = useMarkHomeworkMutation();
  const [markNotesRead] = useMarkNotesReadMutation();
  const [replyToNote, { isLoading: isReplying }] = useReplyToNoteMutation();

  const unreadNotes = data?.unreadNotes ?? 0;
  // The Homework tab is the full day-by-day diary (homework and teacher notes); Notes shows notes only.
  const sections = useMemo(
    () => groupByDay((data?.entries ?? []).filter((entry) => tab === 'homework' || entry.kind === 'note')),
    [data, tab],
  );
  const replyNote = data?.entries.find((entry) => entry.id === replyNoteId);

  const onChangeTab = (next: DiaryTab) => {
    LayoutAnimation.easeInEaseOut();
    setTab(next);
    if (next === 'notes' && unreadNotes > 0) markNotesRead();
  };

  const onToggleDone = async (id: string, done: boolean) => {
    setPendingId(id);
    try {
      await markHomework({ id, done: !done }).unwrap();
      LayoutAnimation.easeInEaseOut();
      toast(done ? 'Marked as not done' : 'Nice! Homework marked done');
    } catch (toggleError) {
      toast(getErrorMessage(toggleError), 'danger');
    } finally {
      setPendingId(null);
    }
  };

  const onSendReply = async (text: string) => {
    if (!replyNoteId) return;
    try {
      await replyToNote({ noteId: replyNoteId, text }).unwrap();
      setReplyNoteId(null);
      toast('Reply sent to the teacher');
    } catch (replyError) {
      toast(getErrorMessage(replyError), 'danger');
    }
  };

  return {
    tab,
    tabs: [
      { key: 'homework' as const, label: 'Homework' },
      { key: 'notes' as const, label: 'Notes', badge: unreadNotes },
    ],
    sections,
    emptyTitle: tab === 'homework' ? 'No homework yet' : 'No notes yet',
    emptyMessage: tab === 'homework' ? 'Homework from teachers shows here.' : 'Notes from teachers show here.',
    pendingId,
    replyNoteTitle: replyNote && replyNote.kind === 'note' ? `To ${replyNote.teacherName}` : '',
    replyVisible: replyNoteId !== null,
    isReplying,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onChangeTab,
    onToggleDone,
    onOpenHomework: (id: string) => navigation.navigate('HomeworkDetail', { id }),
    onOpenAttachment: (name: string) => toast(`${name} saved to Downloads`, 'info'),
    onReply: (id: string) => setReplyNoteId(id),
    onCloseReply: () => setReplyNoteId(null),
    onSendReply,
  };
};
