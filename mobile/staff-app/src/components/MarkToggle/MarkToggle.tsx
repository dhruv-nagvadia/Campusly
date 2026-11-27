import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { MarkToggleProps } from './types';

const MarkToggle = <Key extends string>({ options, value, onChange, disabled = false }: MarkToggleProps<Key>) => (
  <View style={styles.group} accessibilityRole="radiogroup">
    {options.map((option) => {
      const selected = option.key === value;
      return (
        <Pressable
          key={option.key}
          accessibilityRole="radio"
          accessibilityLabel={option.accessibilityLabel}
          accessibilityState={{ selected, disabled }}
          disabled={disabled}
          onPress={() => onChange(option.key)}
          hitSlop={4}
          style={[
            styles.option,
            selected && { backgroundColor: Tone[option.tone].solid, borderColor: Tone[option.tone].solid },
          ]}
        >
          <Text style={[styles.label, selected && styles.selectedLabel]}>{option.label}</Text>
        </Pressable>
      );
    })}
  </View>
);

export default MarkToggle;
