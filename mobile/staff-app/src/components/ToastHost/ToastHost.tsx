import React from 'react';
import { Animated, Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Size, Spacing, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { ToastIcons } from './types';
import { useToastHost } from './useToastHost';

const ICONS: ToastIcons = {
  success: 'checkmark-circle',
  danger: 'alert-circle',
  warning: 'warning',
  info: 'information-circle',
  neutral: 'information-circle',
  purple: 'sparkles',
};

/** Renders the current toast above every screen. Mount once, in App. */
const ToastHost = () => {
  const insets = useSafeAreaInsets();
  const { toast, animatedStyle, onDismiss } = useToastHost();
  if (!toast) return null;

  return (
    <Animated.View pointerEvents="box-none" style={[styles.wrapper, { top: insets.top + Spacing.xs }, animatedStyle]}>
      <Pressable accessibilityRole="alert" onPress={onDismiss} style={styles.toast}>
        <Ionicons name={ICONS[toast.tone]} size={Size.icon} color={toast.tone === 'neutral' ? Tone.info.soft : Tone[toast.tone].soft} />
        <Text style={styles.message}>{toast.message}</Text>
      </Pressable>
    </Animated.View>
  );
};

export default ToastHost;
