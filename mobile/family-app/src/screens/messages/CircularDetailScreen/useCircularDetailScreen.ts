import { useEffect, useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useAnswerCircularMutation, useGetCircularQuery, useMarkCircularReadMutation } from '@/redux/api/messages/messagesApi';
import { useAppSelector } from '@/redux/hooks';
import { categoryStyle } from '@/utils/categoryStyle';
import { formatDate, formatDayTime, formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { CircularDetailScreenProps } from './types';

export const useCircularDetailScreen = ({ route }: CircularDetailScreenProps) => {
  const toast = useToast();
  const isParent = useAppSelector((state) => state.session.user?.role === 'parent');
  const { data, isLoading, isError, error, refetch } = useGetCircularQuery(route.params.id);
  const [markRead] = useMarkCircularReadMutation();
  const [answerCircular, { isLoading: isAnswering }] = useAnswerCircularMutation();
  const [choice, setChoice] = useState<string | null>(null);

  useEffect(() => {
    if (data && !data.read) markRead({ id: data.id });
  }, [data, markRead]);

  const question = data?.question ?? null;

  const onSubmit = async () => {
    if (!data || !choice) return;
    try {
      await answerCircular({ id: data.id, answer: choice }).unwrap();
      toast('Thank you. Your answer was sent to the school.');
    } catch (answerError) {
      toast(getErrorMessage(answerError), 'danger');
    }
  };

  return {
    circular: data,
    style: categoryStyle(data?.category ?? 'notice'),
    sentAt: data ? `${formatDate(data.sentAt)}, ${formatTime(data.sentAt)}` : '',
    question,
    canAnswer: isParent && question !== null && question.answer === null,
    deadline: question ? `Please answer by ${formatDayTime(question.deadline)}` : '',
    answeredLine: question?.answer && question.answeredAt ? `Answered ${formatDate(question.answeredAt)}` : '',
    studentNote: !isParent && question !== null,
    choice,
    isAnswering,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onChoose: setChoice,
    onSubmit,
    onOpenAttachment: () => toast(`${data?.attachment?.name ?? 'File'} saved to Downloads`, 'info'),
  };
};
