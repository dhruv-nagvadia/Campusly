import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';
import { Color, Tone } from '@/utils/Theme';

import { styles } from './styles';
import { useHomeworkScreen } from './useHomeworkScreen';

const HomeworkScreen = () => {
  const { rows, toCheck, isLoading, refreshing, errorMessage, onRefresh, onGive, onOpen } = useHomeworkScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <AppButton title="Give homework" icon="add" onPress={onGive} />
      <Card>
        <View style={styles.summary}>
          <IconCircle icon="document-text-outline" tone="warning" />
          <View style={styles.summaryText}>
            <Text style={styles.summaryTitle}>{toCheck} to check</Text>
            <Text style={styles.meta}>Submitted homework waiting for your tick</Text>
          </View>
        </View>
      </Card>
      {rows.length === 0 ? <StateView status="empty" title="No homework yet" message="Homework you give shows here." icon="create-outline" inline /> : null}
      {rows.map((row) => (
        <Card key={row.id} onPress={() => onOpen(row.id)}>
          <View style={styles.top}>
            <Pill label={row.classSubject} tone="info" />
            <Text style={[styles.due, { color: row.dueTone === 'neutral' ? Color.textSecondary : Tone[row.dueTone].text }]}>{row.due}</Text>
          </View>
          <Text style={styles.title}>{row.title}</Text>
          <ProgressBar value={row.progress} tone={row.allChecked ? 'success' : 'info'} />
          <View style={styles.footer}>
            <Text style={styles.meta}>{row.progressLabel}</Text>
            <Text style={styles.meta}>{row.allChecked ? 'All checked' : row.checkedLabel}</Text>
          </View>
        </Card>
      ))}
    </ScreenContainer>
  );
};

export default HomeworkScreen;
