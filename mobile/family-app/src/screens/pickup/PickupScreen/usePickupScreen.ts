import { useToast } from '@/hooks/useToast';
import { useDecidePickupMutation, useGetPickupQuery } from '@/redux/api/pickup/pickupApi';
import { formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { PickupScreenProps } from './types';

export const usePickupScreen = ({ route }: PickupScreenProps) => {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetPickupQuery(route.params.id);
  const [decide, { isLoading: isDeciding, originalArgs }] = useDecidePickupMutation();

  const onDecide = async (decision: 'approve' | 'decline') => {
    if (!data) return;
    try {
      await decide({ id: data.id, decision }).unwrap();
      toast(decision === 'approve' ? 'Approved. Share the code with the guard if asked.' : 'Declined. Aarav stays in class.', decision === 'approve' ? 'success' : 'info');
    } catch (decideError) {
      toast(getErrorMessage(decideError), 'danger');
    }
  };

  return {
    pickup: data,
    pickupTime: data ? `Today, ${formatTime(data.pickupAt)}` : '',
    requestedAt: data ? formatTime(data.requestedAt) : '',
    codeDigits: data?.releaseCode ? data.releaseCode.split('') : [],
    approving: isDeciding && originalArgs?.decision === 'approve',
    declining: isDeciding && originalArgs?.decision === 'decline',
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onApprove: () => onDecide('approve'),
    onDecline: () => onDecide('decline'),
  };
};
