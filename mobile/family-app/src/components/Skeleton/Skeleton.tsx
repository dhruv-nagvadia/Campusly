import React from 'react';
import { Animated } from 'react-native';

import { Radius } from '@/utils/Theme';

import { styles } from './styles';
import type { SkeletonProps } from './types';
import { useSkeleton } from './useSkeleton';

const Skeleton = ({ width = '100%', height, radius = Radius.md, style }: SkeletonProps) => {
  const opacity = useSkeleton();
  return <Animated.View style={[styles.block, { width, height, borderRadius: radius, opacity }, style]} />;
};

export default Skeleton;
