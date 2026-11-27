import React from 'react';
import { Pressable, Text } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { ListRowProps } from './types';

const ListRow = ({ label, icon, onPress, detail }: ListRowProps) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    disabled={!onPress}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
  >
    <Ionicons name={icon} size={Size.icon} color={Color.textSecondary} />
    <Text style={styles.label}>{label}</Text>
    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    {onPress ? <Ionicons name="chevron-forward" size={Size.icon} color={Color.textMuted} /> : null}
  </Pressable>
);

export default ListRow;
