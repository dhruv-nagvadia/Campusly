export type PeriodKind = 'class' | 'break' | 'free';

export interface Period {
  id: string;
  start: string;
  end: string;
  kind: PeriodKind;
  subject: string;
  classLabel: string;
  room: string;
}

export interface TimetableDay {
  key: string;
  label: string;
  date: string;
  periods: Period[];
}

export interface WeekTimetable {
  todayKey: string;
  days: TimetableDay[];
}
