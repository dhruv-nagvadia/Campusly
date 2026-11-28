import type { IconName, ToneName } from '@/utils/types';

export interface QuickActionProps {
  label: string;
  icon: IconName;
  tone?: ToneName;
  badge?: number;
  onPress: () => void;
}
