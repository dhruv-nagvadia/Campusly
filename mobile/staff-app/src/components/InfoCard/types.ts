import type { IconName, ToneName } from '@/utils/types';

export interface InfoCardProps {
  title: string;
  value: string;
  detail?: string;
  tone?: ToneName;
  icon: IconName;
  onPress?: () => void;
}
