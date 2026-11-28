import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import KeyValueRow from '@/components/KeyValueRow';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';

import { styles } from './styles';
import type { ReceiptDetailScreenProps } from './types';
import { useReceiptDetailScreen } from './useReceiptDetailScreen';

const ReceiptDetailScreen = (props: ReceiptDetailScreenProps) => {
  const { receipt, total, paidOn, mode, items, isLoading, errorMessage, onRetry, onShare, onPrint } = useReceiptDetailScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !receipt) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <View style={styles.paper}>
        <View style={styles.band}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>C</Text>
          </View>
          <View>
            <Text style={styles.school}>Demo School Bopal</Text>
            <Text style={styles.schoolSub}>Demo Education Trust · Ahmedabad</Text>
          </View>
        </View>
        <View style={styles.body}>
          <View style={styles.stamp}>
            <Pill label="Paid" tone="success" icon="checkmark-circle" />
          </View>
          <KeyValueRow label="Receipt number" value={receipt.number} />
          <KeyValueRow label="Date" value={paidOn} />
          <KeyValueRow label="Student" value={`${receipt.studentName}\n${receipt.classLabel}`} />
          <KeyValueRow label="Parent" value={receipt.parentName} />
          <Text style={styles.sectionTitle}>Fee details</Text>
          {items.map((item, index) => (
            <KeyValueRow key={item.title} label={item.title} value={item.amount} divider={index > 0} />
          ))}
          <KeyValueRow label="Total" value={total} strong divider />
          <Text style={styles.sectionTitle}>Payment</Text>
          <KeyValueRow label="Mode" value={mode} />
          {receipt.reference ? <KeyValueRow label="Reference" value={receipt.reference} /> : null}
          <KeyValueRow label="Collected by" value={receipt.collectedBy} />
        </View>
        <Text style={styles.footer}>This is a computer-generated receipt and needs no signature.</Text>
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <AppButton title="Print" variant="secondary" icon="print-outline" onPress={onPrint} />
        </View>
        <View style={styles.action}>
          <AppButton title="Share" icon="share-outline" onPress={onShare} />
        </View>
      </View>
    </ScreenContainer>
  );
};

export default ReceiptDetailScreen;
