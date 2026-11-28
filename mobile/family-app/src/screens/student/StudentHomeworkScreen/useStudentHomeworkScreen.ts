import { useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetDiaryQuery, useMarkHomeworkMutation } from '@/redux/api/diary/diaryApi';
import type { HomeworkEntry } from '@/redux/api/diary/types';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { toHomeworkCard } from '@/utils/homeworkView';

import type { HomeworkFilter } from './types';

export const useStudentHomeworkScreen = () => {
  const { navigation } = useAppNavigation();
  const toast = useToast();
  const [filter, setFilter] = useState<HomeworkFilter>('todo');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetDiaryQuery();
  const [markHomework] = useMarkHomeworkMutation();

  const all = (data?.entries ?? []).filter((entry): entry is HomeworkEntry => entry.kind === 'homework');
  const todo = all.filter((item) => !item.done).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const done = all.filter((item) => item.done);

  const onToggleDone = async (id: string, isDone: boolean) => {
    setPendingId(id);
    try {
      await markHomework({ id, done: !isDone }).unwrap();
      LayoutAnimation.easeInEaseOut();
      toast(isDone ? 'Moved back to To do' : 'Well done! Homework finished');
    } catch (toggleError) {
      toast(getErrorMessage(toggleError), 'danger');
    } finally {
      setPendingId(null);
    }
  };

  return {
    filter,
    filters: [
      { key: 'todo' as const, label: 'To do', badge: todo.length },
      { key: 'done' as const, label: 'Done' },
    ],
    cards: (filter === 'todo' ? todo : done).map(toHomeworkCard),
    pendingId,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onChangeFilter: (next: HomeworkFilter) => {
      LayoutAnimation.easeInEaseOut();
      setFilter(next);
    },
    onToggleDone,
    onOpen: (id: string) => navigation.navigate('HomeworkDetail', { id }),
    onOpenAttachment: (name: string) => toast(`${name} saved to Downloads`, 'info'),
  };
};
