import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';

import { styles } from './styles';
import { useLeaveScreen } from './useLeaveScreen';

const LeaveScreen = () => {
  const { balance, rows, cancellingId, isLoading, refreshing, errorMessage, onRefresh, onApply, onCancel } = useLeaveScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;

  return (
    <ScreenContainer edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.balances}>
        {balance.map((b) => (
          <View key={b.type} style={styles.balance}>
            <Text style={styles.balanceValue}>
              {b.left}
              <Text style={styles.balanceOf}> / {b.total}</Text>
            </Text>
            <Text style={styles.balanceLabel}>{b.label} left</Text>
            <ProgressBar value={b.left / b.total} tone="success" />
          </View>
        ))}
      </View>
      <AppButton title="Apply for leave" icon="add" onPress={onApply} />

      <SectionHeader title="My requests" />
      {rows.length === 0 ? <StateView status="empty" title="No leave taken" message="Your leave requests show here." icon="calendar-outline" inline /> : null}
      {rows.map((row) => (
        <Card key={row.id} accent={row.tone}>
          <View style={styles.top}>
            <Text style={styles.title}>{row.title}</Text>
            <Pill label={row.statusLabel} tone={row.tone} />
          </View>
          <Text style={styles.dates}>{row.dates}</Text>
          <Text style={styles.reason}>{row.reason}</Text>
          {row.decided ? <Text style={styles.decided}>{row.decided}</Text> : null}
          {row.status === 'pending' ? (
            <Text accessibilityRole="button" style={styles.cancel} onPress={() => onCancel(row.id)}>
              {cancellingId === row.id ? 'Cancelling…' : 'Cancel request'}
            </Text>
          ) : null}
        </Card>
      ))}
    </ScreenContainer>
  );
};

export default LeaveScreen;
