import type { IconName, ToneName } from '@/utils/types';

export interface StudentStat {
  id: string;
  label: string;
  value: string;
  icon: IconName;
  tone: ToneName;
  onPress: () => void;
}

export interface NoticeRow {
  id: string;
  title: string;
  when: string;
  icon: IconName;
  tone: ToneName;
}
