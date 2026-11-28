import React from 'react';
import { View } from 'react-native';

import { Spacing, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { ProgressBarProps } from './types';

const ProgressBar = ({ value, tone = 'info', height = Spacing.xs }: ProgressBarProps) => {
  const percent = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View
      style={[styles.track, { height }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
    >
      <View style={[styles.fill, { width: `${percent}%`, backgroundColor: Tone[tone].solid }]} />
    </View>
  );
};

export default ProgressBar;
