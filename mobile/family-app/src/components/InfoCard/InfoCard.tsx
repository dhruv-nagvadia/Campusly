import React from 'react';
import { Pressable, Text } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import { Color, Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { InfoCardProps } from './types';

/** Coloured numbers only for money and attendance meaning; counts stay navy. */
const VALUE_TONES = ['warning', 'success', 'danger'];

const InfoCard = ({ title, value, detail, tone = 'neutral', icon, onPress }: InfoCardProps) => (
  <Pressable
    accessibilityRole={onPress ? 'button' : undefined}
    disabled={!onPress}
    onPress={onPress}
    style={({ pressed }) => [
      styles.card,
      { backgroundColor: Tone[tone].faint, borderColor: Tone[tone].border },
      pressed && styles.pressed,
    ]}
  >
    <Ionicons name={icon} size={Size.iconLg} color={Tone[tone].solid} style={styles.icon} />
    <Text style={styles.title}>{title}</Text>
    <Text style={[styles.value, { color: VALUE_TONES.includes(tone) ? Tone[tone].text : Color.textPrimary }]}>
      {value}
    </Text>
    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
  </Pressable>
);

export default InfoCard;
