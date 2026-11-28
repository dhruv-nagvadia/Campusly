import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { NoteCardProps } from './types';

const NoteCard = ({ title, text, footer, onReply }: NoteCardProps) => (
  <Card accent="info">
    <View style={styles.header}>
      <Ionicons name="information-circle-outline" size={Size.iconSm + 2} color={Color.primary} />
      <Text style={styles.title}>{title}</Text>
    </View>
    <Text style={styles.text}>{text}</Text>
    <View style={styles.footerRow}>
      <Text style={styles.footer}>{footer}</Text>
      {onReply ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Reply to teacher" onPress={onReply} hitSlop={8} style={styles.reply}>
          <Ionicons name="arrow-undo-outline" size={Size.iconSm} color={Color.primary} />
          <Text style={styles.replyText}>Reply</Text>
        </Pressable>
      ) : null}
    </View>
  </Card>
);

export default NoteCard;
