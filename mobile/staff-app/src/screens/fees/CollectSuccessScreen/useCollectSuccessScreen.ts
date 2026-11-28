import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useGetReceiptQuery } from '@/redux/api/collection/collectionApi';
import { formatTime } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { MODE_STYLE } from '@/utils/paymentMode';

import type { CollectSuccessScreenProps } from './types';

export const useCollectSuccessScreen = ({ navigation, route }: CollectSuccessScreenProps) => {
  const toast = useToast();
  const { data } = useGetReceiptQuery(route.params.receiptId);
  const scale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(scale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }).start();
  }, [scale]);

  return {
    receipt: data,
    amount: data ? formatRupees(data.amount) : '',
    mode: data ? MODE_STYLE[data.mode].label : '',
    time: data ? formatTime(data.at) : '',
    checkStyle: { transform: [{ scale }] },
    onPrint: () => toast(`Sent ${data?.number ?? 'receipt'} to the counter printer`, 'info'),
    onViewReceipt: () => navigation.replace('ReceiptDetail', { id: route.params.receiptId }),
    onNext: () => navigation.navigate('Main', { screen: 'CollectFees' }),
  };
};
