import React from 'react';
import { Pressable, View } from 'react-native';

import { Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { CardProps } from './types';

const Card = ({ children, accent, padded = true, onPress }: CardProps) => {
  const style = [
    styles.card,
    padded && styles.padded,
    accent && [styles.accent, { borderLeftColor: Tone[accent].solid }],
  ];
  if (!onPress) return <View style={style}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [style, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
};

export default Card;
