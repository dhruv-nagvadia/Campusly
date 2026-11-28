import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { DAY_STYLE } from '@/utils/attendanceStyle';
import { Color, Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import { useAttendanceScreen } from './useAttendanceScreen';

const LEGEND = ['present', 'late', 'absent', 'holiday'] as const;

const AttendanceScreen = () => {
  const { attendance, weekdays, cells, marked, canGoBack, isLoading, refreshing, errorMessage, onRefresh, onPrev, onNext } =
    useAttendanceScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !attendance) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRefresh} />;
  const { summary } = attendance;

  return (
    <ScreenContainer edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh}>
      <Card>
        <View style={styles.yearCard}>
          <IconCircle icon="trending-up" tone="success" shape="square" size="lg" />
          <View style={styles.yearText}>
            <Text style={styles.yearPercent}>{attendance.yearPercent}%</Text>
            <Text style={styles.yearLabel}>Attendance this school year · school needs 75%</Text>
            <ProgressBar value={attendance.yearPercent / 100} tone="success" />
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.monthBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous month" disabled={!canGoBack} onPress={onPrev} style={[styles.arrow, !canGoBack && styles.arrowDisabled]}>
            <Ionicons name="chevron-back" size={Size.icon - 2} color={Color.textPrimary} />
          </Pressable>
          <Text style={styles.monthLabel}>{attendance.label}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            disabled={!attendance.canGoNext}
            onPress={onNext}
            style={[styles.arrow, !attendance.canGoNext && styles.arrowDisabled]}
          >
            <Ionicons name="chevron-forward" size={Size.icon - 2} color={Color.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.grid}>
          {weekdays.map((day, index) => (
            <Text key={`${day}${index}`} style={styles.weekday}>
              {day}
            </Text>
          ))}
          {cells.map((cell) => {
            const look = cell.status ? DAY_STYLE[cell.status] : null;
            return (
              <View key={cell.key} style={styles.cell}>
                {cell.day ? (
                  <View style={[styles.cellInner, look && { backgroundColor: look.background }, cell.isToday && styles.today]}>
                    <Text style={[styles.dayText, { color: look ? look.text : Color.textMuted }]}>{cell.day}</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        <View style={styles.legend}>
          {LEGEND.map((status) => (
            <View key={status} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: DAY_STYLE[status].background }]} />
              <Text style={styles.legendText}>{DAY_STYLE[status].label}</Text>
            </View>
          ))}
        </View>
      </Card>

      <View style={styles.summary}>
        {[
          { key: 'p', label: 'Present', value: summary.present, tone: 'success' as const },
          { key: 'l', label: 'Late', value: summary.late, tone: 'warning' as const },
          { key: 'a', label: 'Absent', value: summary.absent, tone: 'danger' as const },
          { key: 'h', label: 'Holidays', value: summary.holidays, tone: 'info' as const },
        ].map((item) => (
          <View key={item.key} style={[styles.summaryItem, { backgroundColor: Tone[item.tone].faint }]}>
            <Text style={[styles.summaryValue, { color: Tone[item.tone].text }]}>{item.value}</Text>
            <Text style={styles.summaryLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      {marked.length > 0 ? (
        <>
          <SectionHeader title="This month" />
          <Card padded={false}>
            {marked.map((day, index) => (
              <View key={day.date} style={[styles.markRow, index > 0 && styles.divider]}>
                <IconCircle icon={DAY_STYLE[day.status].icon} tone={DAY_STYLE[day.status].tone} />
                <View style={styles.markText}>
                  <Text style={styles.markDate}>{day.label}</Text>
                  {day.note ? <Text style={styles.markNote}>{day.note}</Text> : null}
                </View>
                <Pill label={DAY_STYLE[day.status].label} tone={DAY_STYLE[day.status].tone} />
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </ScreenContainer>
  );
};

export default AttendanceScreen;
