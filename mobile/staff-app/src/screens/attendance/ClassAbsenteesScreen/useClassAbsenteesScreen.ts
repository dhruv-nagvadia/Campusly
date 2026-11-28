import { useLayoutEffect } from 'react';
import { Linking } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useGetSchoolAttendanceQuery } from '@/redux/api/schoolAttendance/schoolAttendanceApi';
import { formatMobile } from '@/utils/formatMobile';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ClassAbsenteesScreenProps } from './types';

export const useClassAbsenteesScreen = ({ navigation, route }: ClassAbsenteesScreenProps) => {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetSchoolAttendanceQuery();
  const item = data?.classes.find((c) => c.id === route.params.id);

  useLayoutEffect(() => {
    if (item) navigation.setOptions({ title: item.classLabel });
  }, [item, navigation]);

  return {
    item,
    absentees: (item?.absentees ?? []).map((a) => ({ ...a, phone: formatMobile(a.parentMobile) })),
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onCall: async (mobile: string) => {
      try {
        await Linking.openURL(`tel:${mobile}`);
      } catch {
        toast(`Call ${formatMobile(mobile)}`, 'info');
      }
    },
    onNotifyAll: () => toast(`Absence SMS sent to ${item?.absentees.length ?? 0} families`),
  };
};
