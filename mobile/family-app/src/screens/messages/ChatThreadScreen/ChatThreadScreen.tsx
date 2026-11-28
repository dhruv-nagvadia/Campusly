import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { ChatThreadScreenProps } from './types';
import { useChatThreadScreen } from './useChatThreadScreen';

const HEADER_OFFSET = 90;

const ChatThreadScreen = (props: ChatThreadScreenProps) => {
  const { thread, rows, draft, canSend, scrollRef, isLoading, errorMessage, onRetry, onChangeDraft, onSend, onContentSizeChange } =
    useChatThreadScreen(props);

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !thread) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={HEADER_OFFSET}>
        <View style={styles.banner}>
          <Ionicons name="time-outline" size={Size.iconSm} color={Color.primary} />
          <Text style={styles.bannerText}>
            {thread.roleLabel} · {thread.replyWindow}
          </Text>
        </View>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.list} onContentSizeChange={onContentSizeChange} keyboardShouldPersistTaps="handled">
          {rows.map((row) =>
            row.kind === 'day' ? (
              <Text key={row.id} style={styles.day}>
                {row.label}
              </Text>
            ) : (
              <View key={row.id} style={[styles.bubble, row.mine ? styles.mine : styles.theirs]}>
                <Text style={[styles.text, row.mine ? styles.textMine : styles.textTheirs]}>{row.text}</Text>
                <Text style={[styles.time, row.mine ? styles.timeMine : styles.timeTheirs]}>{row.time}</Text>
              </View>
            ),
          )}
        </ScrollView>
        <View style={styles.inputBar}>
          <TextInput
            accessibilityLabel="Message"
            style={styles.input}
            value={draft}
            onChangeText={onChangeDraft}
            placeholder={`Message ${thread.teacherName}`}
            placeholderTextColor={Color.textMuted}
            multiline
            maxLength={1000}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            disabled={!canSend}
            onPress={onSend}
            style={[styles.send, !canSend && styles.sendDisabled]}
          >
            <Ionicons name="send" size={Size.iconSm + 2} color={Color.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default ChatThreadScreen;
