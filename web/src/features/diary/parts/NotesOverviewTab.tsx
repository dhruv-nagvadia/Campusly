import { Download, Lock, NotebookPen, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { NoteRowDto, NoteStatus, NotesOverviewDto } from '@/api/dto/diaryNotes';
import { useGetDiaryRulesQuery } from '@/api/endpoints/diary';
import {
  useExportNotesRegisterMutation,
  useGetNotesOverviewQuery,
} from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  Select,
  Skeleton,
  TextField,
  useToast,
  type Column,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import diary from '../diary.module.css';
import { DiaryTabStrip } from './DiaryTabStrip';
import { HomeworkPager, istToday, pageCount } from './HomeworkUi';
import { NoteStatusChips } from './NoteCards';
import { CATEGORY_LABEL, isCategory, LANG_ATTR, NOTE_CATEGORIES, patchParams } from './noteHelpers';
import notes from './note.module.css';
import styles from './noteLeaders.module.css';

const STATUSES: NoteStatus[] = ['sent', 'awaiting', 'returned', 'withdrawn'];
const STATUS_OPTION: Record<NoteStatus, string> = {
  sent: 'Sent',
  awaiting: 'Waiting for check',
  returned: 'Returned',
  withdrawn: 'Withdrawn',
};
const isStatus = (v: string | null): v is NoteStatus => STATUSES.some((s) => s === v);

/** Flow 14b-II, screen B13: how notes to parents are going this month, with the latest notes. Mounted by DiaryOverviewPage (`?tab=notes`). */
export function NotesOverviewTab() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Diary');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const thisMonth = istToday().slice(0, 7);
  const monthParam = params.get('month') ?? '';
  const classId = params.get('classId') ?? '';
  const categoryParam = params.get('category');
  const statusParam = params.get('status');
  const category = isCategory(categoryParam) ? categoryParam : undefined;
  const status = isStatus(statusParam) ? statusParam : undefined;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportRegister, { isLoading: exporting }] = useExportNotesRegisterMutation();
  const go = (patch: Record<string, string>) =>
    setParams((p) => patchParams(p, patch), { replace: true });

  const { data, isLoading, isFetching, error, refetch } = useGetNotesOverviewQuery({
    schoolId,
    ...(monthParam ? { month: monthParam } : {}),
    ...(classId ? { classId } : {}),
    ...(category ? { category } : {}),
    ...(status ? { status } : {}),
    ...(page > 1 ? { page } : {}),
  });
  const rules = useGetDiaryRulesQuery({ schoolId });
  const notSeenDays = rules.data?.rules.notSeenDays ?? 2;
  const filtered =
    monthParam !== '' || classId !== '' || category !== undefined || status !== undefined;
  const clear = () => go({ month: '', classId: '', category: '', status: '', page: '' });

  const download = async () => {
    try {
      const r = await exportRegister({
        schoolId,
        ...(monthParam ? { month: monthParam } : {}),
        ...(classId ? { classId } : {}),
        ...(category ? { category } : {}),
        ...(status ? { status } : {}),
      }).unwrap();
      downloadText(r.fileName, r.csv);
      toast('The register was downloaded.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const header = (
    <PageHeader
      title="Diary"
      subtitle={
        data
          ? `Notes to parents, ${data.monthLabel}.${data.scopeLine ? ` ${data.scopeLine}` : ''}`
          : 'Notes to parents.'
      }
      actions={
        data && (
          <>
            {data.can.openRules && (
              <ButtonLink to={`/schools/${schoolId}/diary/rules`} variant="secondary">
                Diary rules
              </ButtonLink>
            )}
            {data.can.export && (
              <Button
                iconLeft={<Download size={16} aria-hidden="true" />}
                loading={exporting}
                onClick={() => void download()}
              >
                Download notes register
              </Button>
            )}
          </>
        )
      }
    />
  );

  if (isApiError(error) && (error.status === 403 || error.status === 404) && !data) {
    return (
      <div className={notes.page}>
        {header}
        <DiaryTabStrip active="notes" />
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={notes.page}>
      {header}
      <DiaryTabStrip active="notes" />
      {data && !data.can.export && (
        <p className={notes.reasonLine}>
          {data.readOnlyReason ??
            'Only the Principal or the Coordinator can download the register.'}
        </p>
      )}
      {data?.can.export && <p className={notes.small}>The register file has no note text.</p>}
      <QueryState
        loading={isLoading}
        error={data ? undefined : error}
        retry={() => void refetch()}
        lines={10}
      >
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
            <Card padded={false}>
              <div className={notes.filterActions}>
                <Button
                  className={notes.filterToggle}
                  size="sm"
                  variant="secondary"
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen((o) => !o)}
                >
                  {filtersOpen ? 'Hide filters' : filtered ? 'Filters (on)' : 'Filters'}
                </Button>
              </div>
              <form
                className={cn(notes.filters, !filtersOpen && notes.filtersHidden)}
                role="search"
                aria-label="Filter the overview"
                onSubmit={(e) => e.preventDefault()}
              >
                <TextField
                  label="Month"
                  type="month"
                  value={monthParam || data.month}
                  max={thisMonth}
                  onChange={(e) => go({ month: e.target.value, page: '' })}
                  helper="Notes sent in this month."
                />
                {data.classes.length > 0 && (
                  <Select
                    label="Class"
                    value={classId}
                    onChange={(e) => go({ classId: e.target.value, page: '' })}
                    options={[
                      { value: '', label: 'All classes' },
                      ...data.classes.map((c) => ({ value: c.id, label: c.label })),
                    ]}
                  />
                )}
                <Select
                  label="Status"
                  value={status ?? ''}
                  onChange={(e) => go({ status: e.target.value, page: '' })}
                  options={[
                    { value: '', label: 'All' },
                    ...STATUSES.map((s) => ({ value: s, label: STATUS_OPTION[s] })),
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

            <Tiles data={data} schoolId={schoolId} notSeenDays={notSeenDays} />

            <div className={notes.stack}>
              <h2 className={notes.sectionTitle}>Category</h2>
              <div className={styles.catButtons} role="group" aria-label="Show one category">
                <Button
                  size="sm"
                  variant={category ? 'secondary' : 'primary'}
                  aria-pressed={!category}
                  onClick={() => go({ category: '', page: '' })}
                >
                  {`All (${data.categories.reduce((n, c) => n + c.count, 0)})`}
                </Button>
                {NOTE_CATEGORIES.map((c) => (
                  <Button
                    key={c}
                    size="sm"
                    variant={category === c ? 'primary' : 'secondary'}
                    aria-pressed={category === c}
                    onClick={() => go({ category: category === c ? '' : c, page: '' })}
                  >
                    {`${CATEGORY_LABEL[c]} (${data.categories.find((x) => x.category === c)?.count ?? 0})`}
                  </Button>
                ))}
              </div>
            </div>

            <div
              className={cn(notes.stack, isFetching && notes.busy)}
              aria-busy={isFetching || undefined}
            >
              <Card title="Latest notes" padded={false}>
                {data.items.length === 0 ? (
                  isFetching ? (
                    <div className={diary.cardList}>
                      <Skeleton lines={5} />
                    </div>
                  ) : filtered ? (
                    <EmptyState icon={SearchX} title="No notes match these filters.">
                      <Button variant="secondary" size="sm" onClick={clear}>
                        Clear filters
                      </Button>
                    </EmptyState>
                  ) : (
                    <EmptyState icon={NotebookPen} title="No notes were written this month." />
                  )
                ) : (
                  <>
                    <NotesTable schoolId={schoolId} rows={data.items} />
                    <HomeworkPager
                      page={data.page}
                      pages={pageCount(data.total, data.pageSize)}
                      total={data.total}
                      noun={data.total === 1 ? 'note' : 'notes'}
                      previous="Newer"
                      next="Older"
                      onPage={(n) => go({ page: n > 1 ? String(n) : '' })}
                    />
                  </>
                )}
              </Card>
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}

function Tiles({
  data,
  schoolId,
  notSeenDays,
}: {
  data: NotesOverviewDto;
  schoolId: string;
  notSeenDays: number;
}) {
  const { tiles } = data;
  return (
    <ul className={`${diary.tiles} ${diary.tilesFour}`} aria-label="This month">
      <li className={diary.tile}>
        <span className={diary.tileLabel}>Notes this month</span>
        <span className={diary.tileValue}>{tiles.notesThisMonth}</span>
        <span
          className={diary.small}
        >{`${tiles.appreciation} appreciation · ${tiles.behaviour} behaviour`}</span>
      </li>
      <li className={diary.tile}>
        <span className={diary.tileLabel}>Acknowledged</span>
        <span className={diary.tileValue}>
          {tiles.acknowledgedPercent === null ? '-' : `${tiles.acknowledgedPercent}%`}
        </span>
        <span className={diary.small}>
          {tiles.acknowledgedPercent === null
            ? 'Nothing to measure yet'
            : 'Phone calls are not counted.'}
        </span>
      </li>
      <li className={diary.tile}>
        <span
          className={diary.tileLabel}
        >{`Not seen in ${notSeenDays} ${notSeenDays === 1 ? 'day' : 'days'}`}</span>
        <span className={diary.tileValue}>{tiles.notSeen}</span>
        <span className={diary.small}>Sent notes with no reply or tap and no phone call.</span>
      </li>
      <li className={diary.tile}>
        <span className={diary.tileLabel}>Waiting for approval</span>
        <span className={diary.tileValue}>{tiles.waitingForApproval}</span>
        {data.can.check && (
          <Link className={styles.tileLink} to={`/schools/${schoolId}/diary?tab=check`}>
            Check before sending
          </Link>
        )}
      </li>
    </ul>
  );
}

const noteText = (r: NoteRowDto): string => r.preview || (r.hasVoice ? 'Voice note' : '');

/** Latest notes: a card each below a wide container, a table from it. The student's name opens the student's Notes tab; Open note opens the note. */
function NotesTable({ schoolId, rows }: { schoolId: string; rows: NoteRowDto[] }) {
  const navigate = useNavigate();
  const student = (r: NoteRowDto) => `/schools/${schoolId}/students/${r.studentId}?tab=notes`;
  const noteLink = (r: NoteRowDto) => `/schools/${schoolId}/diary/notes/${r.id}`;
  const replyLine = (r: NoteRowDto) =>
    r.lastReplySide
      ? `Last reply from the ${r.lastReplySide === 'parent' ? 'parent' : 'teacher'}`
      : null;
  const columns: Column<NoteRowDto>[] = [
    { key: 'date', header: 'Date', cell: (r) => formatDate(r.sentAt ?? r.createdAt) },
    {
      key: 'student',
      header: 'Student',
      cell: (r) => (
        <span className={diary.cell}>
          <Link className={diary.titleLink} to={student(r)} onClick={(e) => e.stopPropagation()}>
            {r.studentName}
          </Link>
          <span className={diary.small}>{r.divisionLabel}</span>
        </span>
      ),
    },
    { key: 'teacher', header: 'Teacher', cell: (r) => r.writer.name },
    {
      key: 'category',
      header: 'Category',
      cell: (r) => <Badge tone="accent">{CATEGORY_LABEL[r.category]}</Badge>,
    },
    {
      key: 'note',
      header: 'Note',
      cell: (r) => (
        <span className={diary.cell}>
          <span lang={LANG_ATTR[r.language]}>{noteText(r)}</span>
          {replyLine(r) && <span className={diary.small}>{replyLine(r)}</span>}
          <Link className={diary.titleLink} to={noteLink(r)} onClick={(e) => e.stopPropagation()}>
            Open note
          </Link>
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (r) => <NoteStatusChips row={r} /> },
  ];
  return (
    <div className={diary.switcher}>
      <div className={diary.tableWide}>
        <DataTable
          caption="Latest notes"
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(student(r))}
        />
      </div>
      <ul className={`${diary.cards} ${diary.cardsNarrow}`} aria-label="Latest notes">
        {rows.map((r) => (
          <li key={r.id} className={diary.card}>
            <div className={diary.cardHead}>
              <Link className={diary.titleLink} to={student(r)}>
                {r.studentName}
              </Link>
              <span
                className={diary.small}
              >{`${r.divisionLabel} · ${r.writer.name} · ${formatDate(r.sentAt ?? r.createdAt)}`}</span>
            </div>
            <span className={diary.chipRow}>
              <Badge tone="accent">{CATEGORY_LABEL[r.category]}</Badge>
              <NoteStatusChips row={r} />
            </span>
            <p className={diary.body} lang={LANG_ATTR[r.language]}>
              {noteText(r)}
            </p>
            {replyLine(r) && <span className={diary.small}>{replyLine(r)}</span>}
            <Link className={diary.titleLink} to={noteLink(r)}>
              Open note
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
