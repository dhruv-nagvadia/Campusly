import React from 'react';
import { Pressable, Text, View } from 'react-native';

import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';

import { styles } from './styles';
import { useNotificationsScreen } from './useNotificationsScreen';

const NotificationsScreen = () => {
  const { groups, unread, isLoading, refreshing, errorMessage, onRefresh, onMarkAll, onOpen } = useNotificationsScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;
  if (groups.length === 0) return <StateView status="empty" title="You are all caught up" message="New alerts from the school show here." icon="notifications-outline" />;

  return (
    <ScreenContainer edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.topBar}>
        <Text style={styles.summary}>{unread > 0 ? `${unread} unread` : 'All read'}</Text>
        {unread > 0 ? (
          <Text accessibilityRole="button" style={styles.markAll} onPress={onMarkAll}>
            Mark all as read
          </Text>
        ) : null}
      </View>
      {groups.map((group) => (
        <React.Fragment key={group.key}>
          <Text style={styles.group}>{group.label}</Text>
          <Card padded={false}>
            {group.rows.map((row, index) => (
              <Pressable
                key={row.id}
                accessibilityRole="button"
                accessibilityLabel={row.read ? row.title : `Unread: ${row.title}`}
                onPress={() => onOpen(row)}
                style={({ pressed }) => [styles.row, !row.read && styles.unreadRow, index > 0 && styles.divider, pressed && styles.pressed]}
              >
                <IconCircle icon={row.icon} tone={row.tone} />
                <View style={styles.text}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title}>{row.title}</Text>
                    {!row.read ? <View style={styles.dot} /> : null}
                  </View>
                  <Text style={styles.body}>{row.body}</Text>
                  <Text style={styles.time}>{row.when}</Text>
                </View>
              </Pressable>
            ))}
          </Card>
        </React.Fragment>
      ))}
    </ScreenContainer>
  );
};

export default NotificationsScreen;
