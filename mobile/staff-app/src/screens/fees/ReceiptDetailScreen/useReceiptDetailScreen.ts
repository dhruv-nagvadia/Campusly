import { Share } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useGetReceiptQuery } from '@/redux/api/collection/collectionApi';
import { formatDate, formatTime } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { MODE_STYLE } from '@/utils/paymentMode';

import type { ReceiptDetailScreenProps } from './types';

export const useReceiptDetailScreen = ({ route }: ReceiptDetailScreenProps) => {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useGetReceiptQuery(route.params.id);

  const onShare = async () => {
    if (!data) return;
    try {
      await Share.share({
        title: `Fee receipt ${data.number}`,
        message: `Demo School Bopal\nFee receipt ${data.number}\n${data.studentName}, ${data.classLabel}\n${data.items
          .map((i) => `${i.title}: ${formatRupees(i.amount)}`)
          .join('\n')}\nTotal: ${formatRupees(data.amount)}\nPaid by ${MODE_STYLE[data.mode].label}${data.reference ? ` (${data.reference})` : ''}`,
      });
    } catch {
      toast('Could not open sharing. Please try again.', 'danger');
    }
  };

  return {
    receipt: data,
    total: data ? formatRupees(data.amount) : '',
    paidOn: data ? `${formatDate(data.at)}, ${formatTime(data.at)}` : '',
    mode: data ? MODE_STYLE[data.mode].label : '',
    items: (data?.items ?? []).map((i) => ({ title: i.title, amount: formatRupees(i.amount) })),
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onShare,
    onPrint: () => toast(`Sent ${data?.number} to the counter printer`, 'info'),
  };
};
