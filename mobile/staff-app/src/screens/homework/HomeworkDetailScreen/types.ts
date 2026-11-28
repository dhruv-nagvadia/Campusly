import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackParamList } from '@/navigation/types';
import type { HomeworkStudentStatus } from '@/redux/api/homework/types';

export type HomeworkDetailScreenProps = NativeStackScreenProps<RootStackParamList, 'HomeworkDetail'>;
export type StudentFilter = 'all' | HomeworkStudentStatus;
