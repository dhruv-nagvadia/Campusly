import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import PaymentSheet from '@/components/PaymentSheet';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useFeesScreen } from './useFeesScreen';

const FeesScreen = () => {
  const {
    fees,
    totalDue,
    hasDue,
    dueLabel,
    paidThisYear,
    instalments,
    receipts,
    payFor,
    sheetOpen,
    processing,
    isLoading,
    refreshing,
    errorMessage,
    onRetry,
    onPickChild,
    onOpenPay,
    onClosePay,
    onPay,
    onOpenReceipt,
    onOpenInstalment,
  } = useFeesScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !fees) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRetry}>
      <Pressable accessibilityRole="button" accessibilityLabel="Child profile" onPress={onPickChild} style={styles.childPicker}>
        <Ionicons name="person-outline" size={Size.icon - 2} color={Color.primary} />
        <Text style={styles.childLabel}>{fees.student.shortLabel}</Text>
        <Ionicons name="chevron-forward" size={Size.icon - 2} color={Color.primary} />
      </Pressable>

      <Card>
        <View style={styles.summaryTop}>
          <IconCircle icon="wallet-outline" tone="warning" shape="square" size="lg" />
          <View style={styles.summaryText}>
            <Text style={styles.totalLabel}>Total due</Text>
            <Text style={styles.totalValue}>{totalDue}</Text>
            {dueLabel ? (
              <Pill label={dueLabel} tone="warning" icon="calendar-outline" />
            ) : (
              <Pill label="Nothing due now" tone="success" icon="checkmark-circle-outline" />
            )}
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.paidRow}>
          <Text style={styles.paidLabel}>Paid this year</Text>
          <Text style={styles.paidValue}>{paidThisYear}</Text>
        </View>
        {hasDue ? <AppButton title={`Pay ${totalDue}`} icon="lock-closed" onPress={onOpenPay} /> : null}
        <View style={styles.secure}>
          <Ionicons name="lock-closed-outline" size={Size.iconXs} color={Color.textSecondary} />
          <Text style={styles.secureText}>Secure payment by UPI, card or net banking</Text>
        </View>
      </Card>

      <SectionHeader title="Instalments" />
      <Card padded={false}>
        {instalments.length === 0 ? <Text style={styles.empty}>No instalments for this year yet.</Text> : null}
        {instalments.map((item, index) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${item.statusLabel}`}
            disabled={item.statusLabel === 'Upcoming'}
            onPress={() => onOpenInstalment(item.receiptId)}
            style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
          >
            <IconCircle icon={item.icon} tone={item.tone} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.rowMeta}>{item.meta}</Text>
            </View>
            <View style={styles.rowEnd}>
              <Text style={styles.amount}>{item.amount}</Text>
              <View style={styles.pillEnd}>
                <Pill label={item.statusLabel} tone={item.tone} />
              </View>
            </View>
          </Pressable>
        ))}
      </Card>

      <SectionHeader title="Receipts" />
      <Card padded={false}>
        {receipts.length === 0 ? <Text style={styles.empty}>No receipts yet.</Text> : null}
        {receipts.map((receipt, index) => (
          <Pressable
            key={receipt.id}
            accessibilityRole="button"
            accessibilityLabel={`Receipt ${receipt.number}`}
            onPress={() => onOpenReceipt(receipt.id)}
            style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
          >
            <IconCircle icon="document-text-outline" tone="info" />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{receipt.number}</Text>
              <Text style={styles.rowMeta}>{receipt.meta}</Text>
            </View>
            <Ionicons name="chevron-forward" size={Size.icon - 2} color={Color.textMuted} />
          </Pressable>
        ))}
      </Card>

      <PaymentSheet visible={sheetOpen} amount={totalDue} forWhat={payFor} processing={processing} onPay={onPay} onClose={onClosePay} />
    </ScreenContainer>
  );
};

export default FeesScreen;
