import type { ToneName } from '@/utils/types';

export interface HomeworkRow {
  id: string;
  classSubject: string;
  title: string;
  due: string;
  dueTone: ToneName;
  progress: number;
  progressLabel: string;
  checkedLabel: string;
  allChecked: boolean;
}
