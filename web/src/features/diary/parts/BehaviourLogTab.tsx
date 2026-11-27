import { Download, Lock, SearchX, SmilePlus, ToggleLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { BehaviourDivisionRowDto, BehaviourLogDto, BehaviourMonthRowDto, BehaviourStudentRowDto } from '@/api/dto/diaryBehaviour';
import { useGetDiaryRulesQuery } from '@/api/endpoints/diary';
import { useExportBehaviourLogMutation, useGetBehaviourLogQuery } from '@/api/endpoints/diaryBehaviour';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, Select, useToast, type Column } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import diary from '../diary.module.css';
import styles from './behaviour.module.css';
import { DiaryTabStrip } from './DiaryTabStrip';
import notes from './note.module.css';
import { patchParams } from './noteHelpers';

/** A point with its sign as text: "+3", "-2", "0". */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : '0');

const PERIOD_WHOLE = '';
const termValue = (id: string) => `term:${id}`;
const monthValue = (m: string) => `month:${m}`;

/**
 * Flow 14b-III, screen B20: which children are praised and which have Behaviour notes, from the Sent notes of the year. Mounted by `DiaryOverviewPage`
 * (`?tab=behaviour`, with the tab strip) and by `BehaviourLogPage` (`/diary/behaviour`, `standalone`, for the class teacher who has no Diary overview).
 * The server decides who may open it, what the Download is and whether the log is switched on; the page only draws the answer.
 */
export function BehaviourLogTab({ standalone = false }: { standalone?: boolean }) {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Behaviour log');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const yearId = params.get('yearId') ?? '';
  const classId = params.get('classId') ?? '';
  const divisionId = params.get('divisionId') ?? '';
  const termId = params.get('termId') ?? '';
  const month = params.get('month') ?? '';
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportLog, { isLoading: exporting }] = useExportBehaviourLogMutation();
  const go = (patch: Record<string, string>) => setParams((p) => patchParams(p, patch), { replace: true });

  const args = {
    schoolId,
    ...(yearId ? { yearId } : {}),
    ...(classId ? { classId } : {}),
    ...(divisionId ? { divisionId } : {}),
    ...(termId ? { termId } : {}),
    ...(month ? { month } : {}),
  };
  const { data, isLoading, isFetching, error, refetch } = useGetBehaviourLogQuery(args);
  const rules = useGetDiaryRulesQuery({ schoolId });
  const filtered = classId !== '' || divisionId !== '' || termId !== '' || month !== '';
  const clear = () => go({ classId: '', divisionId: '', termId: '', month: '' });

  const download = async () => {
    try {
      const r = await exportLog(args).unwrap();
      downloadText(r.fileName, r.csv);
      toast('The behaviour log was downloaded.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const header = (
    <PageHeader
      title="Behaviour log"
      subtitle={data ? `${data.periodLabel}.${data.scopeLine ? ` ${data.scopeLine}.` : ''}` : 'Appreciation and Behaviour notes by child.'}
      actions={
        data?.can.export && (
          <Button iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void download()}>
            Download behaviour log
          </Button>
        )
      }
    />
  );
  const strip = !standalone && <DiaryTabStrip active="behaviour" />;

  if (!data && errorCode(error) === 'LOG_OFF') {
    return (
      <div className={notes.page}>
        {header}
        {strip}
        <EmptyState icon={ToggleLeft} title="The behaviour log is switched off.">
          <span className={notes.small}>The Principal can turn it on in the Diary rules.</span>
          {rules.data?.can.edit && (
            <ButtonLink to={`/schools/${schoolId}/diary/rules`} variant="secondary">
              Diary rules
            </ButtonLink>
          )}
        </EmptyState>
      </div>
    );
  }
  if (!data && isApiError(error) && (error.status === 403 || error.status === 404)) {
    return (
      <div className={notes.page}>
        {header}
        {strip}
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  const period = termId ? termValue(termId) : month ? monthValue(month) : PERIOD_WHOLE;
  const divisions = data ? data.divisions.filter((d) => !classId || d.classId === classId) : [];
  const empty = data !== undefined && data.tiles.appreciation === 0 && data.tiles.behaviour === 0;

  return (
    <div className={notes.page}>
      {header}
      {strip}
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <>
            <p className={notes.small}>{data.staffOnly}</p>
            {data.can.export ? (
              <p className={styles.exportLine}>The file has no note text.</p>
            ) : (
              <p className={notes.reasonLine}>{data.readOnlyReason ?? 'Only the Principal and the coordinators can download the log.'}</p>
            )}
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
            <Card padded={false}>
              <div className={notes.filterActions}>
                <Button className={notes.filterToggle} size="sm" variant="secondary" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
                  {filtersOpen ? 'Hide filters' : filtered ? 'Filters (on)' : 'Filters'}
                </Button>
              </div>
              <form className={cn(notes.filters, !filtersOpen && notes.filtersHidden)} role="search" aria-label="Filter the behaviour log" onSubmit={(e) => e.preventDefault()}>
                {data.years.length > 1 && (
                  <Select
                    label="Year"
                    value={data.yearId}
                    onChange={(e) => go({ yearId: data.years.find((y) => y.id === e.target.value)?.current ? '' : e.target.value, termId: '', month: '' })}
                    options={data.years.map((y) => ({ value: y.id, label: y.current ? `${y.name} (current)` : y.name }))}
                  />
                )}
                {data.classes.length > 1 && (
                  <Select
                    label="Class"
                    value={classId}
                    onChange={(e) => go({ classId: e.target.value, divisionId: '' })}
                    options={[{ value: '', label: 'All classes' }, ...data.classes.map((c) => ({ value: c.id, label: c.label }))]}
                  />
                )}
                {divisions.length > 1 && (
                  <Select
                    label="Division"
                    value={divisionId}
                    onChange={(e) => go({ divisionId: e.target.value })}
                    options={[{ value: '', label: 'All divisions' }, ...divisions.map((d) => ({ value: d.id, label: d.label }))]}
                  />
                )}
                <Select
                  label="Period"
                  value={period}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.startsWith('term:')) go({ termId: v.slice(5), month: '' });
                    else if (v.startsWith('month:')) go({ month: v.slice(6), termId: '' });
                    else go({ termId: '', month: '' });
                  }}
                  options={[
                    { value: PERIOD_WHOLE, label: `Whole year ${data.yearName}` },
                    ...data.terms.map((t) => ({ value: termValue(t.id), label: t.name })),
                    ...data.months.map((m) => ({ value: monthValue(m.value), label: m.label })),
                  ]}
                />
              </form>
              {filtered && (
                <div className={notes.filterActions}>
                  <Button size="sm" variant="secondary" onClick={clear}>
                    Clear filters
                  </Button>
                </div>
              )}
            </Card>

            <Tiles data={data} />

            <div className={cn(notes.stack, isFetching && notes.busy)} aria-busy={isFetching || undefined}>
              {empty ? (
                <Card padded={false}>
                  {filtered ? (
                    <EmptyState icon={SearchX} title="No notes match these filters.">
                      <Button variant="secondary" size="sm" onClick={clear}>
                        Clear filters
                      </Button>
                    </EmptyState>
                  ) : (
                    <EmptyState icon={SmilePlus} title="Nobody has Appreciation or Behaviour notes yet." />
                  )}
                </Card>
              ) : (
                <div className={styles.lists}>
                  <div className={styles.listsInner}>
                    <Card title="Most appreciated" padded={false} className={styles.listCard}>
                      <StudentList schoolId={schoolId} rows={data.mostAppreciated} caption="Most appreciated" empty="No Appreciation notes in this period." />
                    </Card>
                    <Card title="Behaviour concerns" padded={false} className={styles.listCard}>
                      <StudentList schoolId={schoolId} rows={data.concerns} caption="Behaviour concerns" empty="No Behaviour notes in this period." concerns />
                    </Card>
                  </div>
                </div>
              )}
              <Card title="By division" padded={false}>
                <DivisionList rows={data.byDivision} />
              </Card>
              <Card title="By month" padded={false}>
                <MonthList rows={data.byMonth} chosen={month} onChoose={(m) => go({ month: m, termId: '' })} />
              </Card>
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}

