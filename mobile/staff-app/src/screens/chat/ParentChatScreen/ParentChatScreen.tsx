import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import CountBadge from '@/components/CountBadge';
import ScreenContainer from '@/components/ScreenContainer';
import SearchInput from '@/components/SearchInput';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useParentChatScreen } from './useParentChatScreen';

const ParentChatScreen = () => {
  const { rows, search, isLoading, refreshing, errorMessage, onRefresh, onSearch, onOpen } = useParentChatScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <SearchInput value={search} onChangeText={onSearch} placeholder="Search parent or student" />
      <View style={styles.note}>
        <Ionicons name="shield-checkmark-outline" size={Size.iconSm} color={Color.primary} />
        <Text style={styles.noteText}>Parents can message you from 8 am to 6 pm. Your phone number is never shown. The Principal can review chats.</Text>
      </View>
      {rows.length === 0 ? <StateView status="empty" title="No chats" message={search ? `Nobody matches "${search}".` : 'Messages from parents show here.'} icon="chatbubbles-outline" inline /> : null}
      {rows.length > 0 ? (
        <Card padded={false}>
          {rows.map((row, index) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={`Chat with ${row.parentName}`}
              onPress={() => onOpen(row.id)}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
            >
              <Avatar initials={row.initials} />
              <View style={styles.text}>
                <View style={styles.top}>
                  <Text style={styles.name}>{row.parentName}</Text>
                  <Text style={styles.when}>{row.when}</Text>
                </View>
                <Text style={styles.student}>{row.studentLabel}</Text>
                <View style={styles.bottom}>
                  <Text style={[styles.message, row.unread > 0 && styles.unread]} numberOfLines={1}>
                    {row.lastMessage}
                  </Text>
                  <CountBadge count={row.unread} />
                </View>
              </View>
            </Pressable>
          ))}
        </Card>
      ) : null}
    </ScreenContainer>
  );
};

export default ParentChatScreen;
