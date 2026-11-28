export interface DateSheetEntry {
  id: string;
  subject: string;
  startsAt: string;
  room: string;
  syllabus: string;
}

export interface StudentNotice {
  id: string;
  title: string;
  sentAt: string;
  category: string;
}

export interface StudentHome {
  greetingName: string;
  initials: string;
  classLabel: string;
  schoolName: string;
  nextExam: DateSheetEntry | null;
  examName: string;
  dateSheet: DateSheetEntry[];
  homeworkDue: number;
  attendancePercent: number;
  notices: StudentNotice[];
}
