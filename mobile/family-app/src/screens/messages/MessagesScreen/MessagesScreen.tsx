import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import SearchInput from '@/components/SearchInput';
import SectionHeader from '@/components/SectionHeader';
import SegmentedControl from '@/components/SegmentedControl';
import StateView from '@/components/StateView';
import ThreadList from '@/components/ThreadList';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useMessagesScreen } from './useMessagesScreen';

const MessagesScreen = () => {
  const {
    tab,
    tabs,
    search,
    circulars,
    threads,
    noResults,
    isLoading,
    errorMessage,
    onRetry,
    onChangeTab,
    onSearch,
    refreshing,
    onOpenCircular,
    onOpenThread,
  } = useMessagesScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRetry} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRetry}>
      <SegmentedControl options={tabs} value={tab} onChange={onChangeTab} />

      {tab === 'circulars' ? (
        <>
          <SearchInput value={search} onChangeText={onSearch} placeholder="Search circulars" />
          <Card padded={false}>
            {noResults ? <Text style={styles.empty}>No circulars match "{search}".</Text> : null}
            {!noResults && circulars.length === 0 ? <Text style={styles.empty}>No circulars yet.</Text> : null}
            {circulars.map((row, index) => (
              <Pressable
                key={row.id}
                accessibilityRole="button"
                accessibilityLabel={row.unread ? `Unread: ${row.title}` : row.title}
                onPress={() => onOpenCircular(row)}
                style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
              >
                <View style={styles.lead}>
                  {row.unread ? (
                    <View style={styles.dot} />
                  ) : (
                    <Ionicons name={row.icon} size={Size.icon - 2} color={Color.textSecondary} />
                  )}
                </View>
                <View style={styles.body}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title}>{row.title}</Text>
                    <Text style={styles.date}>{row.date}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.preview} numberOfLines={2}>
                      {row.preview}
                    </Text>
                    <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} />
                  </View>
                  {row.tag ? <Pill label={row.tag.label} tone={row.tag.tone} /> : null}
                </View>
              </Pressable>
            ))}
          </Card>

          <SectionHeader title="Chat with teacher" />
          <ThreadList threads={threads} onOpen={onOpenThread} />
        </>
      ) : (
        <ThreadList threads={threads} onOpen={onOpenThread} />
      )}
    </ScreenContainer>
  );
};

export default MessagesScreen;
