import { BookOpen, History, Users, Wand2 } from 'lucide-react';
import { useState } from 'react';
import type { AllocationDto, AllocDivisionDto, AllocSubjectDto, AllocTeacherDto, SeatDto, SubjectNeedDto } from '@/api/dto/timetable';
import { useGetAllocationQuery } from '@/api/endpoints/timetable';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, Checkbox, EmptyState, PageHeader, ProgressBar, Select, Tabs } from '@/components/ui';
import { YearBadge } from '@/features/academic/parts/YearBadge';
import { YearPicker } from '@/features/academic/parts/YearPicker';
import { useYearChoice } from '@/features/academic/useYearChoice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { formatDate } from '@/lib/format';
import { ChangeSeatDrawer, type SeatTarget } from '../parts/ChangeSeatDrawer';
import { FillModal, HistoryDrawer, SplitDrawer, TeacherLoadDrawer } from '../parts/AllocationDialogs';
import { SubjectTeachersDrawer, TeacherSubjectsDrawer, TeachersNeeded } from '../parts/TeachersNeeded';
import styles from '../timetable.module.css';

type Dialog =
  | { kind: 'seat'; target: SeatTarget }
  | { kind: 'split'; division: AllocDivisionDto; subject: AllocSubjectDto }
  | { kind: 'history'; division: AllocDivisionDto }
  | { kind: 'teacher'; staffId: string }
  | { kind: 'subjectTeachers'; row: SubjectNeedDto }
  | { kind: 'teacherSubjects'; staffId: string }
  | { kind: 'fill' }
  | null;

/** Flow 7, screens 1 to 6: Who is class teacher and who teaches each subject, division by division. */
export function AllocationPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const choice = useYearChoice(schoolId);
  const yearId = choice.year?.id ?? '';
  const query = useGetAllocationQuery({ schoolId, yearId }, { skip: !yearId });
  useDocumentTitle('Teacher allocation');
  const name = query.data?.schoolName ?? '';

  return (
    <div className={styles.page}>
      <PageHeader
        title="Teacher allocation"
        subtitle={
          <span className={styles.inline}>
            {name}
            {choice.year && <YearBadge status={choice.year.status} reopened={choice.year.reopened} />}
          </span>
        }
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: name || 'School', to: `/schools/${schoolId}` }, { label: 'Teacher allocation' }] : undefined}
      />
      <QueryState loading={choice.isLoading || (!!yearId && query.isLoading)} error={choice.error ?? query.error} retry={() => void (choice.refetch(), query.refetch())} lines={8}>
        {!yearId ? (
          <Card>
            <EmptyState icon={Users} title="Add an academic year first." actions={<ButtonLink to={`/schools/${schoolId}/years`}>Academic years</ButtonLink>}>
              Teachers are given to the classes of a year.
            </EmptyState>
          </Card>
        ) : (
          query.data && <Allocation key={query.data.year.id} data={query.data} schoolId={schoolId} />
        )}
      </QueryState>
    </div>
  );
}

const seatLabel = (s: SeatDto) => (s.part === 'theory' ? 'Theory' : s.part === 'practical' ? 'Practical' : '');

