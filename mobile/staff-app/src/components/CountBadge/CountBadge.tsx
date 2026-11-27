import React from 'react';
import { Text, View } from 'react-native';

import { styles } from './styles';
import type { CountBadgeProps } from './types';

const CountBadge = ({ count }: CountBadgeProps) =>
  count > 0 ? (
    <View style={styles.badge} accessibilityLabel={`${count} unread`}>
      <Text style={styles.text}>{count > 99 ? '99+' : count}</Text>
    </View>
  ) : null;

export default CountBadge;
