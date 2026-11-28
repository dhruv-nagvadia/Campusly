export interface SubjectTeacher {
  subject: string;
  teacher: string;
}

export interface Guardian {
  name: string;
  relation: string;
  mobile: string;
}

export interface ChildProfile {
  id: string;
  name: string;
  initials: string;
  classLabel: string;
  roll: number;
  admissionNo: string;
  dateOfBirth: string;
  bloodGroup: string;
  house: string;
  transport: string;
  classTeacher: string;
  teachers: SubjectTeacher[];
  guardians: Guardian[];
  medicalNote: string;
}
