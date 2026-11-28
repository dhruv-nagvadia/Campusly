import { TEACHERS } from '@/mock/data/people';
import type { ExamResult, SubjectMark } from '@/redux/api/results/types';

/** CBSE nine-point grades. */
export const gradeFor = (percent: number): string =>
  percent >= 91 ? 'A1' : percent >= 81 ? 'A2' : percent >= 71 ? 'B1' : percent >= 61 ? 'B2' : percent >= 51 ? 'C1' : percent >= 41 ? 'C2' : percent >= 33 ? 'D' : 'E';

const marks = (subject: string, got: number, max: number): SubjectMark => ({ subject, marks: got, max, grade: gradeFor((got / max) * 100) });

const result = (id: string, title: string, publishedOn: string, subjects: SubjectMark[], remark: string, isNew: boolean, acknowledgedAt: string | null): ExamResult => {
  const total = subjects.reduce((sum, s) => sum + s.marks, 0);
  const max = subjects.reduce((sum, s) => sum + s.max, 0);
  const percent = Math.round((total / max) * 1000) / 10;
  return {
    id,
    title,
    publishedOn,
    percent,
    grade: gradeFor(percent),
    isNew,
    acknowledged: acknowledgedAt !== null,
    classLabel: 'Class 5-A',
    subjects,
    teacherRemark: remark,
    teacherName: TEACHERS.English,
    acknowledgedAt,
    recheckSubjects: [],
  };
};

export const buildResults = (): ExamResult[] => [
  result('res_half', 'Half-yearly exam', '2026-11-20T16:00:00', [
    marks('English', 46, 50), marks('Maths', 43, 50), marks('Science', 44, 50),
    marks('Social Science', 41, 50), marks('Hindi', 43, 50), marks('Gujarati', 42, 50),
  ], 'Aarav is attentive and reads well. He should practise long division and map work.', true, null),
  result('res_ut1', 'Unit Test 1', '2026-08-02T16:00:00', [
    marks('English', 23, 25), marks('Maths', 22, 25), marks('Science', 21, 25),
    marks('Social Science', 21, 25), marks('Hindi', 22, 25), marks('Gujarati', 23, 25),
  ], 'A very good start to the year. Keep it up!', false, '2026-08-03T09:10:00'),
];
