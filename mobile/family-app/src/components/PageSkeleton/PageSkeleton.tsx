import React from 'react';
import { View } from 'react-native';

import Skeleton from '@/components/Skeleton';
import { Radius, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { PageSkeletonProps } from './types';

/** Placeholder in the shape of a typical screen while its data loads. */
const PageSkeleton = ({ rows = 4 }: PageSkeletonProps) => (
  <View style={styles.page} accessibilityLabel="Loading" accessibilityRole="progressbar">
    <Skeleton height={Size.iconBoxLg * 2} radius={Radius.xl} />
    <View style={styles.row}>
      <Skeleton height={Size.iconBoxLg * 2} radius={Radius.lg} style={styles.half} width="auto" />
      <Skeleton height={Size.iconBoxLg * 2} radius={Radius.lg} style={styles.half} width="auto" />
    </View>
    <Skeleton width="40%" height={Size.iconSm + 2} />
    {Array.from({ length: rows }, (_, index) => (
      <View key={index} style={styles.card}>
        <Skeleton width={Size.avatar} height={Size.avatar} radius={Radius.pill} />
        <View style={styles.lines}>
          <Skeleton width="70%" height={Size.iconSm} />
          <Skeleton width="45%" height={Size.iconXs - 2} />
        </View>
      </View>
    ))}
  </View>
);

export default PageSkeleton;
