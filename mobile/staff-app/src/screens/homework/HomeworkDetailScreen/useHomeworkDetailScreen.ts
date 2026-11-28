import { useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useCheckHomeworkMutation, useGetHomeworkDetailQuery } from '@/redux/api/homework/homeworkApi';
import type { HomeworkStudentStatus } from '@/redux/api/homework/types';
import { formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import type { ToneName } from '@/utils/types';

import type { HomeworkDetailScreenProps, StudentFilter } from './types';

export const STATUS: Record<HomeworkStudentStatus, { label: string; tone: ToneName }> = {
  pending: { label: 'Pending', tone: 'warning' },
  submitted: { label: 'Submitted', tone: 'info' },
  checked: { label: 'Checked', tone: 'success' },
};

export const useHomeworkDetailScreen = ({ route }: HomeworkDetailScreenProps) => {
  const toast = useToast();
  const [filter, setFilter] = useState<StudentFilter>('all');
  const { data, isLoading, isError, error, refetch } = useGetHomeworkDetailQuery(route.params.id);
  const [check, { isLoading: isChecking }] = useCheckHomeworkMutation();
  const students = data?.students ?? [];
  const count = (s: HomeworkStudentStatus) => students.filter((st) => st.status === s).length;
  const toCheck = students.filter((s) => s.status === 'submitted');

  const onCheckAll = async () => {
    if (!data || toCheck.length === 0) return;
    try {
      await check({ homeworkId: data.homework.id, studentIds: toCheck.map((s) => s.id) }).unwrap();
      LayoutAnimation.easeInEaseOut();
      toast(`${toCheck.length} marked as checked`);
    } catch (checkError) {
      toast(getErrorMessage(checkError), 'danger');
    }
  };

  return {
    homework: data?.homework,
    due: data ? `Due ${formatWeekday(data.homework.dueDate)}` : '',
    filter,
    filters: [
      { key: 'all' as const, label: 'All', count: students.length },
      { key: 'submitted' as const, label: 'To check', count: count('submitted') },
      { key: 'pending' as const, label: 'Pending', count: count('pending') },
      { key: 'checked' as const, label: 'Checked', count: count('checked') },
    ],
    students: students.filter((s) => filter === 'all' || s.status === filter),
    toCheck: toCheck.length,
    isChecking,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onFilter: (next: StudentFilter) => {
      LayoutAnimation.easeInEaseOut();
      setFilter(next);
    },
    onCheckAll,
    onRemind: () => toast(`Reminder sent to ${count('pending')} families`, 'info'),
  };
};
