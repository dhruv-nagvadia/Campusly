import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { useGetReceiptQuery } from '@/redux/api/fees/feesApi';
import { formatDate, formatTime } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';

import type { PaymentSuccessScreenProps } from './types';

export const usePaymentSuccessScreen = ({ navigation, route }: PaymentSuccessScreenProps) => {
  const { data } = useGetReceiptQuery(route.params.receiptId);
  const scale = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    Animated.spring(scale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }).start();
  }, [scale]);

  return {
    receipt: data,
    amount: data ? formatRupees(data.amount) : '',
    when: data ? `${formatDate(data.paidOn)}, ${formatTime(data.paidOn)}` : '',
    checkStyle: { transform: [{ scale: scale.interpolate({ inputRange: [0, 1], outputRange: [0, 1], easing: Easing.out(Easing.back(2)) }) }] },
    onViewReceipt: () => navigation.replace('Receipt', { id: route.params.receiptId }),
    onDone: () => navigation.navigate('Main', { screen: 'Fees' }),
  };
};
