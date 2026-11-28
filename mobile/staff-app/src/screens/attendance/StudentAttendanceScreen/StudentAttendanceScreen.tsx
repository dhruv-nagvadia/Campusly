import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { CHART_HEIGHT, styles } from './styles';
import { useStudentAttendanceScreen } from './useStudentAttendanceScreen';

const StudentAttendanceScreen = () => {
  const { summary, percent, rows, isLoading, refreshing, errorMessage, onRefresh, onOpenClass, onRemind } = useStudentAttendanceScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !summary) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRefresh} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <Card>
        <View style={styles.hero}>
          <IconCircle icon="people" tone="success" shape="square" size="lg" />
          <View style={styles.heroText}>
            <Text style={styles.big}>
              {summary.present} / {summary.total}
            </Text>
            <Text style={styles.meta}>Students present in marked classes</Text>
          </View>
          <Text style={styles.percent}>{percent}%</Text>
        </View>
        <ProgressBar value={percent / 100} tone="success" />
        <Text style={styles.meta}>
          Staff present {summary.staffPresent} / {summary.staffTotal}
        </Text>
      </Card>

      <Card>
        <Text style={styles.meta}>This week</Text>
        <View style={styles.chart}>
          {[...summary.week, { day: 'Today', percent }].map((point, index, all) => (
            <View key={point.day} style={styles.barCol}>
              <Text style={styles.barLabel}>{point.percent}%</Text>
              <View style={[styles.bar, index === all.length - 1 && styles.barToday, { height: ((point.percent - 80) / 20) * CHART_HEIGHT }]} />
              <Text style={styles.barLabel}>{point.day}</Text>
            </View>
          ))}
        </View>
      </Card>

      {summary.notMarked > 0 ? (
        <View style={styles.alert} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={Size.iconLg - 2} color={Color.danger} />
          <Text style={styles.alertText}>{summary.notMarked} classes have not marked attendance</Text>
          <AppButton title="Remind" size="sm" onPress={onRemind} />
        </View>
      ) : null}

      <SectionHeader title="Classes" />
      <Card padded={false}>
        {rows.map((row, index) => (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            disabled={!row.marked}
            onPress={() => onOpenClass(row.id)}
            style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
          >
            <View style={styles.rowTop}>
              <Text style={styles.classLabel}>{row.classLabel}</Text>
              {row.marked ? (
                row.absent > 0 ? (
                  <Pill label={`${row.absent} absent`} tone="danger" />
                ) : (
                  <Pill label="All present" tone="success" />
                )
              ) : (
                <Pill label="Not marked" tone="warning" />
              )}
              {row.marked ? <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} /> : null}
            </View>
            <Text style={styles.meta}>
              {row.teacher} · {row.line}
            </Text>
            {row.marked ? <ProgressBar value={row.ratio} tone={row.ratio >= 0.95 ? 'success' : 'info'} /> : null}
          </Pressable>
        ))}
      </Card>
    </ScreenContainer>
  );
};

export default StudentAttendanceScreen;
