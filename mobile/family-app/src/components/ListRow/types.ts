import type { ComponentProps } from 'react';
import type { Ionicons } from '@react-native-vector-icons/ionicons';

export interface ListRowProps {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress?: () => void;
  detail?: string;
}
