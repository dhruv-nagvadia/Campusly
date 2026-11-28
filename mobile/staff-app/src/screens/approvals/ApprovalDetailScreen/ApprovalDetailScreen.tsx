import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import Pill from '@/components/Pill';
import RemarkModal from '@/components/RemarkModal';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';

import { styles } from './styles';
import type { ApprovalDetailScreenProps } from './types';
import { useApprovalDetailScreen } from './useApprovalDetailScreen';

const REMARK_MIN = 10;
const REMARK_MAX = 500;

const ApprovalDetailScreen = (props: ApprovalDetailScreenProps) => {
  const {
    item,
    type,
    history,
    returnOpen,
    returnError,
    approving,
    returning,
    isLoading,
    errorMessage,
    onRetry,
    onApprove,
    onOpenReturn,
    onCloseReturn,
    onConfirmReturn,
  } = useApprovalDetailScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !item || !type) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;
  const waiting = item.status === 'waiting';

  return (
    <ScreenContainer
      edges={['bottom']}
      footer={
        waiting ? (
          <View style={styles.actions}>
            <View style={styles.action}>
              <AppButton title="Return" variant="secondary" onPress={onOpenReturn} disabled={approving} />
            </View>
            <View style={styles.action}>
              <AppButton title="Approve" icon="checkmark" onPress={onApprove} loading={approving} />
            </View>
          </View>
        ) : undefined
      }
    >
      <Pill label={type.label} tone={type.tone} />
      <Text style={styles.title} accessibilityRole="header">
        {item.title}
      </Text>
      <Text style={styles.detail}>{item.detail}</Text>

      <Card>
        <View style={styles.person}>
          <Avatar initials={item.requester.initials} />
          <View style={styles.personText}>
            <Text style={styles.name}>{item.requester.name}</Text>
            <Text style={styles.meta}>{item.requester.role} · Demo School Bopal</Text>
          </View>
        </View>
      </Card>

      <SectionHeader title="History" />
      <Card>
        {history.map((step) => (
          <View key={step.key} style={styles.step}>
            <View style={[styles.stepDot, step.done && styles.stepDone]} />
            <View style={styles.stepText}>
              <Text style={styles.name}>{step.label}</Text>
              {step.when ? <Text style={styles.meta}>{step.when}</Text> : null}
            </View>
          </View>
        ))}
        {item.remark ? <Text style={styles.remark}>“{item.remark}”</Text> : null}
      </Card>

      {waiting ? <Text style={styles.meta}>You cannot approve your own requests. Every decision is recorded.</Text> : null}

      <RemarkModal
        visible={returnOpen}
        title="Return with a remark"
        subtitle={item.title}
        confirmLabel="Return"
        minLength={REMARK_MIN}
        maxLength={REMARK_MAX}
        loading={returning}
        error={returnError}
        onConfirm={onConfirmReturn}
        onCancel={onCloseReturn}
      />
    </ScreenContainer>
  );
};

export default ApprovalDetailScreen;
