import { useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetCollectionSummaryQuery, useHandOverCashMutation } from '@/redux/api/collection/collectionApi';
import { useAppSelector } from '@/redux/hooks';
import { formatTime } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { MODE_STYLE } from '@/utils/paymentMode';

import type { DayBar, ModeRow, ReceiptRow } from './types';

/** "₹ 1.5 L" style for chart labels. */
const short = (amount: number) => (amount >= 100000 ? `₹${(amount / 100000).toFixed(1)}L` : `₹${Math.round(amount / 1000)}k`);

export const useCollectionScreen = () => {
  const toast = useToast();
  const { navigation, openTab } = useAppNavigation();
  const isCashier = useAppSelector((state) => state.session.user?.role === 'cashier');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetCollectionSummaryQuery();
  const [handOver, { isLoading: isHanding }] = useHandOverCashMutation();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const total = data?.total ?? 0;
  const modes: ModeRow[] = (data?.byMode ?? []).map((m) => ({
    mode: m.mode,
    label: m.label,
    amount: formatRupees(m.amount),
    count: `${m.count} receipts`,
    ratio: total ? m.amount / total : 0,
    icon: MODE_STYLE[m.mode].icon,
    tone: MODE_STYLE[m.mode].tone,
  }));
  const max = Math.max(1, ...(data?.week ?? []).map((d) => d.amount));
  const week: DayBar[] = (data?.week ?? []).map((d) => ({ day: d.day, amount: short(d.amount), ratio: d.amount / max, today: d.day === 'Today' }));
  const recent: ReceiptRow[] = (data?.recent ?? []).map((r) => ({
    id: r.id,
    number: r.number,
    who: `${r.studentName} · ${r.classLabel.replace('Class ', '')}`,
    amount: formatRupees(r.amount),
    time: formatTime(r.at),
    icon: MODE_STYLE[r.mode].icon,
    tone: MODE_STYLE[r.mode].tone,
  }));

  return {
    summary: data,
    total: formatRupees(total),
    cashInHand: formatRupees(data?.cashInHand ?? 0),
    handedOver: data?.handedOverAt ? `Handed over at ${formatTime(data.handedOverAt)}` : null,
    modes,
    week,
    recent,
    confirmOpen,
    isHanding,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onAskHandOver: () => setConfirmOpen(true),
    onCancelHandOver: () => setConfirmOpen(false),
    onHandOver: async () => {
      try {
        await handOver().unwrap();
        setConfirmOpen(false);
        toast('Cash handed over to the accounts office');
      } catch (handError) {
        toast(getErrorMessage(handError), 'danger');
      }
    },
    onOpenReceipt: (id: string) => navigation.navigate('ReceiptDetail', { id }),
    onAllReceipts: () => (isCashier ? openTab('Receipts') : navigation.navigate('AllReceipts')),
  };
};
