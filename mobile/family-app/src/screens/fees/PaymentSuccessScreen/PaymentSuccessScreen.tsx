import React from 'react';
import { Animated, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import KeyValueRow from '@/components/KeyValueRow';
import ScreenContainer from '@/components/ScreenContainer';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { PaymentSuccessScreenProps } from './types';
import { usePaymentSuccessScreen } from './usePaymentSuccessScreen';

const PaymentSuccessScreen = (props: PaymentSuccessScreenProps) => {
  const { receipt, amount, when, checkStyle, onViewReceipt, onDone } = usePaymentSuccessScreen(props);

  return (
    <ScreenContainer edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Animated.View style={[styles.check, checkStyle]}>
          <Ionicons name="checkmark-circle" size={Size.iconBoxLg + Size.icon} color={Color.success} />
        </Animated.View>
        <Text style={styles.title} accessibilityRole="header">
          Payment successful
        </Text>
        <Text style={styles.amount}>{amount}</Text>
        <Text style={styles.sub}>Paid to Demo School Bopal. A receipt was sent by SMS and email.</Text>
      </View>

      {receipt ? (
        <View style={styles.details}>
          <Card>
            <KeyValueRow label="Receipt number" value={receipt.number} />
            <KeyValueRow label="For" value={receipt.items.map((item) => item.title).join(', ')} divider />
            <KeyValueRow label="Paid by" value={`${receipt.method} · ${receipt.payer}`} divider />
            <KeyValueRow label="Transaction" value={receipt.reference} divider />
            <KeyValueRow label="Date" value={when} divider />
          </Card>
        </View>
      ) : null}

      <View style={styles.spacer} />
      <View style={styles.actions}>
        <AppButton title="View receipt" icon="document-text-outline" variant="secondary" onPress={onViewReceipt} />
        <AppButton title="Done" onPress={onDone} />
      </View>
    </ScreenContainer>
  );
};

export default PaymentSuccessScreen;
