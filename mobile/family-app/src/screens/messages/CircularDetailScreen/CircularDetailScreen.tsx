import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { CircularDetailScreenProps } from './types';
import { useCircularDetailScreen } from './useCircularDetailScreen';

const CircularDetailScreen = (props: CircularDetailScreenProps) => {
  const {
    circular,
    style,
    sentAt,
    question,
    canAnswer,
    deadline,
    answeredLine,
    studentNote,
    choice,
    isAnswering,
    isLoading,
    errorMessage,
    onRetry,
    onChoose,
    onSubmit,
    onOpenAttachment,
  } = useCircularDetailScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !circular) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <View style={styles.head}>
        <IconCircle icon={style.icon} tone={style.tone} />
        <View style={styles.headText}>
          <Text style={styles.sender}>{circular.sender}</Text>
          <Text style={styles.when}>{sentAt}</Text>
        </View>
        {circular.tag ? <Pill label={circular.tag.label} tone={circular.tag.tone} /> : null}
      </View>

      <Text style={styles.title} accessibilityRole="header">
        {circular.title}
      </Text>
      <Text style={styles.body}>{circular.body}</Text>

      {circular.attachment ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${circular.attachment.name}`} onPress={onOpenAttachment} style={styles.attachment}>
          <IconCircle icon="document-attach-outline" tone="danger" shape="square" />
          <View style={styles.attachmentText}>
            <Text style={styles.attachmentName}>{circular.attachment.name}</Text>
            <Text style={styles.attachmentSize}>PDF · {circular.attachment.sizeLabel}</Text>
          </View>
          <Ionicons name="download-outline" size={Size.icon} color={Color.primary} />
        </Pressable>
      ) : null}

      {question && canAnswer ? (
        <Card accent="warning">
          <Text style={styles.prompt}>{question.prompt}</Text>
          <Text style={styles.deadline}>{deadline}</Text>
          {question.options.map((option) => {
            const selected = option === choice;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => onChoose(option)}
                style={[styles.option, selected && styles.optionSelected]}
              >
                <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={Size.icon} color={selected ? Color.primary : Color.borderStrong} />
                <Text style={styles.optionText}>{option}</Text>
              </Pressable>
            );
          })}
          <AppButton title="Send answer" icon="send" onPress={onSubmit} disabled={!choice} loading={isAnswering} />
        </Card>
      ) : null}

      {question && question.answer ? (
        <Card accent="success">
          <View style={styles.answered}>
            <Ionicons name="checkmark-circle" size={Size.iconLg} color={Color.success} />
            <View style={styles.answeredText}>
              <Text style={styles.note}>{question.prompt}</Text>
              <Text style={styles.answer}>{question.answer}</Text>
              <Text style={styles.note}>{answeredLine}</Text>
            </View>
          </View>
        </Card>
      ) : null}

      {studentNote && !question?.answer ? <Text style={styles.note}>Your parent answers this in the parent app.</Text> : null}
    </ScreenContainer>
  );
};

export default CircularDetailScreen;
