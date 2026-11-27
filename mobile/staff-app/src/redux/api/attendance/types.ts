/** P present, A absent, L late. */
export type AttendanceMark = 'P' | 'A' | 'L';

export interface RosterStudent {
  id: string;
  roll: number;
  name: string;
  mark: AttendanceMark;
}

export interface ClassAttendance {
  classLabel: string;
  periodLabel: string;
  date: string;
  /** Attendance should be submitted by this time. */
  markBy: string;
  submittedAt: string | null;
  students: RosterStudent[];
}

export interface SubmitAttendanceBody {
  marks: Record<string, AttendanceMark>;
}
