import { useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetFeesQuery, usePayFeesMutation } from '@/redux/api/fees/feesApi';
import type { FeeInstalment, InstalmentStatus, PaymentMethod } from '@/redux/api/fees/types';
import { formatDate } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { InstalmentRow, ReceiptRow, StatusStyle } from './types';

const PROCESSING_MS = 1400;

const STATUS: Record<InstalmentStatus, StatusStyle> = {
  paid: { label: 'Paid', tone: 'success', icon: 'checkmark-circle-outline' },
  due: { label: 'Due', tone: 'warning', icon: 'time-outline' },
  overdue: { label: 'Overdue', tone: 'danger', icon: 'alert-circle-outline' },
  upcoming: { label: 'Upcoming', tone: 'info', icon: 'calendar-outline' },
};

const toRow = (item: FeeInstalment): InstalmentRow => ({
  id: item.id,
  receiptId: item.receiptId,
  title: item.title,
  meta: item.paidOn ? `Paid on ${formatDate(item.paidOn)}` : `Due ${formatDate(item.dueDate)}`,
  amount: formatRupees(item.amount),
  statusLabel: STATUS[item.status].label,
  tone: STATUS[item.status].tone,
  icon: STATUS[item.status].icon,
});

export const useFeesScreen = () => {
  const { navigation } = useAppNavigation();
  const toast = useToast();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetFeesQuery();
  const [payFees] = usePayFeesMutation();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const dueNow = (data?.instalments ?? []).filter((item) => item.status === 'due' || item.status === 'overdue');

  const onPay = async (method: PaymentMethod) => {
    setProcessing(true);
    try {
      // A short pause like a real payment gateway, so the demo feels right.
      await new Promise<void>((resolve) => {
        setTimeout(() => resolve(), PROCESSING_MS);
      });
      const { receiptId } = await payFees({ instalmentIds: dueNow.map((item) => item.id), method }).unwrap();
      setSheetOpen(false);
      navigation.navigate('PaymentSuccess', { receiptId });
    } catch (payError) {
      toast(getErrorMessage(payError), 'danger');
    } finally {
      setProcessing(false);
    }
  };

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
    payFor: dueNow.map((item) => item.title).join(', '),
    sheetOpen,
    processing,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onPickChild: () => navigation.navigate('ChildProfile'),
    onOpenPay: () => setSheetOpen(true),
    onClosePay: () => setSheetOpen(false),
    onPay,
    onOpenReceipt: (id: string) => navigation.navigate('Receipt', { id }),
    onOpenInstalment: (receiptId: string | null) => {
      if (receiptId) navigation.navigate('Receipt', { id: receiptId });
      else setSheetOpen(true);
    },
  };
};
