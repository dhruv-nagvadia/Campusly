import { BookOpen, Lock, SearchX, Settings } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { PlannerClassDto, PlannerDto, PlannerSubjectDto, SyllabusState } from '@/api/dto/syllabus';
import { useGetSyllabusPlannerQuery } from '@/api/endpoints/syllabus';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader, Select } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { PlannerClassCard } from '../parts/PlannerClassCard';
import { StartSyllabusModal } from '../parts/StartSyllabusModal';
import { plural, requestsPath, settingsPath, STATE_LABEL, type SyllabusTarget } from '../syllabusUi';
import styles from '../planner.module.css';

const STATES: SyllabusState[] = ['none', 'draft', 'published'];
const isState = (v: string | null): v is SyllabusState => STATES.some((s) => s === v);
const YEAR_TONE = { upcoming: 'info', current: 'accent', closed: 'neutral' } as const;
const YEAR_LABEL = { upcoming: 'Upcoming', current: 'Current', closed: 'Closed' } as const;

/** Flow 14c-1, screen c1: every class and subject of the year with the state of its syllabus, and the way to start or open one. */
export function SyllabusPlannerPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Syllabus planner');
  const [params, setParams] = useSearchParams();
  const group = params.get('group') ?? '';
  const classId = params.get('classId') ?? '';
  const statusParam = params.get('status');
  const status = isState(statusParam) ? statusParam : '';
  const [starting, setStarting] = useState<SyllabusTarget | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useGetSyllabusPlannerQuery({ schoolId });

  const go = (patch: Record<string, string>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );
  const filtered = group !== '' || classId !== '' || status !== '';
  const clear = () => go({ group: '', classId: '', status: '' });

  const header = (
    <PageHeader
      title="Syllabus planner"
      subtitle="Build and publish the syllabus of every class and subject."
      actions={
        <ButtonLink variant="secondary" to={settingsPath(schoolId)} iconLeft={<Settings size={16} aria-hidden="true" />}>
          Syllabus settings
        </ButtonLink>
      }
    />
  );

  if (isApiError(error) && error.status === 403 && !data) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You do not have access to the syllabus planner.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {error && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            <div className={styles.yearLine}>
              <Badge tone={YEAR_TONE[data.yearStatus]}>{YEAR_LABEL[data.yearStatus]}</Badge>
              <span className={styles.muted}>{`Academic year ${data.yearLabel}`}</span>
              {data.scopeLine && <span className={styles.muted}>{data.scopeLine}</span>}
            </div>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {data.pendingRequests > 0 && (
              <p className={styles.muted}>
                {`${plural(data.pendingRequests, 'date-change request')} ${data.pendingRequests === 1 ? 'is' : 'are'} waiting. `}
                <Link className={styles.link} to={requestsPath(schoolId)}>
                  Open date-change requests
                </Link>
              </p>
            )}
            <Tiles data={data} />
            <Body
              schoolId={schoolId}
              data={data}
              group={group}
              classId={classId}
              status={status}
              filtered={filtered}
              busy={isFetching}
              onFilter={go}
              onClear={clear}
              onStart={(cls, s) => setStarting({ classId: cls.classId, classLabel: cls.classLabel, board: cls.board, stream: s.stream, streamLabel: s.streamLabel, subjectId: s.subjectId, subjectName: s.subjectName })}
            />
          </>
        )}
      </QueryState>
      {starting && <StartSyllabusModal schoolId={schoolId} target={starting} onClose={() => setStarting(null)} />}
    </div>
  );
}

function Tiles({ data }: { data: PlannerDto }) {
  const { tiles } = data;
  return (
    <ul className={styles.tiles} aria-label="Syllabus status of the subjects">
      <li className={styles.tile}>
        <span className={styles.tileLabel}>No syllabus</span>
        <span className={styles.tileValue}>{tiles.noSyllabus}</span>
      </li>
      <li className={styles.tile}>
        <span className={styles.tileLabel}>Draft</span>
        <span className={styles.tileValue}>{tiles.draft}</span>
      </li>
      <li className={styles.tile}>
        <span className={styles.tileLabel}>Published</span>
        <span className={styles.tileValue}>{tiles.published}</span>
      </li>
    </ul>
  );
}

interface BodyProps {
  schoolId: string;
  data: PlannerDto;
  group: string;
  classId: string;
  status: SyllabusState | '';
  filtered: boolean;
  busy: boolean;
  onFilter: (patch: Record<string, string>) => void;
  onClear: () => void;
  onStart: (cls: PlannerClassDto, subject: PlannerSubjectDto) => void;
}

function Body({ schoolId, data, group, classId, status, filtered, busy, onFilter, onClear, onStart }: BodyProps) {
  if (data.classes.length === 0) {
    return (
      <Card>
        <EmptyState icon={BookOpen} title="No class to show.">
          {data.readOnlyReason ?? 'Classes and their subjects appear here once they are set up for this year.'}
        </EmptyState>
      </Card>
    );
  }
  const classes = data.classes
    .filter((c) => (group === '' || c.groupId === group) && (classId === '' || c.classId === classId))
    .map((c) => ({ cls: c, subjects: c.subjects.filter((s) => status === '' || s.status === status) }))
    .filter((c) => c.subjects.length > 0);
  // The class filter lists the classes of the chosen group only.
  const classChoices = data.classes.filter((c) => group === '' || c.groupId === group);

  return (
    <>
      <Card padded={false}>
        <form className={styles.filters} role="search" aria-label="Filter the syllabus planner" onSubmit={(e) => e.preventDefault()}>
          {data.groups.length > 0 && (
            <Select label="Class group" value={group} onChange={(e) => onFilter({ group: e.target.value, classId: '' })} options={[{ value: '', label: 'All class groups' }, ...data.groups.map((g) => ({ value: g.id, label: g.label }))]} />
          )}
          <Select label="Class" value={classId} onChange={(e) => onFilter({ classId: e.target.value })} options={[{ value: '', label: 'All classes' }, ...classChoices.map((c) => ({ value: c.classId, label: `${c.classLabel} (${c.board})` }))]} />
          <Select label="Status" value={status} onChange={(e) => onFilter({ status: e.target.value })} options={[{ value: '', label: 'All statuses' }, ...STATES.map((s) => ({ value: s, label: STATE_LABEL[s] }))]} />
        </form>
        {filtered && (
          <div className={styles.filterActions}>
            <Button size="sm" variant="secondary" onClick={onClear}>
              Clear filters
            </Button>
          </div>
        )}
      </Card>
      {classes.length === 0 ? (
        <Card>
          <EmptyState icon={SearchX} title="No subject matches.">
            <Button variant="secondary" size="sm" onClick={onClear}>
              Clear filters
            </Button>
          </EmptyState>
        </Card>
      ) : (
        <ul className={cn(styles.classes, busy && styles.busy)} aria-busy={busy || undefined} aria-label="Classes">
          {classes.map(({ cls, subjects }) => (
            <li key={cls.classId}>
              <PlannerClassCard schoolId={schoolId} cls={cls} subjects={subjects} onStart={onStart} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
