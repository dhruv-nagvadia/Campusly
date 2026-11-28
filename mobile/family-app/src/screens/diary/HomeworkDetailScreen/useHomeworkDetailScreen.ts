import { useToast } from '@/hooks/useToast';
import { useGetHomeworkQuery, useMarkHomeworkMutation } from '@/redux/api/diary/diaryApi';
import { formatDate, formatTime, formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { dueOf } from '@/utils/homeworkView';
import { subjectStyle } from '@/utils/subjectStyle';

import type { HomeworkDetailScreenProps } from './types';

export const useHomeworkDetailScreen = ({ route }: HomeworkDetailScreenProps) => {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetHomeworkQuery(route.params.id);
  const [markHomework, { isLoading: isSaving }] = useMarkHomeworkMutation();

  const onToggle = async () => {
    if (!data) return;
    try {
      await markHomework({ id: data.id, done: !data.done }).unwrap();
      toast(data.done ? 'Marked as not done' : 'Nice! Homework marked done');
    } catch (toggleError) {
      toast(getErrorMessage(toggleError), 'danger');
    }
  };

  return {
    homework: data,
    subject: subjectStyle(data?.subject ?? ''),
    due: data ? dueOf(data) : null,
    dueDate: data ? formatWeekday(data.dueDate) : '',
    posted: data ? `${formatDate(data.postedAt)}, ${formatTime(data.postedAt)}` : '',
    isSaving,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onToggle,
    onOpenAttachment: () => toast(`${data?.attachment?.name ?? 'File'} saved to Downloads`, 'info'),
  };
};
