import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { AppButtonProps } from './types';

const LABEL_COLOR = {
  primary: Color.textOnPrimary,
  secondary: Color.textPrimary,
  danger: Color.dangerText,
} as const;

const AppButton = ({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  size = 'md',
  icon,
}: AppButtonProps) => {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        size !== 'md' && styles[size],
        pressed && styles.pressed,
        inactive && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? Color.textOnPrimary : Color.primary} />
      ) : (
        <View style={styles.content}>
          {icon ? <Ionicons name={icon} size={Size.iconSm + 2} color={variant === 'secondary' ? Color.primary : LABEL_COLOR[variant]} /> : null}
          <Text style={[styles.label, styles[`${variant}Label`], size === 'sm' && styles.smLabel]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
};

export default AppButton;
