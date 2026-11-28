export interface Absentee {
  id: string;
  roll: number;
  name: string;
  parentName: string;
  parentMobile: string;
  reason: string | null;
}

export interface ClassAttendanceSummary {
  id: string;
  classLabel: string;
  teacher: string;
  present: number;
  total: number;
  marked: boolean;
  absentees: Absentee[];
}

export interface WeekPoint {
  day: string;
  percent: number;
}

export interface SchoolAttendance {
  dateLabel: string;
  present: number;
  total: number;
  staffPresent: number;
  staffTotal: number;
  notMarked: number;
  week: WeekPoint[];
  classes: ClassAttendanceSummary[];
}
