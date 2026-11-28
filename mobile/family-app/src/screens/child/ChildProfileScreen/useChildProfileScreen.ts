import { Linking } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetChildProfileQuery } from '@/redux/api/child/childApi';
import { formatDate } from '@/utils/formatDate';
import { formatMobile } from '@/utils/formatMobile';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ProfileFact } from './types';

export const useChildProfileScreen = () => {
  const { navigation } = useAppNavigation();
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetChildProfileQuery();

  const facts: ProfileFact[] = data
    ? [
        { label: 'Admission no.', value: data.admissionNo },
        { label: 'Roll number', value: String(data.roll) },
        { label: 'Date of birth', value: formatDate(data.dateOfBirth) },
        { label: 'Blood group', value: data.bloodGroup },
        { label: 'House', value: data.house },
        { label: 'Class teacher', value: data.classTeacher },
        { label: 'Transport', value: data.transport },
      ]
    : [];

  return {
    child: data,
    facts,
    guardians: (data?.guardians ?? []).map((g) => ({ ...g, phone: formatMobile(g.mobile) })),
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onOpenAttendance: () => navigation.navigate('Attendance'),
    onOpenResults: () => navigation.navigate('Results'),
    onOpenBus: () => navigation.navigate('BusTracking'),
    onRequestChange: () => toast('Ask the school office to change these details. They are checked against documents.', 'info'),
    onCall: async (mobile: string) => {
      try {
        await Linking.openURL(`tel:${mobile}`);
      } catch {
        toast(`Call ${formatMobile(mobile)}`, 'info');
      }
    },
  };
};
