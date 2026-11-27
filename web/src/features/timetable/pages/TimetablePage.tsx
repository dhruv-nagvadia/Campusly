import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import type { TimetableListDto, TimetableRowDto, TimetableStatus } from '@/api/dto/timetable';
import { useGetRoomWeekQuery, useGetTeacherWeekQuery, useGetTimetablesQuery } from '@/api/endpoints/timetable';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, ButtonLink, Card, EmptyState, PageHeader, Select, Tabs } from '@/components/ui';
import { YearBadge } from '@/features/academic/parts/YearBadge';
import { YearPicker } from '@/features/academic/parts/YearPicker';
import { useYearChoice } from '@/features/academic/useYearChoice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { formatDate } from '@/lib/format';
import { STATUS_LABEL, STATUS_TONE } from '../status';
import { RulesPanel } from '../parts/RulesPanel';
import { WeekGrid } from '../parts/WeekGrid';
import styles from '../timetable.module.css';

/** Flow 7, screens 11 to 17: The timetables of a school's year: by class, by teacher, by room, and the rules. */
export function TimetablePage() {
  const { schoolId, isTrust } = useSchoolArea();
  const choice = useYearChoice(schoolId);
  const yearId = choice.year?.id ?? '';
  const query = useGetTimetablesQuery({ schoolId, yearId }, { skip: !yearId });
  const [tab, setTab] = useState('class');
  useDocumentTitle('Timetable');
  const name = query.data?.schoolName ?? '';

  return (
    <div className={styles.page}>
      <PageHeader
        title="Timetable"
        subtitle={
          <span className={styles.inline}>
            {name}
            {choice.year && <YearBadge status={choice.year.status} reopened={choice.year.reopened} />}
          </span>
        }
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: name || 'School', to: `/schools/${schoolId}` }, { label: 'Timetable' }] : undefined}
      />
      <QueryState loading={choice.isLoading || (!!yearId && query.isLoading)} error={choice.error ?? query.error} retry={() => void (choice.refetch(), query.refetch())} lines={8}>
        {!yearId ? (
          <Card>
            <EmptyState icon={CalendarDays} title="Add an academic year first." actions={<ButtonLink to={`/schools/${schoolId}/years`}>Academic years</ButtonLink>}>
              A timetable belongs to the classes of a year.
            </EmptyState>
          </Card>
        ) : (
          query.data && (
            <>
              <Tabs
                label="Timetable"
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'class', label: 'By class' },
                  { id: 'teacher', label: 'By teacher' },
                  { id: 'room', label: 'By room' },
                  { id: 'rules', label: 'Rules' },
                ]}
              />
              {tab === 'class' && <Classes data={query.data} schoolId={schoolId} />}
              {tab === 'teacher' && <TeacherView data={query.data} schoolId={schoolId} />}
              {tab === 'room' && <RoomView data={query.data} schoolId={schoolId} />}
              {tab === 'rules' && <RulesPanel schoolId={schoolId} />}
            </>
          )
        )}
      </QueryState>
    </div>
  );
}

function Classes({ data, schoolId }: { data: TimetableListDto; schoolId: string }) {
  const classKeys = [...new Set(data.rows.map((r) => r.classKey))];
  const [classKey, setClassKey] = useState('all');
  const rows = data.rows.filter((r) => classKey === 'all' || r.classKey === classKey);
  const counts = (s: TimetableStatus) => data.rows.filter((r) => !r.pre && r.status === s).length;

  if (data.rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={CalendarDays} title={`${data.year.name} has no classes yet.`} actions={<ButtonLink to={`/schools/${schoolId}/classes`}>Classes and divisions</ButtonLink>}>
          Add classes and divisions, give them teachers, then build their timetables.
        </EmptyState>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <div className={styles.summary}>
          {(['published', 'changes', 'draft', 'empty', 'locked'] as const).map((s) => (
            <div key={s} className={styles.stat}>
              <span className={styles.statNumber}>{counts(s)}</span>
              <span className={styles.small}>{STATUS_LABEL[s]}</span>
            </div>
          ))}
        </div>
      </Card>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      <div className={styles.toolbar}>
        <Select
          className={styles.toolbarField}
          label="Class"
          value={classKey}
          onChange={(e) => setClassKey(e.target.value)}
          options={[{ value: 'all', label: 'All classes' }, ...classKeys.map((k) => ({ value: k, label: data.rows.find((r) => r.classKey === k)?.className ?? k }))]}
        />
        <YearPicker schoolId={schoolId} className={styles.toolbarField} />
      </div>
      <Card padded={false}>
        <div role="list">
          {rows.map((r) => (
            <ClassRow key={r.divisionId} row={r} schoolId={schoolId} />
          ))}
        </div>
      </Card>
    </>
  );
}

