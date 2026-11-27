import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';

import AppButton from '@/components/AppButton';
import { Color } from '@/utils/Theme';

import { styles } from './styles';
import type { RemarkModalProps } from './types';
import { useRemarkModal } from './useRemarkModal';

const RemarkModal = ({
  visible,
  title,
  subtitle,
  confirmLabel,
  minLength,
  maxLength,
  loading = false,
  error,
  onConfirm,
  onCancel,
}: RemarkModalProps) => {
  const { remark, valid, counter, localError, onChange, onBlur } = useRemarkModal(visible, minLength, maxLength);
  const shownError = localError ?? error;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} accessibilityLabel="Close" onPress={onCancel} />
        <View style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          <TextInput
            accessibilityLabel={title}
            style={[styles.input, shownError ? styles.inputError : null]}
            value={remark}
            onChangeText={onChange}
            onBlur={onBlur}
            placeholder="Say what needs to change"
            placeholderTextColor={Color.textMuted}
            maxLength={maxLength}
            multiline
            autoFocus
          />
          <View style={styles.metaRow}>
            <Text style={styles.error}>{shownError ?? ''}</Text>
            <Text style={styles.counter}>{counter}</Text>
          </View>
          <View style={styles.actions}>
            <View style={styles.action}>
              <AppButton title="Cancel" variant="secondary" onPress={onCancel} disabled={loading} />
            </View>
            <View style={styles.action}>
              <AppButton title={confirmLabel} onPress={() => onConfirm(remark.trim())} disabled={!valid} loading={loading} />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default RemarkModal;
