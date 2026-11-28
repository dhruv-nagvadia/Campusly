import React from 'react';
import { Text, TextInput } from 'react-native';

import AppButton from '@/components/AppButton';
import BottomSheet from '@/components/BottomSheet';
import { Color } from '@/utils/Theme';

import { styles } from './styles';
import type { ReplySheetProps } from './types';
import { useReplySheet } from './useReplySheet';

/** A bottom sheet with one text box and a submit button (replies, reasons). */
const ReplySheet = ({ visible, title, subtitle, placeholder, submitLabel, minLength = 2, maxLength = 500, sending, onSubmit, onClose }: ReplySheetProps) => {
  const { text, setText, length, valid } = useReplySheet(visible, minLength);
  return (
    <BottomSheet visible={visible} title={title} subtitle={subtitle} onClose={onClose}>
      <TextInput
        accessibilityLabel={title}
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={Color.textMuted}
        maxLength={maxLength}
        multiline
        autoFocus
      />
      <Text style={styles.counter}>
        {length} / {maxLength}
      </Text>
      <AppButton title={submitLabel} icon="send" onPress={() => onSubmit(text.trim())} disabled={!valid} loading={sending} />
    </BottomSheet>
  );
};

export default ReplySheet;
