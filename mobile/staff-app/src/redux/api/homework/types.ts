export type HomeworkStudentStatus = 'pending' | 'submitted' | 'checked';

export interface HomeworkItem {
  id: string;
  classLabel: string;
  subject: string;
  title: string;
  details: string;
  assignedAt: string;
  dueDate: string;
  hasAttachment: boolean;
  total: number;
  submitted: number;
  checked: number;
}

export interface HomeworkStudent {
  id: string;
  roll: number;
  name: string;
  status: HomeworkStudentStatus;
  submittedAt: string | null;
}

export interface HomeworkDetail {
  homework: HomeworkItem;
  students: HomeworkStudent[];
}

export interface HomeworkClassOption {
  classLabel: string;
  subjects: string[];
}

export interface GiveHomeworkBody {
  classLabel: string;
  subject: string;
  title: string;
  details: string;
  dueDate: string;
  hasAttachment: boolean;
}

export interface CheckHomeworkBody {
  homeworkId: string;
  studentIds: string[];
}
