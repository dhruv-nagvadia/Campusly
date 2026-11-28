import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import KeyValueRow from '@/components/KeyValueRow';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { HomeworkDetailScreenProps } from './types';
import { useHomeworkDetailScreen } from './useHomeworkDetailScreen';

const HomeworkDetailScreen = (props: HomeworkDetailScreenProps) => {
  const { homework, subject, due, dueDate, posted, isSaving, isLoading, errorMessage, onRetry, onToggle, onOpenAttachment } =
    useHomeworkDetailScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !homework || !due) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <View style={styles.pills}>
        <Pill label={homework.subject} tone={subject.tone} icon={subject.icon} />
        <Pill label={due.label} tone={due.tone} icon={homework.done ? 'checkmark-circle' : 'time-outline'} />
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {homework.title}
      </Text>
      {homework.details ? <Text style={styles.details}>{homework.details}</Text> : null}

      {homework.instructions.length > 0 ? (
        <Card>
          <Text style={styles.sectionTitle}>What to do</Text>
          {homework.instructions.map((step, index) => (
            <View key={step} style={styles.step}>
              <Text style={styles.stepNumber}>{index + 1}</Text>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      {homework.attachment ? (
        <Card onPress={onOpenAttachment}>
          <View style={styles.attachment}>
            <IconCircle icon="document-attach-outline" tone="danger" shape="square" />
            <View style={styles.attachmentText}>
              <Text style={styles.attachmentName}>{homework.attachment.name}</Text>
              <Text style={styles.meta}>PDF · {homework.attachment.sizeLabel}</Text>
            </View>
            <Ionicons name="download-outline" size={Size.icon} color={Color.primary} />
          </View>
        </Card>
      ) : null}

      <Card>
        <KeyValueRow label="Teacher" value={homework.teacherName} />
        <KeyValueRow label="Given on" value={posted} divider />
        <KeyValueRow label="Due" value={dueDate} divider />
      </Card>

      <View style={styles.spacer} />
      <AppButton
        title={homework.done ? 'Mark as not done' : 'Mark as done'}
        icon={homework.done ? 'arrow-undo-outline' : 'checkmark-done'}
        variant={homework.done ? 'secondary' : 'primary'}
        onPress={onToggle}
        loading={isSaving}
      />
    </ScreenContainer>
  );
};

export default HomeworkDetailScreen;
