import { useGetFeesQuery } from '@/redux/api/fees/feesApi';
import type { FeeInstalment, InstalmentStatus } from '@/redux/api/fees/types';
import { formatDate } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { showComingSoon } from '@/utils/showComingSoon';

import type { InstalmentRow, ReceiptRow, StatusStyle } from './types';

const STATUS: Record<InstalmentStatus, StatusStyle> = {
  paid: { label: 'Paid', tone: 'success', icon: 'checkmark-circle-outline' },
  due: { label: 'Due', tone: 'warning', icon: 'time-outline' },
  overdue: { label: 'Overdue', tone: 'danger', icon: 'alert-circle-outline' },
  upcoming: { label: 'Upcoming', tone: 'info', icon: 'calendar-outline' },
};

const toRow = (item: FeeInstalment): InstalmentRow => ({
  id: item.id,
  title: item.title,
  meta: item.paidOn ? `Paid on ${formatDate(item.paidOn)}` : `Due ${formatDate(item.dueDate)}`,
  amount: formatRupees(item.amount),
  statusLabel: STATUS[item.status].label,
  tone: STATUS[item.status].tone,
  icon: STATUS[item.status].icon,
});

export const useFeesScreen = () => {
  const { data, isLoading, isError, error, refetch } = useGetFeesQuery();

  const receipts: ReceiptRow[] = (data?.receipts ?? []).map((receipt) => ({
    id: receipt.id,
    number: receipt.number,
    meta: `${formatDate(receipt.paidOn)} · ${formatRupees(receipt.amount)}`,
  }));

  return {
    fees: data,
    totalDue: formatRupees(data?.totalDue ?? 0),
    hasDue: (data?.totalDue ?? 0) > 0,
    dueLabel: data?.nextDueDate ? `Due ${formatDate(data.nextDueDate)}` : null,
    paidThisYear: formatRupees(data?.paidThisYear ?? 0),
    instalments: (data?.instalments ?? []).map(toRow),
    receipts,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onPickChild: () => showComingSoon('Choose a child'),
    onPay: () => showComingSoon('Online payment'),
    onDownloadReceipt: () => showComingSoon('Receipt download'),
  };
};