function Tiles({ data }: { data: BehaviourLogDto }) {
  const { tiles } = data;
  return (
    <ul className={`${diary.tiles} ${diary.tilesFour}`} aria-label="Totals for the period">
      <li className={diary.tile}>
        <span className={diary.tileLabel}>Appreciation notes</span>
        <span className={diary.tileValue}>{tiles.appreciation}</span>
      </li>
      <li className={diary.tile}>
        <span className={diary.tileLabel}>Behaviour notes</span>
        <span className={diary.tileValue}>{tiles.behaviour}</span>
      </li>
      <li className={diary.tile}>
        <span className={diary.tileLabel}>Points</span>
        <span className={diary.tileValue}>{signed(tiles.net)}</span>
        <span className={diary.small}>Appreciation minus Behaviour</span>
      </li>
      <li className={diary.tile}>
        <span className={diary.tileLabel}>Children</span>
        <span className={diary.tileValue}>{tiles.children}</span>
        <span className={diary.small}>{`${tiles.recognised} praised · ${tiles.concerns} with a concern`}</span>
      </li>
    </ul>
  );
}

/** One ranked list: a table from a wide container, a card each below it. A child opens the student's Notes tab. */
function StudentList({ schoolId, rows, caption, empty, concerns = false }: { schoolId: string; rows: BehaviourStudentRowDto[]; caption: string; empty: string; concerns?: boolean }) {
  const navigate = useNavigate();
  if (rows.length === 0) return <EmptyState icon={SmilePlus} title={empty} />;
  const student = (r: BehaviourStudentRowDto) => `/schools/${schoolId}/students/${r.studentId}?tab=notes`;
  const columns: Column<BehaviourStudentRowDto>[] = [
    { key: 'rank', header: '#', width: '8%', cell: (r) => <span className={styles.rank}>{rows.indexOf(r) + 1}</span> },
    {
      key: 'child',
      header: 'Child',
      cell: (r) => (
        <span className={diary.cell}>
          <Link className={diary.titleLink} to={student(r)} onClick={(e) => e.stopPropagation()}>
            {r.studentName}
          </Link>
          <span className={diary.small}>{r.divisionLabel}</span>
        </span>
      ),
    },
    { key: 'notes', header: concerns ? 'Behaviour notes' : 'Appreciation notes', align: 'right', cell: (r) => (concerns ? r.behaviour : r.appreciation) },
    { key: 'points', header: 'Points', align: 'right', cell: (r) => <span className={styles.points}>{signed(r.points)}</span> },
    ...(concerns ? [{ key: 'repeat', header: '', cell: (r: BehaviourStudentRowDto) => (r.repeated ? <Badge tone="warning">Repeated</Badge> : null) }] : []),
  ];
  return (
    <div className={diary.switcher}>
      <div className={diary.tableWide}>
        <DataTable caption={caption} columns={columns} rows={rows} rowKey={(r) => r.studentId} onRowClick={(r) => navigate(student(r))} />
      </div>
      <ul className={`${diary.cards} ${diary.cardsNarrow}`} aria-label={caption}>
        {rows.map((r, i) => (
          <li key={r.studentId} className={diary.card}>
            <div className={diary.cardHead}>
              <Link className={diary.titleLink} to={student(r)}>
                {`${i + 1}. ${r.studentName}`}
              </Link>
              <span className={diary.small}>{r.divisionLabel}</span>
            </div>
            <span className={styles.numbers}>
              <span>{concerns ? `${r.behaviour} Behaviour` : `${r.appreciation} Appreciation`}</span>
              <span className={styles.points}>{`${signed(r.points)} points`}</span>
              {concerns && r.repeated && <Badge tone="warning">Repeated</Badge>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DivisionList({ rows }: { rows: BehaviourDivisionRowDto[] }) {
  if (rows.length === 0) return <EmptyState icon={SearchX} title="No division has Appreciation or Behaviour notes in this period." />;
  const columns: Column<BehaviourDivisionRowDto>[] = [
    { key: 'division', header: 'Division', cell: (r) => r.label },
    { key: 'appreciation', header: 'Appreciation', align: 'right', cell: (r) => r.appreciation },
    { key: 'behaviour', header: 'Behaviour', align: 'right', cell: (r) => r.behaviour },
    { key: 'points', header: 'Points', align: 'right', cell: (r) => <span className={styles.points}>{signed(r.points)}</span> },
    { key: 'children', header: 'Children', align: 'right', cell: (r) => r.students },
  ];
  return (
    <div className={diary.switcher}>
      <div className={diary.tableWide}>
        <DataTable caption="By division" columns={columns} rows={rows} rowKey={(r) => r.divisionId} />
      </div>
      <ul className={`${diary.cards} ${diary.cardsNarrow}`} aria-label="By division">
        {rows.map((r) => (
          <li key={r.divisionId} className={diary.card}>
            <strong>{r.label}</strong>
            <span className={styles.numbers}>
              <span>{`${r.appreciation} Appreciation`}</span>
              <span>{`${r.behaviour} Behaviour`}</span>
              <span className={styles.points}>{`${signed(r.points)} points`}</span>
              <span>{`${r.students} ${r.students === 1 ? 'child' : 'children'}`}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MonthList({ rows, chosen, onChoose }: { rows: BehaviourMonthRowDto[]; chosen: string; onChoose: (month: string) => void }) {
  if (rows.length === 0) return <EmptyState icon={SearchX} title="No month has Appreciation or Behaviour notes yet." />;
  const columns: Column<BehaviourMonthRowDto>[] = [
    {
      key: 'month',
      header: 'Month',
      cell: (r) => (
        <button type="button" className={styles.monthButton} aria-pressed={chosen === r.month} aria-label={`Show ${r.label}`} onClick={() => onChoose(r.month)}>
          {r.label}
        </button>
      ),
    },
    { key: 'appreciation', header: 'Appreciation', align: 'right', cell: (r) => r.appreciation },
    { key: 'behaviour', header: 'Behaviour', align: 'right', cell: (r) => r.behaviour },
    { key: 'points', header: 'Points', align: 'right', cell: (r) => <span className={styles.points}>{signed(r.points)}</span> },
  ];
  return (
    <div className={diary.switcher}>
      <div className={diary.tableWide}>
        <DataTable caption="By month" columns={columns} rows={rows} rowKey={(r) => r.month} />
      </div>
      <ul className={`${diary.cards} ${diary.cardsNarrow}`} aria-label="By month">
        {rows.map((r) => (
          <li key={r.month} className={diary.card}>
            <button type="button" className={styles.monthButton} aria-pressed={chosen === r.month} aria-label={`Show ${r.label}`} onClick={() => onChoose(r.month)}>
              {r.label}
            </button>
            <span className={styles.numbers}>
              <span>{`${r.appreciation} Appreciation`}</span>
              <span>{`${r.behaviour} Behaviour`}</span>
              <span className={styles.points}>{`${signed(r.points)} points`}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
