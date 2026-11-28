import { useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetTripQuery, useMarkRiderMutation, useReachNextStopMutation, useSendSosMutation } from '@/redux/api/trip/tripApi';
import type { RiderStatus } from '@/redux/api/trip/types';
import { formatDate, formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

export const useTripScreen = () => {
  const toast = useToast();
  const { navigation } = useAppNavigation();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetTripQuery();
  const [markRider, { originalArgs: markingArgs, isLoading: isMarking }] = useMarkRiderMutation();
  const [reachNext, { isLoading: isMoving }] = useReachNextStopMutation();
  const [sendSos, { isLoading: isSending }] = useSendSosMutation();
  const [sosOpen, setSosOpen] = useState(false);

  const current = data?.stops[data.currentIndex];
  const next = data?.stops[data.currentIndex + 1];
  const waiting = (data?.studentsAtStop ?? []).filter((s) => s.status === 'waiting').length;

  const onMark = async (studentId: string, status: RiderStatus) => {
    try {
      await markRider({ studentId, status }).unwrap();
      LayoutAnimation.easeInEaseOut();
    } catch (markError) {
      toast(getErrorMessage(markError), 'danger');
    }
  };

  const onNext = async () => {
    try {
      const result = await reachNext().unwrap();
      LayoutAnimation.easeInEaseOut();
      toast(result.finished ? 'Reached school. Trip complete!' : `Reached ${next?.name ?? 'the next stop'}. Parents are told.`);
    } catch (nextError) {
      toast(getErrorMessage(nextError), 'danger');
    }
  };

  const onSos = async () => {
    try {
      await sendSos().unwrap();
      setSosOpen(false);
      toast('School alerted. The Principal and transport desk will call you.', 'danger');
    } catch (sosError) {
      toast(getErrorMessage(sosError), 'danger');
    }
  };

  return {
    trip: data,
    current,
    nextName: next?.name ?? '',
    stopLine: data ? `Stop ${data.currentIndex + 1} of ${data.stops.length}` : '',
    progress: data ? data.currentIndex / (data.stops.length - 1) : 0,
    waiting,
    papers: data ? `Vehicle papers valid till ${formatDate(data.papersValidTill)}` : '',
    sosLine: data?.sosSentAt ? `SOS sent at ${formatTime(data.sosSentAt)}` : null,
    markingId: isMarking ? markingArgs?.studentId ?? null : null,
    sosOpen,
    isMoving,
    isSending,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onMark,
    onNext,
    onOpenRoute: () => navigation.navigate('TripRoute'),
    onOpenSos: () => setSosOpen(true),
    onCloseSos: () => setSosOpen(false),
    onSos,
  };
};
