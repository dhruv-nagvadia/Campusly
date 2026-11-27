import { Lock, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { isApiError } from '@/api/dto/common';
import type { ResultPreviewDto } from '@/api/dto/results';
import { useGetResultPreviewQuery } from '@/api/endpoints/results';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Drawer, EmptyState, Select, TextField } from '@/components/ui';
import { cn } from '@/lib/cn';
import { resultsSettingsPath } from '../resultsUi';
import styles from '../resultView.module.css';
import { ResultView } from './ResultView';

export interface ResultPreviewDialogProps {
  schoolId: string;
  examId: string;
  /** The class of the row the Principal or the exam cell pressed Preview on. Without it nothing can be shown. */
  classId?: string;
  /** Omitted: the first division of the class. */
  divisionId?: string;
  /** Omitted: the first student of the division by roll number. */
  studentId?: string;
  onClose: () => void;
  /** The picker changed: a new division (the student is then cleared) or a new student. The board writes them into `?division=` and `?student=`. */
  onChange: (change: { divisionId?: string; studentId?: string }) => void;
}

const MANY = 20;
const NOT_LOCKED = 'Lock the class in Marks entry first.';

/** The refusals a preview can get: 404 (the same words for missing, an Internal assessment and not allowed), 403 and 409 (not locked). */
function Refused({ error }: { error: unknown }) {
  if (isApiError(error) && error.status === 404) return <EmptyState icon={SearchX} title="This result was not found." />;
  if (isApiError(error) && (error.data.code === 'NOT_LOCKED' || error.status === 409)) return <EmptyState icon={Lock} tone="warning" title={error.data.code === 'NOT_LOCKED' ? NOT_LOCKED : error.data.message || NOT_LOCKED} />;
  if (isApiError(error) && error.status === 403) return <EmptyState icon={Lock} tone="warning" title={error.data.message || 'You cannot see this page.'} />;
  return null;
}

const isRefused = (error: unknown): boolean => isApiError(error) && [403, 404, 409].includes(error.status);

function Body({ schoolId, data, busy, onChange }: { schoolId: string; data: ResultPreviewDto; busy: boolean; onChange: ResultPreviewDialogProps['onChange'] }) {
  const [find, setFind] = useState('');
  const many = data.students.length > MANY;
  const students = useMemo(() => {
    const q = find.trim().toLowerCase();
    const list = q ? data.students.filter((s) => s.name.toLowerCase().includes(q) || String(s.roll ?? '') === q) : data.students;
    // The shown student stays in the list so the select never points at nothing.
    return list.some((s) => s.id === data.student.id) ? list : [data.student, ...list];
  }, [data.students, data.student, find]);
  return (
    <div className={cn(styles.previewBody, busy && styles.muted)} aria-busy={busy || undefined}>
      <Alert tone="info">This is a preview. Parents see this after you publish.</Alert>
      <div className={styles.previewPick}>
        {data.divisions.length > 1 && (
          <Select label="Division" value={data.divisions.find((d) => d.label === data.divisionLabel)?.id ?? ''} onChange={(e) => onChange({ divisionId: e.target.value })} options={data.divisions.map((d) => ({ value: d.id, label: d.label }))} />
        )}
        {many && <TextField label="Find a student" helper="Type a name or a roll number." value={find} onChange={(e) => setFind(e.target.value)} />}
        <Select
          label="Student"
          value={data.student.id}
          onChange={(e) => onChange({ studentId: e.target.value })}
          options={students.map((s) => ({ value: s.id, label: `${s.roll !== null ? `${s.roll}. ` : ''}${s.name}` }))}
        />
      </div>
      <div className={styles.stack}>
        <p className={styles.small}>{data.settingsLine}</p>
        <p className={styles.small}>{data.recheckLine}</p>
        {data.canEditSettings && (
          <div>
            <ButtonLink to={resultsSettingsPath(schoolId)} variant="secondary" size="sm">
              Change what parents see
            </ButtonLink>
          </div>
        )}
      </div>
      <ResultView key={`${data.student.id}-${data.view.publicationId}`} data={data.view} viewer="preview" />
    </div>
  );
}

/**
 * Flow 15c-1, screen c2: "As the parent of {student} sees it", a drawer on the board (c1). The same `ResultView` a parent gets, read only, with the settings line, the
 * re-check line and the student picker. Controlled by the board's URL (`?panel=preview&class=&division=&student=`): the board mounts it when `panel=preview`.
 */
export function ResultPreviewDialog({ schoolId, examId, classId, divisionId, studentId, onClose, onChange }: ResultPreviewDialogProps) {
  const { data, isLoading, isFetching, error, refetch } = useGetResultPreviewQuery({ schoolId, examId, classId: classId ?? '', divisionId, studentId }, { skip: !classId });
  const subtitle = data ? `Preview: ${data.student.name}, ${data.divisionLabel}` : undefined;
  return (
    <Drawer
      open
      onClose={onClose}
      title="Result preview"
      subtitle={subtitle}
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {!classId ? (
        <EmptyState icon={SearchX} title="Choose a class to preview its result." />
      ) : !data && !isLoading && isRefused(error) ? (
        <Refused error={error} />
      ) : (
        <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
          {data && <Body schoolId={schoolId} data={data} busy={isFetching} onChange={onChange} />}
        </QueryState>
      )}
    </Drawer>
  );
}
