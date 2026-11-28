import type { HomeworkEntry } from '@/redux/api/diary/types';
import { daysFromToday, formatTime, formatWeekday } from '@/utils/formatDate';
import { subjectStyle } from '@/utils/subjectStyle';
import type { HomeworkCardData, ToneName } from '@/utils/types';

export const dueOf = (item: HomeworkEntry): { label: string; tone: ToneName } => {
  if (item.done) return { label: 'Done', tone: 'success' };
  const diff = daysFromToday(item.dueDate);
  if (diff < 0) return { label: 'Overdue', tone: 'danger' };
  if (diff === 0) return { label: 'Due today', tone: 'warning' };
  if (diff === 1) return { label: 'Due tomorrow', tone: 'warning' };
  return { label: `Due ${formatWeekday(item.dueDate)}`, tone: 'neutral' };
};

export const toHomeworkCard = (entry: HomeworkEntry): HomeworkCardData => {
  const subject = subjectStyle(entry.subject);
  const due = dueOf(entry);
  return {
    id: entry.id,
    subject: entry.subject,
    subjectTone: subject.tone,
    subjectIcon: subject.icon,
    title: entry.title,
    details: entry.details,
    dueLabel: due.label,
    dueTone: due.tone,
    footer: `${entry.teacherName} · ${formatTime(entry.postedAt)}`,
    attachment: entry.attachment,
    done: entry.done,
  };
};
