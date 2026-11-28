import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';

export interface SkeletonProps {
  width?: DimensionValue;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}
