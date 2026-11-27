import type { ComponentProps } from 'react';
import type { Ionicons } from '@react-native-vector-icons/ionicons';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Meaning of a colour: used by pills, icon circles, stat cards and card accents. */
export type ToneName = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';

export interface ToneColors {
  /** Strong colour for icons, dots and accent bars. */
  solid: string;
  /** Text on a soft background. */
  text: string;
  /** Pill and icon-circle background. */
  soft: string;
  /** Very light card background. */
  faint: string;
  /** Border of a faint card. */
  border: string;
}

export interface SubjectStyle {
  tone: ToneName;
  icon: IconName;
}
