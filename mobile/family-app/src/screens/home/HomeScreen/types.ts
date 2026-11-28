import type { HomeTarget } from '@/redux/api/home/types';
import type { IconName, ToneName } from '@/utils/types';

export interface UpcomingRow {
  id: string;
  title: string;
  startsAt: string;
  when: string;
}

export interface QuickActionItem {
  id: string;
  label: string;
  icon: IconName;
  tone: ToneName;
  target: HomeTarget;
  badge: number;
}
