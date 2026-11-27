import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import CountBadge from '@/components/CountBadge';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { ThreadListProps } from './types';

const ThreadList = ({ threads, onOpen }: ThreadListProps) => (
  <Card padded={false}>
    {threads.length === 0 ? <Text style={styles.empty}>No chats yet.</Text> : null}
    {threads.map((thread, index) => (
      <Pressable
        key={thread.id}
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${thread.teacherName}`}
        onPress={() => onOpen(thread.id)}
        style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
      >
        <Avatar initials={thread.initials} />
        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{thread.teacherName}</Text>
            <Text style={styles.time}>{thread.time}</Text>
          </View>
          <Text style={styles.role}>{thread.roleLabel}</Text>
          <View style={styles.messageRow}>
            <Text style={styles.message} numberOfLines={1}>
              {thread.lastMessage}
            </Text>
            <CountBadge count={thread.unread} />
            <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} />
          </View>
          <Text style={styles.replyWindow}>{thread.replyWindow}</Text>
        </View>
      </Pressable>
    ))}
  </Card>
);

export default ThreadList;
