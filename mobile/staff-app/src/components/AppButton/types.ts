import type { IconName } from '@/utils/types';

export type AppButtonVariant = 'primary' | 'secondary' | 'danger';

export interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  /** md 48pt (default), compact 40pt, sm 32pt. */
  size?: 'md' | 'compact' | 'sm';
  icon?: IconName;
}
