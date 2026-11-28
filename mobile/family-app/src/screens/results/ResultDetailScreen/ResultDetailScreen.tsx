import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import BottomSheet from '@/components/BottomSheet';
import Card from '@/components/Card';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
import ReplySheet from '@/components/ReplySheet';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { ResultDetailScreenProps } from './types';
import { useResultDetailScreen } from './useResultDetailScreen';

const ResultDetailScreen = (props: ResultDetailScreenProps) => {
  const {
    result,
    subjects,
    totalLine,
    published,
    acknowledgedLine,
    isParent,
    recheckOpen,
    recheckSubject,
    recheckMin,
    isAcknowledging,
    isRequesting,
    isLoading,
    errorMessage,
    onRetry,
    onAcknowledge,
    onOpenRecheck,
    onCloseRecheck,
    onPickSubject,
    onSubmitRecheck,
  } = useResultDetailScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !result) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroMeta}>
            {result.classLabel} · {published}
          </Text>
          {result.isNew ? <Pill label="New" tone="purple" /> : null}
        </View>
        <View style={styles.scoreRow}>
          <Text style={styles.percent}>{result.percent}%</Text>
          <View style={styles.overall}>
            <Text style={styles.overallLabel}>Overall</Text>
            <Text style={styles.total}>{totalLine}</Text>
          </View>
          <View style={styles.gradeBadge}>
            <Text style={styles.gradeText}>{result.grade}</Text>
          </View>
        </View>
      </View>

      <SectionHeader title="Subjects" />
      <Card>
        {subjects.map((row) => (
          <View key={row.subject} style={styles.subject}>
            <View style={styles.subjectTop}>
              <Text style={styles.subjectName}>{row.subject}</Text>
              {row.recheck ? <Pill label="Re-check asked" tone="warning" /> : null}
              <Text style={styles.score}>{row.score}</Text>
            </View>
            <ProgressBar value={row.ratio} tone={row.ratio >= 0.9 ? 'success' : 'info'} />
          </View>
        ))}
      </Card>

      <Card accent="info">
        <Text style={styles.remark}>“{result.teacherRemark}”</Text>
        <Text style={styles.remarkBy}>{result.teacherName}, class teacher</Text>
      </Card>

      {isParent ? (
        result.acknowledged ? (
          <View style={styles.acknowledged}>
            <Ionicons name="checkmark-circle" size={Size.icon} color={Color.success} />
            <Text style={styles.acknowledgedText}>{acknowledgedLine}</Text>
          </View>
        ) : (
          <AppButton title="Acknowledge result" icon="checkmark-done" onPress={onAcknowledge} loading={isAcknowledging} />
        )
      ) : null}
      {isParent ? <AppButton title="Ask for a re-check" variant="secondary" icon="refresh" onPress={onOpenRecheck} /> : null}

      <BottomSheet visible={recheckOpen && !recheckSubject} title="Ask for a re-check" subtitle="Choose the subject" onClose={onCloseRecheck}>
        <Text style={styles.sheetLabel}>Subject</Text>
        <View style={styles.chips}>
          {subjects.map((row) => {
            const selected = row.subject === recheckSubject;
            return (
              <Pressable
                key={row.subject}
                accessibilityRole="button"
                disabled={row.recheck}
                onPress={() => onPickSubject(row.subject)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                  {row.subject}
                  {row.recheck ? ' · asked' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
      <ReplySheet
        visible={recheckOpen && recheckSubject !== null}
        title={`Re-check: ${recheckSubject ?? ''}`}
        subtitle="Tell the school why. A fee of ₹ 100 per subject applies."
        placeholder="For example: the total of question 4 looks wrong"
        submitLabel="Send request"
        minLength={recheckMin}
        sending={isRequesting}
        onSubmit={onSubmitRecheck}
        onClose={onCloseRecheck}
      />
    </ScreenContainer>
  );
};

export default ResultDetailScreen;
