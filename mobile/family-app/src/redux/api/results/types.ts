export interface ResultSummary {
  id: string;
  title: string;
  publishedOn: string;
  percent: number;
  grade: string;
  isNew: boolean;
  acknowledged: boolean;
}

export interface SubjectMark {
  subject: string;
  marks: number;
  max: number;
  grade: string;
}

export interface ExamResult extends ResultSummary {
  classLabel: string;
  subjects: SubjectMark[];
  teacherRemark: string;
  teacherName: string;
  acknowledgedAt: string | null;
  recheckSubjects: string[];
}

export interface RecheckBody {
  id: string;
  subject: string;
  reason: string;
}
