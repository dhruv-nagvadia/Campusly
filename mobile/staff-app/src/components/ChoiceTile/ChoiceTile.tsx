import React from 'react';
import { Pressable, Text } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { ChoiceTileProps } from './types';

const ChoiceTile = ({ label, icon, selected, onPress }: ChoiceTileProps) => (
  <Pressable
    accessibilityRole="radio"
    accessibilityState={{ selected }}
    onPress={onPress}
    style={[styles.tile, selected && styles.selected]}
  >
    <Ionicons name={icon} size={Size.icon} color={selected ? Color.primary : Color.textSecondary} />
    <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
  </Pressable>
);

export default ChoiceTile;
