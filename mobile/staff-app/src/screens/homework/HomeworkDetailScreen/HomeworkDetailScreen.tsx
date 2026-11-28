import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import FilterChips from '@/components/FilterChips';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';

import { styles } from './styles';
import type { HomeworkDetailScreenProps } from './types';
import { STATUS, useHomeworkDetailScreen } from './useHomeworkDetailScreen';

const HomeworkDetailScreen = (props: HomeworkDetailScreenProps) => {
  const { homework, due, filter, filters, students, toCheck, isChecking, isLoading, errorMessage, onRetry, onFilter, onCheckAll, onRemind } =
    useHomeworkDetailScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !homework) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer
      edges={['bottom']}
      footer={
        <View style={styles.actions}>
          <View style={styles.action}>
            <AppButton title="Remind pending" variant="secondary" icon="notifications-outline" onPress={onRemind} />
          </View>
          <View style={styles.action}>
            <AppButton title={toCheck > 0 ? `Check ${toCheck}` : 'All checked'} icon="checkmark-done" onPress={onCheckAll} disabled={toCheck === 0} loading={isChecking} />
          </View>
        </View>
      }
    >
      <Card>
        <Pill label={`${homework.classLabel} · ${homework.subject}`} tone="info" />
        <Text style={styles.title}>{homework.title}</Text>
        {homework.details ? <Text style={styles.details}>{homework.details}</Text> : null}
        <Text style={styles.meta}>
          {due} · {homework.submitted} of {homework.total} submitted
        </Text>
        <ProgressBar value={homework.total ? homework.submitted / homework.total : 0} />
      </Card>
      <FilterChips options={filters} value={filter} onChange={onFilter} />
      <Card padded={false}>
        {students.length === 0 ? <StateView status="empty" title="Nobody here" message="No student in this list." inline /> : null}
        {students.map((student, index) => (
          <View key={student.id} style={[styles.row, index > 0 && styles.divider]}>
            <Text style={styles.roll}>{String(student.roll).padStart(2, '0')}</Text>
            <Text style={styles.name} numberOfLines={1}>
              {student.name}
            </Text>
            <Pill label={STATUS[student.status].label} tone={STATUS[student.status].tone} />
          </View>
        ))}
      </Card>
    </ScreenContainer>
  );
};

export default HomeworkDetailScreen;
