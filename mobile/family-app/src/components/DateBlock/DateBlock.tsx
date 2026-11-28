import React from 'react';
import { Text, View } from 'react-native';

import { formatDayOfMonth, formatMonthTag } from '@/utils/formatDate';
import { Color, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { DateBlockProps } from './types';

/** "DEC / 05" tile for lists of dated items. */
const DateBlock = ({ iso, tone = 'info' }: DateBlockProps) => (
  <View style={[styles.block, { backgroundColor: Tone[tone].soft }]}>
    <Text style={[styles.month, { color: Tone[tone].solid }]}>{formatMonthTag(iso)}</Text>
    <Text style={[styles.day, { color: Color.textPrimary }]}>{formatDayOfMonth(iso)}</Text>
  </View>
);

export default DateBlock;
