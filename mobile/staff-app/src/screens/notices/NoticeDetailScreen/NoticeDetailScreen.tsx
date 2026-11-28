import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { NoticeDetailScreenProps } from './types';
import { useNoticeDetailScreen } from './useNoticeDetailScreen';

const NoticeDetailScreen = (props: NoticeDetailScreenProps) => {
  const { notice, style, when, isLoading, errorMessage, onRetry, onOpenAttachment, onAcknowledge } = useNoticeDetailScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !notice || !style) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <View style={styles.pills}>
        <Pill label={style.label} tone={style.tone} icon={style.icon} />
        {notice.important ? <Pill label="Important" tone="danger" /> : null}
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {notice.title}
      </Text>
      <Text style={styles.meta}>
        {notice.postedBy} · {when} · For {notice.audience.toLowerCase()}
      </Text>
      <Text style={styles.body}>{notice.body}</Text>
      {notice.attachment ? (
        <Card onPress={onOpenAttachment}>
          <View style={styles.attachment}>
            <IconCircle icon="document-attach-outline" tone="danger" shape="square" />
            <Text style={styles.attachmentName}>
              {notice.attachment.name} · {notice.attachment.sizeLabel}
            </Text>
            <Ionicons name="download-outline" size={Size.icon} color={Color.primary} />
          </View>
        </Card>
      ) : null}
      <View style={styles.spacer} />
      <AppButton title="I have read this" icon="checkmark-done" variant="secondary" onPress={onAcknowledge} />
    </ScreenContainer>
  );
};

export default NoticeDetailScreen;