function Allocation({ data, schoolId }: { data: AllocationDto; schoolId: string }) {
  const [tab, setTab] = useState('class');
  const [dialog, setDialog] = useState<Dialog>(null);
  const classKeys = [...new Set(data.divisions.map((d) => d.classKey))];
  const firstOpen = data.divisions.find((d) => d.missing > 0)?.classKey ?? classKeys[0] ?? '';
  const [classKey, setClassKey] = useState(firstOpen);
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const close = () => setDialog(null);
  const canChange = data.can.change;

  if (data.divisions.length === 0) {
    return (
      <Card>
        <EmptyState icon={BookOpen} title={`${data.year.name} has no classes yet.`} actions={<ButtonLink to={`/schools/${schoolId}/classes`}>Classes and divisions</ButtonLink>}>
          Add the classes and divisions first. Then give each one its teachers here.
        </EmptyState>
      </Card>
    );
  }

  const withTeacher = data.required - data.missing;
  const complete = data.divisions.filter((d) => !d.pre && d.missing === 0).length;
  const timed = data.divisions.filter((d) => !d.pre).length;
  const shown = data.divisions.filter((d) => d.classKey === classKey && (!onlyEmpty || d.missing > 0 || (d.pre && !d.classTeacher.staff)));
  const classOptions = classKeys.map((k) => {
    const missing = data.divisions.filter((d) => d.classKey === k).reduce((n, d) => n + d.missing, 0);
    const label = data.divisions.find((d) => d.classKey === k)?.className ?? k;
    return { value: k, label: missing > 0 ? `${label} · ${missing} empty` : label };
  });

  return (
    <>
      <Card>
        <div className={styles.summary}>
          <div className={styles.stat}>
            <span className={styles.statNumber}>
              {withTeacher} / {data.required}
            </span>
            <span className={styles.small}>subject seats have a teacher</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statNumber}>
              {complete} / {timed}
            </span>
            <span className={styles.small}>divisions ready for a timetable</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statNumber}>{data.teachers.length}</span>
            <span className={styles.small}>teachers</span>
          </div>
        </div>
      </Card>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {data.missing > 0 && (
        <Alert tone="warning" title={`${data.missing} ${data.missing === 1 ? 'seat has' : 'seats have'} no teacher`}>
          A division can get its timetable once every subject has a teacher.
        </Alert>
      )}
      {data.changeStarts && <p className={styles.small}>{data.year.name} is running, so a change starts on a date and the old teacher stays in the history.</p>}

      <Tabs
        label="Teacher allocation"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'class', label: 'By class' },
          { id: 'teacher', label: 'By teacher', count: data.teachers.length },
          { id: 'needs', label: 'Teachers needed', ...(data.needs.more > 0 || data.needs.rows.some((r) => r.short > 0) ? { count: Math.max(data.needs.more, data.needs.rows.filter((r) => r.short > 0).length) } : {}) },
        ]}
      />

      {tab === 'class' ? (
        <>
          <div className={styles.toolbar}>
            <Select className={styles.toolbarField} label="Class" value={classKey} onChange={(e) => setClassKey(e.target.value)} options={classOptions} />
            <Checkbox label="Only seats with no teacher" checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} />
            <YearPicker schoolId={schoolId} className={styles.toolbarField} />
            {canChange && data.missing > 0 && (
              <Button variant="secondary" iconLeft={<Wand2 size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'fill' })}>
                Fill empty seats
              </Button>
            )}
          </div>
          <div className={styles.divCards}>
            {shown.length === 0 ? (
              <Card>
                <EmptyState title="Every seat of this class has a teacher.">Pick another class, or clear the filter.</EmptyState>
              </Card>
            ) : (
              shown.map((d) => <DivisionCard key={d.id} division={d} onDialog={setDialog} />)
            )}
          </div>
        </>
      ) : tab === 'teacher' ? (
        <Workload teachers={data.teachers} canMark={data.can.mark} onOpen={(staffId) => setDialog({ kind: 'teacher', staffId })} onSubjects={(staffId) => setDialog({ kind: 'teacherSubjects', staffId })} />
      ) : (
        <TeachersNeeded data={data} onSubject={(row) => setDialog({ kind: 'subjectTeachers', row })} />
      )}

      {dialog?.kind === 'seat' && <ChangeSeatDrawer schoolId={schoolId} data={data} target={dialog.target} onClose={close} />}
      {dialog?.kind === 'split' && <SplitDrawer schoolId={schoolId} data={data} division={dialog.division} subject={dialog.subject} onClose={close} />}
      {dialog?.kind === 'history' && <HistoryDrawer schoolId={schoolId} data={data} division={dialog.division} onClose={close} />}
      {dialog?.kind === 'teacher' && <TeacherLoadDrawer schoolId={schoolId} data={data} staffId={dialog.staffId} onClose={close} />}
      {dialog?.kind === 'subjectTeachers' && <SubjectTeachersDrawer schoolId={schoolId} data={data} row={dialog.row} onClose={close} />}
      {dialog?.kind === 'teacherSubjects' && <TeacherSubjectsDrawer schoolId={schoolId} data={data} staffId={dialog.staffId} onClose={close} />}
      {dialog?.kind === 'fill' && <FillModal schoolId={schoolId} data={data} classKey={classKey} onClose={close} />}
    </>
  );
}

function SeatLine({ seat }: { seat: SeatDto }) {
  return (
    <span className={styles.seatTeacher}>
      {seat.staff ? <strong>{seat.staff.name}</strong> : <span className={styles.empty}>No teacher</span>}
      {seat.staff && seat.staffStatus && seat.staffStatus !== 'active' && <Badge tone="danger">{seat.staffStatus === 'notice' ? 'On notice' : 'Has left'}</Badge>}
      {seat.staff && seat.leaveUntil && <Badge tone="warning">On leave until {formatDate(seat.leaveUntil)}</Badge>}
      {seat.staff && seat.since && <span className={styles.small}>since {formatDate(seat.since)}</span>}
      {seat.next && (
        <span className={styles.small}>
          {seat.next.staff?.name ?? 'No teacher'} from {formatDate(seat.next.from)}
        </span>
      )}
    </span>
  );
}

