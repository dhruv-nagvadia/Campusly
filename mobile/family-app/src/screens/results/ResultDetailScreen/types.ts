import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackParamList } from '@/navigation/types';

export type ResultDetailScreenProps = NativeStackScreenProps<RootStackParamList, 'ResultDetail'>;

export interface SubjectRow {
  subject: string;
  score: string;
  grade: string;
  ratio: number;
  recheck: boolean;
}
