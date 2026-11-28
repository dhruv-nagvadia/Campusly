import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import ListRow from '@/components/ListRow';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import { DAY_TONE, usePunchScreen } from './usePunchScreen';

const PunchScreen = () => {
  const { attendance, clock, dateLabel, action, punchLabel, todayLine, recent, isPunching, isLoading, refreshing, errorMessage, onRefresh, onPunch, onLeave } =
    usePunchScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !attendance) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRefresh} />;
  const { month } = attendance;

  return (
    <ScreenContainer edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.clockCard}>
        <Text style={styles.date}>{dateLabel}</Text>
        <Text style={styles.clock}>{clock}</Text>
        <View style={[styles.ring, action === 'out' && styles.ringOut, action === 'done' && styles.ringDone]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={punchLabel}
            disabled={action === 'done' || isPunching}
            onPress={onPunch}
            style={[styles.button, action === 'out' && styles.buttonOut, action === 'done' && styles.buttonDone]}
          >
            {isPunching ? (
              <ActivityIndicator color={Color.white} size="large" />
            ) : (
              <Ionicons name={action === 'done' ? 'checkmark-done' : 'finger-print'} size={Size.iconBoxLg} color={Color.white} />
            )}
            <Text style={styles.buttonLabel}>{punchLabel}</Text>
          </Pressable>
        </View>
        <Text style={styles.today}>{todayLine}</Text>
        <Text style={styles.shift}>{attendance.shiftLabel}</Text>
      </View>

      <View style={styles.gps}>
        <Ionicons name="location" size={Size.iconSm + 2} color={Color.success} />
        <Text style={styles.gpsText}>{attendance.locationLabel}</Text>
      </View>

      <SectionHeader title={attendance.monthLabel} />
      <View style={styles.stats}>
        {[
          { key: 'p', label: 'Present', value: month.present, tone: 'success' as const },
          { key: 'l', label: 'Late', value: month.late, tone: 'warning' as const },
          { key: 'v', label: 'Leave', value: month.leave, tone: 'info' as const },
          { key: 'a', label: 'Absent', value: month.absent, tone: 'danger' as const },
        ].map((stat) => (
          <View key={stat.key} style={[styles.stat, { backgroundColor: Tone[stat.tone].faint }]}>
            <Text style={[styles.statValue, { color: Tone[stat.tone].text }]}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>

      <Card padded={false}>
        <ListRow icon="calendar-outline" label="Apply for leave" onPress={onLeave} />
      </Card>

      <SectionHeader title="Last days" />
      <Card padded={false}>
        {recent.map((day, index) => (
          <View key={day.date} style={[styles.row, index > 0 && styles.divider]}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{day.label}</Text>
              <Text style={styles.rowMeta}>{day.times}</Text>
            </View>
            <Pill label={DAY_TONE[day.status].label} tone={DAY_TONE[day.status].tone} />
          </View>
        ))}
      </Card>
    </ScreenContainer>
  );
};

export default PunchScreen;