function DivisionCard({ division, onDialog }: { division: AllocDivisionDto; onDialog: (d: Dialog) => void }) {
  const editable = division.editable;
  return (
    <section className={styles.divCard} aria-label={`Teachers of ${division.label}`}>
      <div className={styles.divHead}>
        <span className={styles.divTitle}>
          <strong>{division.label}</strong>
          {division.stream && <span className={styles.small}>{division.stream}</span>}
        </span>
        <span className={styles.inline}>
          {division.pre ? <Badge tone="info">Class teacher only</Badge> : division.missing === 0 ? <Badge tone="success">All subjects have a teacher</Badge> : <Badge tone="warning">{division.missing} empty</Badge>}
          <Button size="sm" variant="ghost" iconLeft={<History size={16} aria-hidden="true" />} onClick={() => onDialog({ kind: 'history', division })}>
            History
          </Button>
        </span>
      </div>

      <div className={styles.seatList}>
        {(['class', 'co'] as const).map((role) => {
          const seat = role === 'class' ? division.classTeacher : division.coTeacher;
          if (role === 'co' && !seat.staff && !editable) return null;
          return (
            <div key={role} className={styles.seat}>
              <span className={styles.seatName}>
                <strong>{role === 'class' ? 'Class teacher' : 'Co-class teacher'}</strong>
              </span>
              <span />
              <SeatLine seat={seat} />
              <span className={styles.seatActions}>
                {editable ? (
                  <Button size="sm" variant="ghost" onClick={() => onDialog({ kind: 'seat', target: { kind: 'class', division, role, seat } })} aria-label={`${seat.staff ? 'Change' : 'Set'} ${role === 'class' ? 'class teacher' : 'co-class teacher'} of ${division.label}`}>
                    {seat.staff ? 'Change' : 'Set'}
                  </Button>
                ) : null}
              </span>
            </div>
          );
        })}
        {division.subjects.map((subject) =>
          subject.seats.map((seat) => (
            <div key={`${subject.subjectId}-${seat.part}`} className={styles.seat}>
              <span className={styles.seatName}>
                <strong>
                  {seatLabel(seat) ? `${seatLabel(seat)} of ` : ''}
                  {subject.name}
                </strong>
                {subject.electiveGroup && <span className={styles.small}>Elective: {subject.electiveGroup}</span>}
              </span>
              <span className={styles.seatPeriods}>{seat.periods} periods</span>
              <SeatLine seat={seat} />
              <span className={styles.seatActions}>
                {editable && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => onDialog({ kind: 'seat', target: { kind: 'subject', division, subject, seat } })} aria-label={`${seat.staff ? 'Change' : 'Set'} teacher of ${subject.name} in ${division.label}`}>
                      {seat.staff ? 'Change' : 'Set'}
                    </Button>
                    {seat.part !== 'practical' && subject.canSplit && (
                      <Button size="sm" variant="ghost" onClick={() => onDialog({ kind: 'split', division, subject })} aria-label={`${subject.split ? 'Change the split of' : 'Split'} ${subject.name} in ${division.label}`}>
                        {subject.split ? 'Change split' : 'Split'}
                      </Button>
                    )}
                  </>
                )}
              </span>
            </div>
          )),
        )}
      </div>
      {division.pre && <p className={styles.small}>Pre-primary has no subject teachers and no period timetable.</p>}
    </section>
  );
}

function Workload({ teachers, canMark, onOpen, onSubjects }: { teachers: AllocTeacherDto[]; canMark: boolean; onOpen: (staffId: string) => void; onSubjects: (staffId: string) => void }) {
  if (teachers.length === 0) {
    return (
      <Card>
        <EmptyState icon={Users} title="No teachers yet.">
          Add teaching staff in Staff, and mark the subjects each can teach.
        </EmptyState>
      </Card>
    );
  }
  return (
    <Card>
      {teachers.map((t) => (
        <div key={t.id} className={styles.loadRow}>
          <span className={styles.seatName}>
            <strong>{t.name}</strong>
            <span className={styles.small}>{t.designation}</span>
          </span>
          <span className={styles.seatTeacher}>
            <span>
              {t.load} of {t.limit} periods
            </span>
            <ProgressBar value={t.load} max={t.limit} label={`${t.name} periods`} tone={t.load >= t.limit ? 'success' : 'accent'} />
          </span>
          <span className={styles.small}>
            {t.divisions} {t.divisions === 1 ? 'division' : 'divisions'}
            {t.classTeacherOf.length > 0 ? ` · class teacher of ${t.classTeacherOf.join(', ')}` : ''}
            {t.subjectIds.length === 0 ? ' · no subjects marked' : ` · teaches ${t.subjectIds.length} ${t.subjectIds.length === 1 ? 'subject' : 'subjects'}`}
          </span>
          <span className={styles.seatActions}>
            <Button size="sm" variant="ghost" onClick={() => onOpen(t.id)} aria-label={`Classes of ${t.name}`}>
              Classes
            </Button>
            {canMark && (
              <Button size="sm" variant="ghost" onClick={() => onSubjects(t.id)} aria-label={`Subjects ${t.name} can teach`}>
                Subjects
              </Button>
            )}
          </span>
        </div>
      ))}
    </Card>
  );
}
