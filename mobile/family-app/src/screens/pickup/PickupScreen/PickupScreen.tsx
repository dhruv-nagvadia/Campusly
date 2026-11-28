import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import KeyValueRow from '@/components/KeyValueRow';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { PickupScreenProps } from './types';
import { usePickupScreen } from './usePickupScreen';

const PickupScreen = (props: PickupScreenProps) => {
  const { pickup, pickupTime, requestedAt, codeDigits, approving, declining, isLoading, errorMessage, onRetry, onApprove, onDecline } =
    usePickupScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !pickup) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <Card accent={pickup.status === 'pending' ? 'warning' : pickup.status === 'approved' ? 'success' : 'neutral'}>
        <Pill
          label={pickup.status === 'pending' ? 'Needs your OK' : pickup.status === 'approved' ? 'Approved' : 'Declined'}
          tone={pickup.status === 'pending' ? 'warning' : pickup.status === 'approved' ? 'success' : 'neutral'}
        />
        <View style={styles.person}>
          <Avatar initials={pickup.initials} />
          <View style={styles.personText}>
            <Text style={styles.name}>{pickup.personName}</Text>
            <View style={styles.verify}>
              <Ionicons name="shield-checkmark" size={Size.iconXs} color={Color.success} />
              <Text style={styles.verifyText}>
                {pickup.relation} · {pickup.verification}
              </Text>
            </View>
          </View>
        </View>
        <KeyValueRow label="Wants to take" value={`${pickup.studentName} · ${pickup.classLabel}`} divider />
        <KeyValueRow label="Time" value={pickupTime} divider />
        <KeyValueRow label="Reason" value={pickup.reason} divider />
        <KeyValueRow label="Asked at the gate" value={requestedAt} divider />
      </Card>

      {pickup.status === 'pending' ? (
        <View style={styles.actions}>
          <View style={styles.action}>
            <AppButton title="Decline" variant="danger" onPress={onDecline} loading={declining} disabled={approving} />
          </View>
          <View style={styles.action}>
            <AppButton title="Approve" icon="checkmark" onPress={onApprove} loading={approving} disabled={declining} />
          </View>
        </View>
      ) : null}

      {pickup.status === 'approved' ? (
        <View style={styles.codeCard}>
          <Text style={styles.codeLabel}>Gate release code</Text>
          <View style={styles.digits}>
            {codeDigits.map((digit, index) => (
              <View key={`${digit}${index}`} style={styles.digit}>
                <Text style={styles.digitText}>{digit}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.codeNote}>The guard releases {pickup.studentName.split(' ')[0]} only with this code.</Text>
        </View>
      ) : null}

      {pickup.status === 'declined' ? (
        <Card>
          <View style={styles.declined}>
            <Ionicons name="hand-left" size={Size.iconLg} color={Color.textSecondary} />
            <Text style={styles.declinedText}>You declined this request. The school will keep {pickup.studentName.split(' ')[0]} in class.</Text>
          </View>
        </Card>
      ) : null}

      <View style={styles.log}>
        <Ionicons name="lock-closed-outline" size={Size.iconSm} color={Color.textMuted} />
        <Text style={styles.logText}>Every pickup is logged with time and photo.</Text>
      </View>
    </ScreenContainer>
  );
};

export default PickupScreen;
