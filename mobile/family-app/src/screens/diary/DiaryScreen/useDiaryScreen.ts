import { useState } from 'react';

import { useGetDiaryQuery, useMarkHomeworkMutation, useMarkNotesReadMutation } from '@/redux/api/diary/diaryApi';
import type { DiaryEntry, HomeworkEntry } from '@/redux/api/diary/types';
import { dayKey, daysFromToday, formatDayHeading, formatTime, formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { showComingSoon } from '@/utils/showComingSoon';
import { subjectStyle } from '@/utils/subjectStyle';
import type { ToneName } from '@/utils/types';

import type { DiaryItemView, DiarySection, DiaryTab } from './types';

const dueOf = (item: HomeworkEntry): { label: string; tone: ToneName } => {
  if (item.done) return { label: 'Done', tone: 'success' };
  const diff = daysFromToday(item.dueDate);
  if (diff < 0) return { label: 'Overdue', tone: 'danger' };
  if (diff === 0) return { label: 'Due today', tone: 'warning' };
  if (diff === 1) return { label: 'Due tomorrow', tone: 'warning' };
  return { label: `Due ${formatWeekday(item.dueDate)}`, tone: 'neutral' };
};

const toView = (entry: DiaryEntry): DiaryItemView => {
  const footer = `${entry.teacherName} · ${formatTime(entry.postedAt)}`;
  if (entry.kind === 'note') return { kind: 'note', id: entry.id, title: entry.title, text: entry.text, footer };
  const subject = subjectStyle(entry.subject);
  const due = dueOf(entry);
  return {
    kind: 'homework',
    id: entry.id,
    subject: entry.subject,
    subjectTone: subject.tone,
    subjectIcon: subject.icon,
    title: entry.title,
    details: entry.details,
    dueLabel: due.label,
    dueTone: due.tone,
    footer,
    attachment: entry.attachment,
    done: entry.done,
  };
};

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
  const [tab, setTab] = useState<DiaryTab>('homework');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const { data, isLoading, isError, error, refetch } = useGetDiaryQuery();
  const [markHomework] = useMarkHomeworkMutation();
  const [markNotesRead] = useMarkNotesReadMutation();

  const unreadNotes = data?.unreadNotes ?? 0;
  // The Homework tab is the full day-by-day diary (homework and teacher notes); Notes shows notes only.
  const visible = (data?.entries ?? []).filter((entry) => tab === 'homework' || entry.kind === 'note');

  const onChangeTab = (next: DiaryTab) => {
    setTab(next);
    if (next === 'notes' && unreadNotes > 0) markNotesRead();
  };

  const onToggleDone = async (id: string, done: boolean) => {
    setPendingId(id);
    try {
      await markHomework({ id, done: !done }).unwrap();
    } catch (toggleError) {
      showComingSoon(getErrorMessage(toggleError));
    } finally {
      setPendingId(null);
    }
  };

  return {
    tab,
    tabs: [
      { key: 'homework' as const, label: 'Homework' },
      { key: 'notes' as const, label: 'Notes', badge: unreadNotes },
    ],
    sections: groupByDay(visible),
    emptyMessage: tab === 'homework' ? 'No homework or notes yet.' : 'No notes from teachers yet.',
    pendingId,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onChangeTab,
    onToggleDone,
    onOpenAttachment: () => showComingSoon('Attachments'),
    onReply: () => showComingSoon('Reply to teacher'),
  };
};
