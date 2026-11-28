import { useState } from 'react';

import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetReceiptsQuery } from '@/redux/api/collection/collectionApi';
import { formatRelativeDay, formatTime } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { MODE_STYLE } from '@/utils/paymentMode';

import type { ModeFilter, ReceiptListRow } from './types';

export const useReceiptsScreen = () => {
  const { navigation } = useAppNavigation();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<ModeFilter>('all');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetReceiptsQuery({ q: search.trim(), mode });

  const rows: ReceiptListRow[] = (data ?? []).map((r) => ({
    id: r.id,
    number: r.number,
    who: `${r.studentName} · ${r.classLabel.replace('Class ', '')}`,
    meta: `${r.number} · ${formatRelativeDay(r.at)} ${formatTime(r.at)}`,
    amount: formatRupees(r.amount),
    icon: MODE_STYLE[r.mode].icon,
    tone: MODE_STYLE[r.mode].tone,
  }));

  return {
    rows,
    search,
    mode,
    modes: [
      { key: 'all' as const, label: 'All' },
      { key: 'cash' as const, label: 'Cash' },
      { key: 'upi' as const, label: 'UPI' },
      { key: 'cheque' as const, label: 'Cheque' },
      { key: 'card' as const, label: 'Card' },
    ],
    total: formatRupees((data ?? []).reduce((sum, r) => sum + r.amount, 0)),
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onSearch: setSearch,
    onMode: setMode,
    onOpen: (id: string) => navigation.navigate('ReceiptDetail', { id }),
  };
};
