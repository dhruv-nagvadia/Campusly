import type { AttendanceMark } from '@/redux/api/attendance/types';
import type { ToneName } from '@/utils/types';

export interface StudentRow {
  id: string;
  roll: string;
  name: string;
  mark: AttendanceMark | null;
}

export interface CountTile {
  key: AttendanceMark;
  label: string;
  value: number;
  tone: ToneName;
}