function ClassRow({ row, schoolId }: { row: TimetableRowDto; schoolId: string }) {
  return (
    <div role="listitem" className={styles.loadRow}>
      <span className={styles.seatName}>
        <strong>{row.label}</strong>
        {row.stream && <span className={styles.small}>{row.stream}</span>}
      </span>
      <span className={styles.statusRow}>
        {!row.pre && <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>}
        {row.version && <span className={styles.small}>Version {row.version}</span>}
      </span>
      <span className={styles.seatTeacher}>
        {row.pre ? (
          <span className={styles.small}>No period timetable</span>
        ) : (
          <>
            <span>
              {row.placed} of {row.required} periods placed
            </span>
            {row.status === 'locked' && row.lockReason && <span className={styles.small}>{row.lockReason}</span>}
            {row.status !== 'locked' && row.effectiveFrom && <span className={styles.small}>From {formatDate(row.effectiveFrom)}</span>}
          </>
        )}
      </span>
      <span className={styles.seatActions}>
        {!row.pre && (
          <ButtonLink size="sm" variant={row.editable && row.status !== 'published' ? 'primary' : 'secondary'} to={`/schools/${schoolId}/timetable/divisions/${row.divisionId}`} aria-label={`${row.editable ? 'Open' : 'View'} timetable of ${row.label}`}>
            {row.editable ? 'Open' : 'View'}
          </ButtonLink>
        )}
      </span>
    </div>
  );
}

function TeacherView({ data, schoolId }: { data: TimetableListDto; schoolId: string }) {
  const [staffId, setStaffId] = useState(data.teachers[0]?.id ?? '');
  const query = useGetTeacherWeekQuery({ schoolId, yearId: data.year.id, staffId }, { skip: !staffId });
  if (data.teachers.length === 0) {
    return (
      <Card>
        <EmptyState title="No teachers yet.">Add teaching staff in Staff first.</EmptyState>
      </Card>
    );
  }
  return (
    <div className={styles.stack}>
      <Select className={styles.toolbarField} label="Teacher" value={staffId} onChange={(e) => setStaffId(e.target.value)} options={data.teachers.map((t) => ({ value: t.id, label: t.name }))} />
      <QueryState loading={query.isLoading} error={query.error} retry={() => void query.refetch()} lines={6}>
        {query.data && <WeekGrid view={query.data} empty="This teacher has no period in any published or draft timetable yet." />}
      </QueryState>
    </div>
  );
}

function RoomView({ data, schoolId }: { data: TimetableListDto; schoolId: string }) {
  const [roomId, setRoomId] = useState(data.rooms[0]?.id ?? '');
  const query = useGetRoomWeekQuery({ schoolId, yearId: data.year.id, roomId }, { skip: !roomId });
  if (data.rooms.length === 0) {
    return (
      <Card>
        <EmptyState title="No rooms yet." actions={<ButtonLink to={`/schools/${schoolId}/rooms`}>Rooms</ButtonLink>}>
          Add the rooms first. Labs, the computer lab and the ground are booked by the timetable.
        </EmptyState>
      </Card>
    );
  }
  return (
    <div className={styles.stack}>
      <Select className={styles.toolbarField} label="Room" value={roomId} onChange={(e) => setRoomId(e.target.value)} options={data.rooms.map((r) => ({ value: r.id, label: r.name }))} />
      <QueryState loading={query.isLoading} error={query.error} retry={() => void query.refetch()} lines={6}>
        {query.data && <WeekGrid view={query.data} empty="Nothing is booked in this room. Only a lab, the computer lab or the ground is booked by a subject." />}
      </QueryState>
    </div>
  );
}
