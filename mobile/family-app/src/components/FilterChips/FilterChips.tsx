import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { styles } from './styles';
import type { FilterChipsProps } from './types';

const FilterChips = <Key extends string>({ options, value, onChange }: FilterChipsProps<Key>) => (
  <View style={styles.wrap}>
    {options.map((option) => {
      const selected = option.key === value;
      return (
        <Pressable
          key={option.key}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          onPress={() => onChange(option.key)}
          style={[styles.chip, selected && styles.selected]}
        >
          <Text style={[styles.label, selected && styles.selectedLabel]}>
            {option.count !== undefined ? `${option.label} ${option.count}` : option.label}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

export default FilterChips;
