import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useAcknowledgeResultMutation, useGetResultQuery, useRequestRecheckMutation } from '@/redux/api/results/resultsApi';
import { useAppSelector } from '@/redux/hooks';
import { formatDate } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ResultDetailScreenProps, SubjectRow } from './types';

const RECHECK_MIN = 10;

export const useResultDetailScreen = ({ navigation, route }: ResultDetailScreenProps) => {
  const toast = useToast();
  const isParent = useAppSelector((state) => state.session.user?.role === 'parent');
  const { data, isLoading, isError, error, refetch } = useGetResultQuery(route.params.id);
  const [acknowledge, { isLoading: isAcknowledging }] = useAcknowledgeResultMutation();
  const [requestRecheck, { isLoading: isRequesting }] = useRequestRecheckMutation();
  const [recheckOpen, setRecheckOpen] = useState(false);
  const [recheckSubject, setRecheckSubject] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (data) navigation.setOptions({ title: data.title });
  }, [data, navigation]);

  const subjects: SubjectRow[] = (data?.subjects ?? []).map((s) => ({
    subject: s.subject,
    score: `${s.marks} / ${s.max}`,
    grade: s.grade,
    ratio: s.marks / s.max,
    recheck: data?.recheckSubjects.includes(s.subject) ?? false,
  }));
  const total = data ? data.subjects.reduce((sum, s) => sum + s.marks, 0) : 0;
  const max = data ? data.subjects.reduce((sum, s) => sum + s.max, 0) : 0;

  const onAcknowledge = async () => {
    if (!data) return;
    try {
      await acknowledge(data.id).unwrap();
      toast('Thank you. The class teacher can see you have seen the result.');
    } catch (ackError) {
      toast(getErrorMessage(ackError), 'danger');
    }
  };

  const onSubmitRecheck = async (reason: string) => {
    if (!data || !recheckSubject) return;
    try {
      await requestRecheck({ id: data.id, subject: recheckSubject, reason }).unwrap();
      setRecheckOpen(false);
      setRecheckSubject(null);
      toast(`Re-check asked for ${recheckSubject}. The school will reply in 3 working days.`);
    } catch (recheckError) {
      toast(getErrorMessage(recheckError), 'danger');
    }
  };

  return {
    result: data,
    subjects,
    totalLine: `${total} / ${max} marks`,
    published: data ? `Published ${formatDate(data.publishedOn)}` : '',
    acknowledgedLine: data?.acknowledgedAt ? `You acknowledged this on ${formatDate(data.acknowledgedAt)}` : '',
    isParent,
    recheckOpen,
    recheckSubject,
    recheckMin: RECHECK_MIN,
    isAcknowledging,
    isRequesting,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onAcknowledge,
    onOpenRecheck: () => setRecheckOpen(true),
    onCloseRecheck: () => {
      setRecheckOpen(false);
      setRecheckSubject(null);
    },
    onPickSubject: setRecheckSubject,
    onSubmitRecheck,
  };
};
