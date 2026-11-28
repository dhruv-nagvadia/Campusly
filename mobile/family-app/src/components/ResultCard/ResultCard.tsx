import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
import { formatDate } from '@/utils/formatDate';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { ResultCardProps } from './types';

const ResultCard = ({ result, onPress }: ResultCardProps) => (
  <Card onPress={onPress}>
    <View style={styles.top}>
      <Text style={styles.title}>{result.title}</Text>
      {result.isNew ? <Pill label="New" tone="purple" /> : null}
      <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} />
    </View>
    <Text style={styles.meta}>Published {formatDate(result.publishedOn)}</Text>
    <View style={styles.scoreRow}>
      <Text style={styles.percent}>{result.percent}%</Text>
      <Text style={styles.overall}>Overall</Text>
      <Pill label={result.grade} tone="success" />
    </View>
    <ProgressBar value={result.percent / 100} tone="info" />
  </Card>
);

export default ResultCard;
