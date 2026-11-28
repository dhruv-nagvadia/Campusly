import { useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useDecideApprovalMutation, useGetApprovalsQuery } from '@/redux/api/approvals/approvalsApi';
import type { ApprovalType } from '@/redux/api/approvals/types';
import { formatDate, formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import type { ToneName } from '@/utils/types';

import type { ApprovalDetailScreenProps, HistoryStep } from './types';

const TYPE: Record<ApprovalType, { label: string; tone: ToneName }> = {
  leave: { label: 'Leave', tone: 'warning' },
  fee_concession: { label: 'Fee concession', tone: 'purple' },
  marks_change: { label: 'Marks change', tone: 'info' },
  other: { label: 'Other', tone: 'neutral' },
};

const at = (iso: string) => `${formatDate(iso)}, ${formatTime(iso)}`;

export const useApprovalDetailScreen = ({ navigation, route }: ApprovalDetailScreenProps) => {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetApprovalsQuery();
  const [decide, { isLoading: isDeciding, originalArgs }] = useDecideApprovalMutation();
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const item = data?.items.find((a) => a.id === route.params.id);

  const history: HistoryStep[] = item
    ? [
        { key: 'asked', label: `Asked by ${item.requester.name}`, when: at(item.requestedAt), done: true },
        {
          key: 'decided',
          label: item.status === 'waiting' ? 'Waiting for you' : item.status === 'approved' ? 'Approved by you' : 'Returned by you',
          when: item.decidedAt ? at(item.decidedAt) : '',
          done: item.status !== 'waiting',
        },
      ]
    : [];

  const onApprove = async () => {
    if (!item) return;
    try {
      await decide({ id: item.id, decision: 'approve' }).unwrap();
      toast('Approved. The requester is told right away.');
      navigation.goBack();
    } catch (approveError) {
      toast(getErrorMessage(approveError), 'danger');
    }
  };

  const onConfirmReturn = async (remark: string) => {
    if (!item) return;
    setReturnError(null);
    try {
      await decide({ id: item.id, decision: 'return', remark }).unwrap();
      setReturnOpen(false);
      toast('Returned with your remark', 'info');
      navigation.goBack();
    } catch (returnFailure) {
      setReturnError(getErrorMessage(returnFailure));
    }
  };

  return {
    item,
    type: item ? TYPE[item.type] : null,
    history,
    returnOpen,
    returnError,
    approving: isDeciding && originalArgs?.decision === 'approve',
    returning: isDeciding && originalArgs?.decision === 'return',
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : !isLoading && !item ? 'This request was withdrawn.' : null,
    onRetry: refetch,
    onApprove,
    onOpenReturn: () => setReturnOpen(true),
    onCloseReturn: () => setReturnOpen(false),
    onConfirmReturn,
  };
};
