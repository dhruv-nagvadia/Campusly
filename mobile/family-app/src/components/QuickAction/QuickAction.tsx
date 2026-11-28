import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import CountBadge from '@/components/CountBadge';
import { Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { QuickActionProps } from './types';

const QuickAction = ({ label, icon, tone = 'info', badge = 0, onPress }: QuickActionProps) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
    <View style={[styles.circle, { backgroundColor: Tone[tone].soft }]}>
      <Ionicons name={icon} size={Size.iconLg - 2} color={Tone[tone].solid} />
      <View style={styles.badge}>
        <CountBadge count={badge} />
      </View>
    </View>
    <Text style={styles.label} numberOfLines={1}>
      {label}
    </Text>
  </Pressable>
);

export default QuickAction;
