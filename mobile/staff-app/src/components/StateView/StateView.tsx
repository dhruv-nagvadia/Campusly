import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import PageSkeleton from '@/components/PageSkeleton';
import { Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import type { StateViewProps } from './types';

const DEFAULTS = {
  error: { title: 'Something went wrong', message: 'Could not load this. Check your connection and try again.', icon: 'cloud-offline-outline', tone: 'danger' },
  empty: { title: 'Nothing here yet', message: 'New items will show up here.', icon: 'file-tray-outline', tone: 'info' },
} as const;

const StateView = ({ status, title, message, icon, onRetry, inline = false }: StateViewProps) => {
  if (status === 'loading') return <PageSkeleton />;
  const base = DEFAULTS[status];
  return (
    <View style={[styles.container, inline && styles.inline]}>
      <View style={[styles.iconCircle, { backgroundColor: Tone[base.tone].soft }]}>
        <Ionicons name={icon ?? base.icon} size={Size.iconLg} color={Tone[base.tone].solid} />
      </View>
      <Text style={styles.title}>{title ?? base.title}</Text>
      <Text style={styles.message}>{message ?? base.message}</Text>
      {status === 'error' && onRetry ? (
        <View style={styles.action}>
          <AppButton title="Try again" variant="secondary" icon="refresh" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
};

export default StateView;
