import React from 'react';
import { Pressable, Text, View } from 'react-native';

import CountBadge from '@/components/CountBadge';

import { styles } from './styles';
import type { SegmentedControlProps } from './types';

const SegmentedControl = <Key extends string>({ options, value, onChange }: SegmentedControlProps<Key>) => (
  <View style={styles.track} accessibilityRole="tablist">
    {options.map((option) => {
      const selected = option.key === value;
      return (
        <Pressable
          key={option.key}
          accessibilityRole="tab"
          accessibilityState={{ selected }}
          onPress={() => onChange(option.key)}
          style={[styles.segment, selected && styles.selected]}
        >
          <Text style={[styles.label, selected && styles.selectedLabel]}>{option.label}</Text>
          <CountBadge count={option.badge ?? 0} />
        </Pressable>
      );
    })}
  </View>
);

export default SegmentedControl;
