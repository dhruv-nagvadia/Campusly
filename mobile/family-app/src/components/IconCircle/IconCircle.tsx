import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { IconCircleProps } from './types';

const IconCircle = ({ icon, tone = 'info', shape = 'circle', size = 'md' }: IconCircleProps) => (
  <View style={[styles.base, styles[size], styles[shape], { backgroundColor: Tone[tone].soft }]}>
    <Ionicons name={icon} size={size === 'lg' ? Size.iconLg : Size.icon} color={Tone[tone].solid} />
  </View>
);

export default IconCircle;
