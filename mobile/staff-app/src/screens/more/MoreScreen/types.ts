import type { IconName } from '@/utils/types';

export interface MoreItem {
  key: string;
  label: string;
  icon: IconName;
  detail?: string;
  onPress: () => void;
}

export interface MoreSection {
  title: string;
  items: MoreItem[];
}
