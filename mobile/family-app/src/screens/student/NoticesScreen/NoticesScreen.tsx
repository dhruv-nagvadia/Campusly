import React from 'react';
import { Pressable, Text, View } from 'react-native';

import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import ScreenContainer from '@/components/ScreenContainer';
import SearchInput from '@/components/SearchInput';
import StateView from '@/components/StateView';

import { styles } from './styles';
import { useNoticesScreen } from './useNoticesScreen';

const NoticesScreen = () => {
  const { rows, search, isLoading, refreshing, errorMessage, onRefresh, onSearch, onOpen } = useNoticesScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <SearchInput value={search} onChangeText={onSearch} placeholder="Search notices" />
      {rows.length === 0 ? (
        <StateView status="empty" title="No notices found" message={search ? `Nothing matches "${search}".` : 'School notices show here.'} icon="megaphone-outline" inline />
      ) : (
        <Card padded={false}>
          {rows.map((row, index) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={row.unread ? `Unread: ${row.title}` : row.title}
              onPress={() => onOpen(row.id)}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
            >
              <IconCircle icon={row.icon} tone={row.tone} />
              <View style={styles.text}>
                <View style={styles.topRow}>
                  <Text style={styles.title} numberOfLines={1}>
                    {row.title}
                  </Text>
                  {row.unread ? <View style={styles.dot} /> : null}
                </View>
                <Text style={styles.preview} numberOfLines={2}>
                  {row.preview}
                </Text>
                <Text style={styles.when}>{row.when}</Text>
              </View>
            </Pressable>
          ))}
        </Card>
      )}
    </ScreenContainer>
  );
};

export default NoticesScreen;
