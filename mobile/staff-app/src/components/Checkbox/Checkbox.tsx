import React from 'react';
import { Pressable } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { CheckboxProps } from './types';

const Checkbox = ({ checked, onPress, accessibilityLabel }: CheckboxProps) => (
  <Pressable
    accessibilityRole="checkbox"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ checked }}
    onPress={onPress}
    hitSlop={8}
    style={[styles.box, checked && styles.checked]}
  >
    {checked ? <Ionicons name="checkmark" size={Size.iconSm} color={Color.white} /> : null}
  </Pressable>
);

export default Checkbox;
