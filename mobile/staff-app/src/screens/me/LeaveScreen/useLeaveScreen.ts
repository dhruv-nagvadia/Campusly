import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useCancelLeaveMutation, useGetLeavesQuery } from '@/redux/api/me/meApi';
import type { LeaveStatus, LeaveType } from '@/redux/api/me/types';
import { formatShortDate } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import type { ToneName } from '@/utils/types';

import type { LeaveRow } from './types';

const TYPE: Record<LeaveType, string> = { casual: 'Casual leave', sick: 'Sick leave', earned: 'Earned leave' };
const STATUS: Record<LeaveStatus, { label: string; tone: ToneName }> = {
  pending: { label: 'Waiting', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Returned', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const useLeaveScreen = () => {
  const toast = useToast();
  const { navigation } = useAppNavigation();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetLeavesQuery();
  const [cancel, { isLoading: isCancelling, originalArgs }] = useCancelLeaveMutation();

  const rows: LeaveRow[] = (data?.requests ?? []).map((l) => ({
    id: l.id,
    title: `${TYPE[l.type]} · ${l.halfDay ? 'half day' : l.days === 1 ? '1 day' : `${l.days} days`}`,
    dates: l.from === l.to ? formatShortDate(l.from) : `${formatShortDate(l.from)} to ${formatShortDate(l.to)}`,
    reason: l.reason,
    status: l.status,
    statusLabel: STATUS[l.status].label,
    tone: STATUS[l.status].tone,
    decided: l.decidedBy ? `${l.status === 'approved' ? 'Approved' : 'Returned'} by ${l.decidedBy}${l.remark ? `: “${l.remark}”` : ''}` : l.status === 'pending' ? 'Waiting for the Principal' : '',
  }));

  return {
    balance: data?.balance ?? [],
    rows,
    cancellingId: isCancelling ? originalArgs?.id ?? null : null,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onApply: () => navigation.navigate('ApplyLeave'),
    onCancel: async (id: string) => {
      try {
        await cancel({ id }).unwrap();
        toast('Leave request cancelled');
      } catch (cancelError) {
        toast(getErrorMessage(cancelError), 'danger');
      }
    },
  };
};
