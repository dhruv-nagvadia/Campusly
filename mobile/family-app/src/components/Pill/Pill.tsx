import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { PillProps } from './types';

const Pill = ({ label, tone = 'neutral', icon }: PillProps) => (
  <View style={[styles.pill, { backgroundColor: Tone[tone].soft }]}>
    {icon ? <Ionicons name={icon} size={Size.iconXs} color={Tone[tone].text} /> : null}
    <Text style={[styles.label, { color: Tone[tone].text }]}>{label}</Text>
  </View>
);

export default Pill;
