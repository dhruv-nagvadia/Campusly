import { BookOpen } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useGetSyllabusQuery, useGetSyllabusSlotQuery } from '@/api/endpoints/syllabus';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, EmptyState, PageHeader } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { EditorView } from '../parts/EditorView';
import { StartSyllabusModal } from '../parts/StartSyllabusModal';
import { plannerPath, subjectTitle } from '../syllabusUi';
import styles from '../syllabusTree.module.css';

/** Flow 14c-1, screen c2: the syllabus of one class and subject. With no syllabus yet it offers to start one (c3). */
export function SyllabusEditorPage() {
  const { schoolId } = useSchoolArea();
  const { classId = '', subjectId = '' } = useParams();
  const [params] = useSearchParams();
  const stream = params.get('stream') ?? '';
  useDocumentTitle('Syllabus');
  const [starting, setStarting] = useState(false);

  const slot = useGetSyllabusSlotQuery({ schoolId, classId, subjectId, stream });
  const syllabusId = slot.data?.syllabusId ?? '';
  const detail = useGetSyllabusQuery({ schoolId, syllabusId }, { skip: syllabusId === '' });
  const planner = plannerPath(schoolId);

  const failure = slot.error ?? (syllabusId !== '' ? detail.error : undefined);
  const loading = slot.isLoading || (syllabusId !== '' && detail.isLoading);
  const retry = () => void (slot.error ? slot.refetch() : detail.refetch());

  if (slot.data && syllabusId === '') {
    const s = slot.data;
    const title = subjectTitle(s);
    return (
      <div className={styles.page}>
        <PageHeader title={`${title}, ${s.classLabel}`} subtitle={`Academic year ${s.yearLabel}`} breadcrumb={[{ label: 'Syllabus planner', to: planner }, { label: `${s.classLabel} ${title}` }]} />
        {s.readOnlyReason && <Alert tone="info">{s.readOnlyReason}</Alert>}
        <Card>
          <EmptyState
            icon={BookOpen}
            title={`No syllabus for ${s.classLabel} ${title} yet.`}
            actions={
              <Button disabled={!s.can.start} onClick={() => setStarting(true)}>
                Start a syllabus
              </Button>
            }
          >
            Add the units, chapters and topics by hand, import a sheet, use a board template or copy another syllabus.
          </EmptyState>
        </Card>
        {starting && (
          <StartSyllabusModal
            schoolId={schoolId}
            target={{ classId: s.classId, classLabel: s.classLabel, board: s.board, stream: s.stream, streamLabel: s.streamLabel, subjectId: s.subjectId, subjectName: s.subjectName }}
            onClose={() => setStarting(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {!detail.data && <PageHeader title="Syllabus" breadcrumb={[{ label: 'Syllabus planner', to: planner }, { label: 'Syllabus' }]} />}
      <QueryState loading={loading} error={failure} retry={retry} lines={10}>
        {detail.data && syllabusId !== '' && <EditorView key={detail.data.id} schoolId={schoolId} detail={detail.data} />}
      </QueryState>
    </div>
  );
}
