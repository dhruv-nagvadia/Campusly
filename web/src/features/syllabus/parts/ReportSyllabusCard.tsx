import { Download } from 'lucide-react';
import { useState } from 'react';
import { useGetSyllabusPlannerQuery } from '@/api/endpoints/syllabus';
import { Button, Card, Select, Skeleton } from '@/components/ui';
import { subjectTitle } from '../syllabusUi';
import { useSyllabusSheet } from './ReportSyllabusSheet';
import styles from '../report.module.css';

/** The syllabus sheet on the report page: pick a class and a subject that has a syllabus, then download it as a CSV. The print version is on the editor. */
export function ReportSyllabusCard({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error } = useGetSyllabusPlannerQuery({ schoolId });
  const [classId, setClassId] = useState('');
  const [subjectKey, setSubjectKey] = useState('');

  const classes = (data?.classes ?? []).filter((c) => c.subjects.some((s) => s.syllabusId));
  const cls = classes.find((c) => c.classId === classId) ?? classes[0];
  const subjects = (cls?.subjects ?? []).filter((s) => s.syllabusId);
  const subject = subjects.find((s) => `${s.subjectId}|${s.stream}` === subjectKey) ?? subjects[0];
  const sheet = useSyllabusSheet(schoolId, subject?.syllabusId ?? null);

  // A person the planner refuses, or a school with no syllabus yet, has nothing to pick here.
  if (error || (!isLoading && classes.length === 0)) return null;

  return (
    <Card title="Syllabus sheet" className="no-print">
      <p className={styles.muted}>The whole structure of one subject with periods, topics and outcomes, for the staff room or a Board visit.</p>
      {isLoading ? (
        <Skeleton lines={2} />
      ) : (
        <div className={styles.sheetCard}>
          <Select label="Class" value={cls?.classId ?? ''} onChange={(e) => (setClassId(e.target.value), setSubjectKey(''))} options={classes.map((c) => ({ value: c.classId, label: `${c.classLabel} (${c.board})` }))} />
          <Select label="Subject" value={subject ? `${subject.subjectId}|${subject.stream}` : ''} onChange={(e) => setSubjectKey(e.target.value)} options={subjects.map((s) => ({ value: `${s.subjectId}|${s.stream}`, label: `${subjectTitle(s)}${s.status === 'draft' ? ' (Draft)' : ''}` }))} />
          <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={sheet.csvBusy} disabled={!subject || sheet.busy} onClick={sheet.csv}>
            Download syllabus sheet (CSV)
          </Button>
        </div>
      )}
    </Card>
  );
}
