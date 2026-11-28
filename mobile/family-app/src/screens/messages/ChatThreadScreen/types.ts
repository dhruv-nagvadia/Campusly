import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackParamList } from '@/navigation/types';

export type ChatThreadScreenProps = NativeStackScreenProps<RootStackParamList, 'ChatThread'>;

export interface BubbleRow {
  kind: 'bubble';
  id: string;
  mine: boolean;
  text: string;
  time: string;
}

export interface DayRow {
  kind: 'day';
  id: string;
  label: string;
}

export type ChatRow = BubbleRow | DayRow;
