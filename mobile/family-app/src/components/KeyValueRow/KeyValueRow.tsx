import React from 'react';
import { Text, View } from 'react-native';

import { styles } from './styles';
import type { KeyValueRowProps } from './types';

const KeyValueRow = ({ label, value, strong = false, divider = false }: KeyValueRowProps) => (
  <View style={[styles.row, divider && styles.divider]}>
    <Text style={styles.label}>{label}</Text>
    <Text style={[styles.value, strong && styles.strong]}>{value}</Text>
  </View>
);

export default KeyValueRow;
