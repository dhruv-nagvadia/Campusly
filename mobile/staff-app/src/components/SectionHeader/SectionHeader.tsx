import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { styles } from './styles';
import type { SectionHeaderProps } from './types';

const SectionHeader = ({ title, actionLabel, onAction }: SectionHeaderProps) => (
  <View style={styles.row}>
    <Text accessibilityRole="header" style={styles.title}>
      {title}
    </Text>
    {actionLabel && onAction ? (
      <Pressable accessibilityRole="link" onPress={onAction} hitSlop={8}>
        <Text style={styles.action}>{actionLabel}</Text>
      </Pressable>
    ) : null}
  </View>
);

export default SectionHeader;
