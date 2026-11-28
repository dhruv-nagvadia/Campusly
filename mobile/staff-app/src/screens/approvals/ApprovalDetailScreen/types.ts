import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackParamList } from '@/navigation/types';

export type ApprovalDetailScreenProps = NativeStackScreenProps<RootStackParamList, 'ApprovalDetail'>;

export interface HistoryStep {
  key: string;
  label: string;
  when: string;
  done: boolean;
}
