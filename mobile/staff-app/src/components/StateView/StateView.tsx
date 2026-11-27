import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import { Color } from '@/utils/Theme';

import { styles } from './styles';
import type { StateViewProps } from './types';

const DEFAULT_MESSAGE = {
  loading: 'Loading…',
  error: 'Could not load this. Please try again.',
  empty: 'Nothing here yet.',
} as const;

const StateView = ({ status, message, onRetry }: StateViewProps) => (
  <View style={styles.container}>
    {status === 'loading' ? <ActivityIndicator color={Color.primary} size="large" /> : null}
    <Text style={styles.message}>{message ?? DEFAULT_MESSAGE[status]}</Text>
    {status === 'error' && onRetry ? <AppButton title="Try again" variant="secondary" onPress={onRetry} /> : null}
  </View>
);

export default StateView;
