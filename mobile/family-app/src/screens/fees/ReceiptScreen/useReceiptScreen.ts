import { Share } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useGetReceiptQuery } from '@/redux/api/fees/feesApi';
import { formatDate, formatTime } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ReceiptScreenProps } from './types';

export const useReceiptScreen = ({ route }: ReceiptScreenProps) => {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetReceiptQuery(route.params.id);

  const onShare = async () => {
    if (!data) return;
    try {
      await Share.share({
        title: `Fee receipt ${data.number}`,
        message: `Demo School Bopal\nFee receipt ${data.number}\n${data.studentName}, ${data.classLabel}\n${data.items
          .map((item) => `${item.title}: ${formatRupees(item.amount)}`)
          .join('\n')}\nTotal: ${formatRupees(data.amount)}\nPaid on ${formatDate(data.paidOn)} by ${data.method} (${data.reference})`,
      });
    } catch {
      toast('Could not open sharing. Please try again.', 'danger');
    }
  };

  return {
    receipt: data,
    total: data ? formatRupees(data.amount) : '',
    paidOn: data ? `${formatDate(data.paidOn)}, ${formatTime(data.paidOn)}` : '',
    items: (data?.items ?? []).map((item) => ({ title: item.title, amount: formatRupees(item.amount) })),
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onShare,
    onDownload: () => toast(`${data?.number.replace(/\//g, '-')}.pdf saved to Downloads`, 'info'),
  };
};
