import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import BottomSheet from '@/components/BottomSheet';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { CHART_HEIGHT, styles } from './styles';
import { useCollectionScreen } from './useCollectionScreen';

const CollectionScreen = () => {
  const {
    summary,
    total,
    cashInHand,
    handedOver,
    modes,
    week,
    recent,
    confirmOpen,
    isHanding,
    isLoading,
    refreshing,
    errorMessage,
    onRefresh,
    onAskHandOver,
    onCancelHandOver,
    onHandOver,
    onOpenReceipt,
    onAllReceipts,
  } = useCollectionScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !summary) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRefresh} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>
          {summary.dateLabel} · {summary.scopeLabel}
        </Text>
        <Text style={styles.heroAmount}>{total}</Text>
        <Text style={styles.heroMeta}>{summary.receipts} receipts</Text>
      </View>

      <Card>
        <View style={styles.cash}>
          <IconCircle icon="wallet-outline" tone="success" shape="square" />
          <View style={styles.cashText}>
            <Text style={styles.meta}>Cash in hand</Text>
            <Text style={styles.cashAmount}>{cashInHand}</Text>
            {handedOver ? <Text style={styles.meta}>{handedOver}</Text> : null}
          </View>
          {summary.canHandOver ? <AppButton title="Hand over" size="sm" onPress={onAskHandOver} /> : handedOver ? <Pill label="Handed over" tone="success" /> : null}
        </View>
      </Card>

      <SectionHeader title="By payment mode" />
      <Card>
        {modes.map((m) => (
          <View key={m.mode} style={styles.mode}>
            <View style={styles.modeTop}>
              <IconCircle icon={m.icon} tone={m.tone} />
              <View style={styles.modeText}>
                <Text style={styles.modeLabel}>{m.label}</Text>
                <Text style={styles.meta}>{m.count}</Text>
              </View>
              <Text style={styles.amount}>{m.amount}</Text>
            </View>
            <ProgressBar value={m.ratio} tone={m.tone} />
          </View>
        ))}
      </Card>

      <SectionHeader title="This week" />
      <Card>
        <View style={styles.chart}>
          {week.map((d) => (
            <View key={d.day} style={styles.barCol}>
              <Text style={styles.barLabel}>{d.amount}</Text>
              <View style={[styles.bar, d.today && styles.barToday, { height: Math.max(4, d.ratio * CHART_HEIGHT) }]} />
              <Text style={styles.barLabel}>{d.day}</Text>
            </View>
          ))}
        </View>
      </Card>

      <SectionHeader title="Latest receipts" actionLabel="All receipts" onAction={onAllReceipts} />
      <Card padded={false}>
        {recent.map((r, index) => (
          <Pressable key={r.id} accessibilityRole="button" onPress={() => onOpenReceipt(r.id)} style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
            <IconCircle icon={r.icon} tone={r.tone} />
            <View style={styles.modeText}>
              <Text style={styles.modeLabel}>{r.who}</Text>
              <Text style={styles.meta}>
                {r.number} · {r.time}
              </Text>
            </View>
            <Text style={styles.amount}>{r.amount}</Text>
            <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} />
          </Pressable>
        ))}
      </Card>

      <BottomSheet visible={confirmOpen} title="Hand over cash?" subtitle={`${cashInHand} to the accounts office`} onClose={onCancelHandOver}>
        <Text style={styles.sheetText}>Count the cash with the accountant before you confirm. Your counter starts again from ₹ 0.</Text>
        <View style={styles.sheetActions}>
          <View style={styles.sheetAction}>
            <AppButton title="Cancel" variant="secondary" onPress={onCancelHandOver} />
          </View>
          <View style={styles.sheetAction}>
            <AppButton title="Confirm" onPress={onHandOver} loading={isHanding} />
          </View>
        </View>
      </BottomSheet>
    </ScreenContainer>
  );
};

export default CollectionScreen;
