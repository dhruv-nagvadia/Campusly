import React from 'react';
import { Animated, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import KeyValueRow from '@/components/KeyValueRow';
import ScreenContainer from '@/components/ScreenContainer';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { CollectSuccessScreenProps } from './types';
import { useCollectSuccessScreen } from './useCollectSuccessScreen';

const CollectSuccessScreen = (props: CollectSuccessScreenProps) => {
  const { receipt, amount, mode, time, checkStyle, onPrint, onViewReceipt, onNext } = useCollectSuccessScreen(props);

  return (
    <ScreenContainer edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Animated.View style={[styles.check, checkStyle]}>
          <Ionicons name="checkmark-circle" size={Size.iconBoxLg + Size.icon} color={Color.success} />
        </Animated.View>
        <Text style={styles.title} accessibilityRole="header">
          Payment collected
        </Text>
        <Text style={styles.amount}>{amount}</Text>
        <Text style={styles.sub}>The parent gets the receipt by SMS.</Text>
      </View>
      {receipt ? (
        <View style={styles.details}>
          <Card>
            <KeyValueRow label="Receipt number" value={receipt.number} />
            <KeyValueRow label="Student" value={`${receipt.studentName} · ${receipt.classLabel}`} divider />
            <KeyValueRow label="For" value={receipt.items.map((i) => i.title).join(', ')} divider />
            <KeyValueRow label="Mode" value={receipt.reference ? `${mode} · ${receipt.reference}` : mode} divider />
            <KeyValueRow label="Time" value={time} divider />
          </Card>
        </View>
      ) : null}
      <View style={styles.spacer} />
      <View style={styles.actions}>
        <AppButton title="Print receipt" icon="print-outline" variant="secondary" onPress={onPrint} />
        <AppButton title="View receipt" icon="document-text-outline" variant="secondary" onPress={onViewReceipt} />
        <AppButton title="Collect next payment" onPress={onNext} />
      </View>
    </ScreenContainer>
  );
};

export default CollectSuccessScreen;
