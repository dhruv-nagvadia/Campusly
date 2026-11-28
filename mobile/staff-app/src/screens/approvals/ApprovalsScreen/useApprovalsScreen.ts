import { useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useDecideApprovalMutation, useGetApprovalsQuery } from '@/redux/api/approvals/approvalsApi';
import type { ApprovalRequest, ApprovalType } from '@/redux/api/approvals/types';
import { formatAgo, formatRelativeDay } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ApprovalCardView, ApprovalFilter, ApprovalsTab, ReturnTarget, TypeStyle } from './types';

export const REMARK_MIN = 10;
export const REMARK_MAX = 500;

const TYPES: Record<ApprovalType, TypeStyle> = {
  leave: { label: 'Leave', filterLabel: 'Leave', tone: 'warning' },
  fee_concession: { label: 'Fee concession', filterLabel: 'Fee concession', tone: 'purple' },
  marks_change: { label: 'Marks change', filterLabel: 'Marks change', tone: 'info' },
  other: { label: 'Other', filterLabel: 'Others', tone: 'neutral' },
};

const toView = (item: ApprovalRequest): ApprovalCardView => ({
  id: item.id,
  typeLabel: TYPES[item.type].label,
  typeTone: TYPES[item.type].tone,
  time: formatAgo(item.requestedAt),
  title: item.title,
  detail: item.detail,
  requester: item.requester,
  status: item.status,
  outcome:
    item.status === 'waiting' || !item.decidedAt
      ? null
      : {
          label: `${item.status === 'approved' ? 'Approved' : 'Returned'} · ${formatRelativeDay(item.decidedAt)}`,
          tone: item.status === 'approved' ? 'success' : 'danger',
        },
  remark: item.remark,
});

export const useApprovalsScreen = () => {
  const toast = useToast();
  const { navigation } = useAppNavigation();
  const [tab, setTab] = useState<ApprovalsTab>('waiting');
  const [filter, setFilter] = useState<ApprovalFilter>('all');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [returning, setReturning] = useState<ReturnTarget | null>(null);
  const [returnError, setReturnError] = useState<string | null>(null);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetApprovalsQuery();
  const [decide, { isLoading: isDeciding }] = useDecideApprovalMutation();

  const all = data?.items ?? [];
  const waiting = all.filter((item) => item.status === 'waiting');
  const done = all.filter((item) => item.status !== 'waiting');
  const inTab = tab === 'waiting' ? waiting : done;
  const countOf = (type: ApprovalType) => inTab.filter((item) => item.type === type).length;

  const filters = [
    { key: 'all' as const, label: 'All' },
    ...(Object.keys(TYPES) as ApprovalType[]).map((type) => ({ key: type, label: TYPES[type].filterLabel, count: countOf(type) })),
  ];

  const onApprove = async (id: string) => {
    setPendingId(id);
    try {
      await decide({ id, decision: 'approve' }).unwrap();
      LayoutAnimation.easeInEaseOut();
      toast('Approved. The requester is told right away.');
    } catch (approveError) {
      toast(getErrorMessage(approveError), 'danger');
    } finally {
      setPendingId(null);
    }
  };

  const onConfirmReturn = async (remark: string) => {
    if (!returning) return;
    setReturnError(null);
    try {
      await decide({ id: returning.id, decision: 'return', remark }).unwrap();
      setReturning(null);
      LayoutAnimation.easeInEaseOut();
      toast('Returned with your remark', 'info');
    } catch (returnFailure) {
      setReturnError(getErrorMessage(returnFailure));
    }
  };

  return {
    tab,
    tabs: [
      { key: 'waiting' as const, label: 'Waiting', badge: waiting.length },
      { key: 'done' as const, label: 'Done' },
    ],
    filter,
    filters,
    cards: inTab.filter((item) => filter === 'all' || item.type === filter).map(toView),
    emptyMessage:
      tab === 'waiting'
        ? filter === 'all'
          ? 'Nothing is waiting for you.'
          : 'Nothing of this type is waiting.'
        : 'Nothing decided yet.',
    pendingId,
    returning,
    returnError,
    isReturning: isDeciding && returning !== null,
    isLoading,
    refreshing: isFetching && !isLoading,
    onOpen: (id: string) => navigation.navigate('ApprovalDetail', { id }),
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onChangeTab: (next: ApprovalsTab) => {
      setTab(next);
      setFilter('all');
    },
    onChangeFilter: setFilter,
    onApprove,
    onStartReturn: (target: ReturnTarget) => {
      setReturnError(null);
      setReturning(target);
    },
    onCancelReturn: () => setReturning(null),
    onConfirmReturn,
  };
};
