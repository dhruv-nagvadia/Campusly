import { ChevronLeft, ChevronRight, FileSpreadsheet, FileWarning, GraduationCap, History, IdCard, Network, Search, SlidersHorizontal, UserPlus, Users, UsersRound, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { StudentListItemDto, StudentListQuery } from '@/api/dto/students';
import { useGetStudentsQuery } from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Avatar, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, Select, StatCard, TextField, type Column } from '@/components/ui';
import { CATEGORIES, SEARCH_MIN, STUDENT_GENDER_LABELS, STUDENT_GENDERS, STUDENT_STATUS_LABELS, STUDENTS_PAGE_SIZE } from '@/domain/students';
import { cn } from '@/lib/cn';
import { formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { DocsBadge, StudentStatusBadge } from '../parts/StudentBadges';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../students.module.css';

type Focus = NonNullable<StudentListQuery['focus']>;

const STATUS_FILTERS = ['active', 'detained', 'left', 'tc_issued', 'alumni', 'all'] as const;
const STATUS_FILTER_LABELS: Record<(typeof STATUS_FILTERS)[number], string> = { ...STUDENT_STATUS_LABELS, all: 'All statuses' };
const YES_NO = [
  { value: '', label: 'Any' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

/** Flow 9, screen 1: the students of one school. Search, filters, counters and the way in to add or import. */
export function StudentsListPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Students');
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [classId, setClassId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [status, setStatus] = useState<string>('active');
  const [category, setCategory] = useState('');
  const [gender, setGender] = useState('');
  const [rte, setRte] = useState('');
  const [cwsn, setCwsn] = useState('');
  const [focus, setFocus] = useState<Focus | ''>('');
  const [yearId, setYearId] = useState('');
  const [page, setPage] = useState(1);
  const [moreOpen, setMoreOpen] = useState(false);

  // Search waits for a short pause in typing and starts again from page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [typed]);

  const searching = search.length >= SEARCH_MIN;
  const query: StudentListQuery = {
    schoolId,
    q: searching ? search : '',
    classId,
    divisionId,
    status,
    category,
    gender,
    rte: rte === 'yes' || rte === 'no' ? rte : undefined,
    cwsn: cwsn === 'yes' || cwsn === 'no' ? cwsn : undefined,
    focus: focus || undefined,
    yearId: yearId || undefined,
    page,
    pageSize: STUDENTS_PAGE_SIZE,
  };
  const { data, isLoading, isFetching, error, refetch } = useGetStudentsQuery(query);
  const filtered = !!(searching || classId || divisionId || category || gender || rte || cwsn || focus || status !== 'active');

  const divisionOptions = useMemo(() => data?.classes.find((c) => c.id === classId)?.divisions ?? [], [data, classId]);

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const reset = () => {
    setTyped('');
    setSearch('');
    setClassId('');
    setDivisionId('');
    setStatus('active');
    setCategory('');
    setGender('');
    setRte('');
    setCwsn('');
    setFocus('');
    setYearId('');
    setPage(1);
  };
  const toggleFocus = (next: Focus | '') => {
    setFocus(focus === next ? '' : next);
    setPage(1);
  };

  const open = (s: StudentListItemDto) => navigate(`/schools/${schoolId}/students/${s.id}`);
  const total = data?.total ?? 0;
  const from = total === 0 ? 0 : (page - 1) * STUDENTS_PAGE_SIZE + 1;
  const to = Math.min(page * STUDENTS_PAGE_SIZE, total);
  const reason = data?.readOnlyReason ?? undefined;

  const alerts = (s: StudentListItemDto) => (
    <span className={styles.inline}>
      {s.medicalAlert && <Badge tone="danger">Medical alert</Badge>}
      {s.rte && <Badge tone="info">RTE</Badge>}
      {s.cwsn && <Badge tone="info">CWSN</Badge>}
      {s.joinsYear && <Badge tone="warning">Joins {s.joinsYear}</Badge>}
    </span>
  );

  const extraFilters = [gender, category, rte, cwsn, yearId].filter(Boolean).length;
  const classLabel = data?.classes.find((c) => c.id === classId)?.label;
  const divisionLabel = divisionOptions.find((d) => d.id === divisionId)?.label;
  const applied: Chip[] = [
    searching ? { key: 'q', label: `Search: ${search}`, clear: () => setTyped('') } : null,
    classId ? { key: 'class', label: `Class: ${classLabel ?? ''}`, clear: () => { change(setClassId)(''); setDivisionId(''); } } : null,
    divisionId ? { key: 'division', label: `Division: ${divisionLabel ?? ''}`, clear: () => change(setDivisionId)('') } : null,
    status !== 'active' ? { key: 'status', label: `Status: ${STATUS_FILTER_LABELS[status as (typeof STATUS_FILTERS)[number]] ?? status}`, clear: () => change(setStatus)('active') } : null,
    gender ? { key: 'gender', label: `Gender: ${STUDENT_GENDER_LABELS[gender as (typeof STUDENT_GENDERS)[number]] ?? gender}`, clear: () => change(setGender)('') } : null,
    category ? { key: 'category', label: `Category: ${category}`, clear: () => change(setCategory)('') } : null,
    rte ? { key: 'rte', label: `RTE: ${rte === 'yes' ? 'Yes' : 'No'}`, clear: () => change(setRte)('') } : null,
    cwsn ? { key: 'cwsn', label: `Special needs: ${cwsn === 'yes' ? 'Yes' : 'No'}`, clear: () => change(setCwsn)('') } : null,
  ].filter((c): c is Chip => c !== null);

  const pager = (
    <div className={styles.pager}>
      <span className={cn(styles.muted, 'tabular')}>
        Showing {from}–{to} of {total.toLocaleString('en-IN')} {total === 1 ? 'student' : 'students'}
      </span>
      <span className={styles.pagerButtons}>
        <Button variant="secondary" size="sm" iconLeft={<ChevronLeft size={16} aria-hidden="true" />} onClick={() => setPage(page - 1)} disabled={page <= 1}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" iconRight={<ChevronRight size={16} aria-hidden="true" />} onClick={() => setPage(page + 1)} disabled={to >= total}>
          Next
        </Button>
      </span>
    </div>
  );

  const columns: Column<StudentListItemDto>[] = [
    {
      key: 'name',
      header: 'Student',
      cell: (s) => (
        <span className={styles.inline}>
          <Avatar name={s.name} size="sm" />
          <span className={cn(styles.docName, s.status !== 'active' && styles.mutedRow)}>
            <Link to={`/schools/${schoolId}/students/${s.id}`} onClick={(e) => e.stopPropagation()} className={styles.nameLink}>
              {s.name}
            </Link>
            <span className={styles.docMeta}>{`Adm. No. ${s.admissionNo}`}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'class',
      header: 'Class',
      cell: (s) => (
        <span className={styles.docName}>
          <span>{s.divisionLabel ?? s.classLabel}</span>
          {!s.divisionLabel && <span className={styles.docMeta}>No division yet</span>}
        </span>
      ),
    },
    { key: 'roll', header: 'Roll no.', cell: (s) => s.roll ?? '-' },
    {
      key: 'guardian',
      header: 'Guardian & mobile',
      cell: (s) => (
        <span className={styles.docName}>
          <span className={styles.strong}>{s.guardianName}</span>
          <span className={cn(styles.docMeta, 'tabular')}>{s.guardianMobile.length === 10 ? formatMobile(s.guardianMobile) : s.guardianMobile}</span>
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (s) => <StudentStatusBadge status={s.status} /> },
    { key: 'docs', header: 'Papers', cell: (s) => <DocsBadge present={s.docsPresent} total={s.docsTotal} /> },
    { key: 'alerts', header: 'Alerts', cell: (s) => (s.medicalAlert || s.rte || s.cwsn || s.joinsYear ? alerts(s) : <span className={styles.muted} aria-label="None">—</span>) },
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Students"
        subtitle={data ? `${data.schoolName}${data.year ? ` · ${data.year.name}` : ''}` : undefined}
        breadcrumb={isTrust && data ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Students' }] : undefined}
        actions={
          data && (
            <div className={styles.pageActions}>
              {data.can.import ? (
                <ButtonLink to={`/schools/${schoolId}/students/import`} variant="secondary" iconLeft={<FileSpreadsheet size={16} aria-hidden="true" />}>
                  Import from Excel
                </ButtonLink>
              ) : (
                <Button variant="secondary" iconLeft={<FileSpreadsheet size={16} aria-hidden="true" />} disabled title={reason}>
                  Import from Excel
                </Button>
              )}
              {data.can.add ? (
                <ButtonLink to={`/schools/${schoolId}/students/new`} iconLeft={<UserPlus size={16} aria-hidden="true" />}>
                  Add student
                </ButtonLink>
              ) : (
                <Button iconLeft={<UserPlus size={16} aria-hidden="true" />} disabled title={reason}>
                  Add student
                </Button>
              )}
            </div>
          )
        }
      />
      {data?.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            <div className={styles.statGrid}>
              <StatCard icon={Users} label="Active students" value={data.counts.active.toLocaleString('en-IN')} context={`${data.counts.girls} girls, ${data.counts.boys} boys`} onClick={() => toggleFocus('')} selected={focus === ''} />
              <StatCard icon={FileWarning} tone="warning" label="Missing documents" value={data.counts.missingDocs.toLocaleString('en-IN')} context="Need to be collected" onClick={() => toggleFocus('missing_docs')} selected={focus === 'missing_docs'} />
              <StatCard icon={IdCard} tone="info" label="APAAR ID not generated" value={data.counts.apaarPending.toLocaleString('en-IN')} context="Generate and update" onClick={() => toggleFocus('apaar')} selected={focus === 'apaar'} />
              <StatCard icon={Network} label="Without a division" value={data.counts.withoutDivision.toLocaleString('en-IN')} context="Assign a division" onClick={() => toggleFocus('no_division')} selected={focus === 'no_division'} />
            </div>

            <div className={styles.toolbar}>
              <div className={styles.filterBar}>
                <div className={styles.searchCell}>
                <TextField
                  label="Search students"
                  hideLabel
                  type="search"
                  placeholder="Name, admission no. or parent mobile"
                  helper={typed.trim().length > 0 && typed.trim().length < SEARCH_MIN ? `Type at least ${SEARCH_MIN} letters to search.` : undefined}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  prefixNode={<Search size={16} aria-hidden="true" />}
                />
                </div>
                <div className={styles.mainFilters} data-open={moreOpen}>
                  <Select
                    label="Class"
                    value={classId}
                    onChange={(e) => {
                      change(setClassId)(e.target.value);
                      setDivisionId('');
                    }}
                    options={[{ value: '', label: 'All classes' }, ...data.classes.map((c) => ({ value: c.id, label: c.label }))]}
                  />
                  <Select
                    label="Division"
                    value={divisionId}
                    disabled={!classId}
                    onChange={(e) => change(setDivisionId)(e.target.value)}
                    options={[{ value: '', label: classId ? 'All divisions' : 'Choose a class first' }, ...divisionOptions.map((d) => ({ value: d.id, label: d.label }))]}
                  />
                  <Select label="Status" value={status} onChange={(e) => change(setStatus)(e.target.value)} options={STATUS_FILTERS.map((s) => ({ value: s, label: STATUS_FILTER_LABELS[s] }))} />
                </div>
                <div className={styles.filterButtons}>
                  <Button
                    variant="secondary"
                    iconLeft={<SlidersHorizontal size={16} aria-hidden="true" />}
                    onClick={() => setMoreOpen(!moreOpen)}
                    aria-expanded={moreOpen}
                    aria-controls="more-filters"
                  >
                    <span className={styles.phoneOnly}>Filters</span>
                    <span className={styles.wideOnly}>More filters</span>
                    {extraFilters > 0 && ` (${extraFilters})`}
                  </Button>
                  <Button variant="ghost" onClick={reset} disabled={!filtered && typed === ''}>
                    Clear filters
                  </Button>
                </div>
              </div>
              <div id="more-filters" className={styles.moreFilters} hidden={!moreOpen}>
                {data.years.length > 1 && (
                  <Select
                    label="Year"
                    value={data.year?.id ?? ''}
                    onChange={(e) => {
                      change(setYearId)(e.target.value);
                      setClassId('');
                      setDivisionId('');
                    }}
                    options={data.years.map((y) => ({ value: y.id, label: y.status === 'upcoming' ? `${y.name} (joining)` : y.name }))}
                  />
                )}
                <Select label="Gender" value={gender} onChange={(e) => change(setGender)(e.target.value)} options={[{ value: '', label: 'Any gender' }, ...STUDENT_GENDERS.map((g) => ({ value: g, label: STUDENT_GENDER_LABELS[g] }))]} />
                <Select
                  label="Category"
                  value={category}
                  disabled={!data.identifiers}
                  helper={data.identifiers ? undefined : 'Not shown to your role'}
                  onChange={(e) => change(setCategory)(e.target.value)}
                  options={[{ value: '', label: 'Any category' }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
                />
                <Select label="RTE" value={rte} onChange={(e) => change(setRte)(e.target.value)} options={YES_NO} />
                <Select label="Child with special needs" value={cwsn} onChange={(e) => change(setCwsn)(e.target.value)} options={YES_NO} />
              </div>
              <AppliedFilters chips={applied} />
              <nav className={styles.quickLinks} aria-label="Related pages">
                <Link to={`/schools/${schoolId}/divisions`}>
                  <Network size={16} aria-hidden="true" />
                  Divisions and roll numbers
                </Link>
                {data.can.viewFamilies && (
                  <Link to={`/schools/${schoolId}/families`}>
                    <UsersRound size={16} aria-hidden="true" />
                    Families
                  </Link>
                )}
                {data.can.import && (
                  <Link to={`/schools/${schoolId}/students/imports`}>
                    <History size={16} aria-hidden="true" />
                    Import history
                  </Link>
                )}
              </nav>
            </div>

            <div role="region" aria-label="Student list" className={styles.stack} aria-busy={isFetching}>
              {total === 0 ? (
                <Card>
                  {filtered || typed !== '' ? (
                    <EmptyState
                      icon={Search}
                      title="No students match."
                      actions={
                        <Button variant="secondary" onClick={reset}>
                          Clear filters
                        </Button>
                      }
                    >
                      Change the filters, add a student or import a file.
                    </EmptyState>
                  ) : (
                    <EmptyState
                      icon={GraduationCap}
                      title="No students yet."
                      actions={
                        data.can.add ? (
                          <div className={styles.pageActions}>
                            {data.can.import && (
                              <ButtonLink to={`/schools/${schoolId}/students/import`} variant="secondary">
                                Import from Excel
                              </ButtonLink>
                            )}
                            <ButtonLink to={`/schools/${schoolId}/students/new`}>Add student</ButtonLink>
                          </div>
                        ) : undefined
                      }
                    >
                      {data.can.add ? 'Add students one by one, or import a file.' : 'No student has been added to this school yet.'}
                    </EmptyState>
                  )}
                </Card>
              ) : (
                <>
                  <div className={styles.wideTableOnly}>
                    <DataTable caption="Students" columns={columns} rows={data.items} rowKey={(s) => s.id} onRowClick={open} footer={pager} />
                  </div>
                  <div className={styles.wideCardsOnly}>
                    {data.items.map((s) => (
                      <Link key={s.id} to={`/schools/${schoolId}/students/${s.id}`} className={cn(styles.itemCard, styles.itemCardLink, s.status !== 'active' && styles.itemCardMuted)}>
                        <span className={styles.itemHead}>
                          <span className={styles.inline}>
                            <Avatar name={s.name} size="sm" />
                            <span className={styles.docName}>
                              <strong>{s.name}</strong>
                              <span className={styles.docMeta}>{s.admissionNo}</span>
                            </span>
                          </span>
                          <StudentStatusBadge status={s.status} />
                        </span>
                        <span className={styles.docMeta}>
                          {s.divisionLabel ? `${s.divisionLabel}${s.roll ? ` · Roll ${s.roll}` : ''}` : `${s.classLabel} · No division yet`}
                        </span>
                        <span className={styles.docMeta}>
                          {s.guardianName} · {s.guardianMobile.length === 10 ? formatMobile(s.guardianMobile) : s.guardianMobile}
                        </span>
                        <span className={styles.inline}>
                          <DocsBadge present={s.docsPresent} total={s.docsTotal} />
                          {alerts(s)}
                        </span>
                      </Link>
                    ))}
                  </div>
                  <div className={styles.wideCardsOnly}>{pager}</div>
                </>
              )}
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}

type Chip = { key: string; label: string; clear: () => void };

/** Applied filters as removable chips, so the person always sees why the list is shorter. */
function AppliedFilters({ chips }: { chips: Chip[] }) {
  if (chips.length === 0) return null;
  return (
    <ul className={styles.chips} aria-label="Applied filters">
      {chips.map((c) => (
        <li key={c.key} className={styles.chip}>
          <span>{c.label}</span>
          <button type="button" className={styles.chipX} onClick={c.clear} aria-label={`Remove ${c.label}`}>
            <X size={14} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
