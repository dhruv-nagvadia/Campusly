import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import Pill from '@/components/Pill';
import { Color, Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { HomeworkCardProps } from './types';

const HomeworkCard = ({ item, pending, onToggleDone, onPress, onOpenAttachment }: HomeworkCardProps) => (
  <Card accent={item.subjectTone} onPress={onPress}>
    <View style={styles.topRow}>
      <Pill label={item.subject} tone={item.subjectTone} icon={item.subjectIcon} />
      <Text style={[styles.due, { color: item.dueTone === 'neutral' ? Color.textSecondary : Tone[item.dueTone].text }]}>{item.dueLabel}</Text>
    </View>
    <Text style={[styles.title, item.done && styles.titleDone]}>{item.title}</Text>
    {item.details ? (
      <Text style={styles.details} numberOfLines={2}>
        {item.details}
      </Text>
    ) : null}
    {item.attachment ? (
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.attachment.name}`} onPress={onOpenAttachment} style={styles.attachment}>
        <Ionicons name="attach-outline" size={Size.iconSm + 2} color={Color.textSecondary} />
        <Text style={styles.attachmentText}>
          {item.attachment.name} · {item.attachment.sizeLabel}
        </Text>
      </Pressable>
    ) : null}
    <View style={styles.footerRow}>
      <Text style={styles.footer} numberOfLines={1}>
        {item.footer}
      </Text>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.done, busy: pending }}
        disabled={pending}
        onPress={onToggleDone}
        hitSlop={6}
        style={[styles.doneButton, item.done && styles.doneButtonActive]}
      >
        {pending ? (
          <ActivityIndicator size="small" color={Color.primary} />
        ) : (
          <Ionicons name={item.done ? 'checkbox' : 'square-outline'} size={Size.iconSm + 2} color={item.done ? Color.success : Color.textSecondary} />
        )}
        <Text style={[styles.doneLabel, item.done && styles.doneLabelActive]}>{item.done ? 'Done' : 'Mark done'}</Text>
      </Pressable>
    </View>
  </Card>
);

export default HomeworkCard;
