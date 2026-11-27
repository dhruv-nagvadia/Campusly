import { CalendarOff, Lock, Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { LeaveDto, LeaveListDto, LeaveTab } from '@/api/dto/attendanceLeave';
import { useGetLeaveRequestsQuery } from '@/api/endpoints/attendanceLeave';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, PageHeader, Select, Skeleton, Tabs, TextField, type Column } from '@/components/ui';
import { LEAVE_TEXT } from '@/domain/attendanceLeave';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../leave.module.css';
import { DecideLeaveDialog } from '../parts/DecideLeaveDialog';
import { documentTone, LeaveDetailDrawer, leaveTone } from '../parts/LeaveDetailDrawer';
import { RecordLeaveDrawer } from '../parts/RecordLeaveDrawer';

const TAB_LABELS: Record<LeaveTab, string> = { pending: 'Pending', decided: 'Decided', past: 'Past' };
const TABS: LeaveTab[] = ['pending', 'decided', 'past'];
const EMPTY_TEXT: Record<LeaveTab, string> = { pending: LEAVE_TEXT.empty, decided: 'No leave has been decided yet.', past: 'No past leave.' };

const askedBy = (l: LeaveDto): string => (l.recorded ? `Recorded by ${l.requestedByName}` : `${l.requestedByName} (${l.requestedByRelation})`);
const daysText = (n: number): string => `${n} working ${n === 1 ? 'day' : 'days'}`;

/** Flow 13c, screen C1: the leave parents asked for, to decide, and the leave a parent gave by phone, letter or in person. */
export function LeaveRequestsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Leave requests');
  const [params, setParams] = useSearchParams();
  const openId = params.get('leave');
  const [tab, setTab] = useState<LeaveTab>('pending');
  const [divisionId, setDivisionId] = useState('');
  const [search, setSearch] = useState('');
  const [recording, setRecording] = useState(false);
  const [deciding, setDeciding] = useState<string | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useGetLeaveRequestsQuery({ schoolId, tab, ...(divisionId ? { divisionId } : {}) });

  const setLeave = (id: string | null) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        if (id) out.set('leave', id);
        else out.delete('leave');
        return out;
      },
      { replace: id === null },
    );

  const denied = isApiError(error) && error.status === 403;
  const header = (
    <PageHeader
      title="Leave requests"
      subtitle="See the leave parents asked for, decide it, and record a leave a parent gave by phone, letter or in person."
      actions={
        data && (
          <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled={!data.can.record} title={data.can.record ? undefined : (data.recordReason ?? undefined)} onClick={() => setRecording(true)}>
            Record leave
          </Button>
        )
      }
    />
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You do not have access to leave requests.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      {data && !data.can.record && data.recordReason && <p className={styles.reasonLine}>{data.recordReason}</p>}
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
            <List
              data={data}
              tab={tab}
              onTab={setTab}
              divisionId={divisionId}
              onDivision={setDivisionId}
              search={search}
              onSearch={setSearch}
              fetching={isFetching}
              onOpen={(id) => setLeave(id)}
              onDecide={(id) => setDeciding(id)}
            />
          </>
        )}
      </QueryState>

      {openId && <LeaveDetailDrawer schoolId={schoolId} leaveId={openId} readsReason={data?.readsReason ?? false} onClose={() => setLeave(null)} />}
      {deciding && <DecideLeaveDialog schoolId={schoolId} leaveId={deciding} readsReason={data?.readsReason ?? false} onClose={() => setDeciding(null)} />}
      {recording && <RecordLeaveDrawer schoolId={schoolId} onClose={() => setRecording(false)} />}
    </div>
  );
}

/* ---------- tabs, filters and the list ---------- */

interface ListProps {
  data: LeaveListDto;
  tab: LeaveTab;
  onTab: (t: LeaveTab) => void;
  divisionId: string;
  onDivision: (id: string) => void;
  search: string;
  onSearch: (v: string) => void;
  fetching: boolean;
  onOpen: (id: string) => void;
  onDecide: (id: string) => void;
}

function List({ data, tab, onTab, divisionId, onDivision, search, onSearch, fetching, onOpen, onDecide }: ListProps) {
  const q = search.trim().toLowerCase();
  const filtered = q !== '' || divisionId !== '';
  // While another tab is loading the old list is still here: show only the rows of the tab that is open.
  const inTab = data.items.filter((l) => l.tab === tab);
  const rows = inTab.filter((l) => q === '' || `${l.studentName} ${l.admissionNo} ${l.no}`.toLowerCase().includes(q));
  const reads = data.readsReason;
  const clear = () => {
    onSearch('');
    onDivision('');
  };

  const decideCell = (l: LeaveDto) => {
    if (l.status !== 'Pending') return null;
    const off = !l.can.decide;
    return (
      <>
        <Button size="sm" disabled={off} title={off ? (l.decideReason ?? undefined) : undefined} onClick={() => onDecide(l.id)}>
          Decide
          <span className="sr-only">{` ${l.no}`}</span>
        </Button>
        {off && l.decideReason && <span className={styles.small}>{l.decideReason}</span>}
      </>
    );
  };
  const details = (l: LeaveDto) => (
    <Button size="sm" variant="secondary" onClick={() => onOpen(l.id)}>
      Details
      <span className="sr-only">{` ${l.no}`}</span>
    </Button>
  );
  const chips = (l: LeaveDto) => (
    <ul className={styles.chips} aria-label="Status">
      <li>
        <Badge tone={leaveTone(l.status)}>{l.statusText}</Badge>
      </li>
      {l.document !== 'none' && (
        <li>
          <Badge tone={documentTone(l.document)}>{l.documentLabel}</Badge>
        </li>
      )}
      {l.explanation && (
        <li>
          <Badge tone="info">Explanation</Badge>
        </li>
      )}
    </ul>
  );

  const columns: Column<LeaveDto>[] = [
    {
      key: 'student',
      header: 'Student',
      cell: (l) => (
        <span className={styles.cell}>
          <strong>{l.studentName}</strong>
          <span className={styles.small}>{`${l.divisionLabel} · ${l.admissionNo}`}</span>
          <span className={styles.small}>{l.no}</span>
        </span>
      ),
    },
    {
      key: 'dates',
      header: 'Dates',
      cell: (l) => (
        <span className={styles.cell}>
          <span>{l.rangeText}</span>
          <span className={styles.small}>{daysText(l.workingDays)}</span>
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      cell: (l) => (
        <span className={styles.cell}>
          <span>{l.reasonTypeLabel}</span>
          {reads && l.reason && <span className={styles.small}>{l.reason}</span>}
        </span>
      ),
    },
    {
      key: 'asked',
      header: 'Asked by',
      cell: (l) => (
        <span className={styles.cell}>
          <span>{askedBy(l)}</span>
          <span className={styles.small}>{l.createdText}</span>
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: chips },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      cell: (l) => (
        // The row also opens the details: keep a click on a button from running both.
        <span className={styles.actionCell} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          {decideCell(l)}
          {details(l)}
        </span>
      ),
    },
  ];

  return (
    <div className={cn(styles.page, fetching && styles.busy)} aria-busy={fetching || undefined}>
      <Tabs
        label="Leave requests"
        value={tab}
        onChange={(id) => onTab(id as LeaveTab)}
        items={TABS.map((t) => ({ id: t, label: TAB_LABELS[t], count: data.counts[t] }))}
      />
      <Card padded={false}>
        <div className={styles.filters}>
          {data.divisions.length > 1 && (
            <Select label="Division" value={divisionId} onChange={(e) => onDivision(e.target.value)} options={[{ value: '', label: 'All divisions' }, ...data.divisions.map((d) => ({ value: d.id, label: d.label }))]} />
          )}
          <TextField label="Search" type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Student name, admission number or leave number" />
        </div>
      </Card>
      <Card padded={false} title={TAB_LABELS[tab]}>
        {fetching && inTab.length === 0 ? (
          <div className={styles.cardsNarrow}>
            <Skeleton lines={5} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={CalendarOff} title={filtered && inTab.length > 0 ? 'No leave matches.' : EMPTY_TEXT[tab]}>
            {filtered ? (
              <Button variant="secondary" size="sm" onClick={clear}>
                Clear filters
              </Button>
            ) : null}
          </EmptyState>
        ) : (
          <div className={styles.switcher}>
            <div className={styles.tableWide}>
              <DataTable caption={`${TAB_LABELS[tab]} leave requests`} columns={columns} rows={rows} rowKey={(l) => l.id} onRowClick={(l) => onOpen(l.id)} />
            </div>
            <ul className={styles.cardsNarrow} aria-label={`${TAB_LABELS[tab]} leave requests`}>
              {rows.map((l) => (
                <li key={l.id} className={styles.itemCard}>
                  <div className={styles.itemHead}>
                    <span className={styles.cell}>
                      <button type="button" className={styles.openLink} onClick={() => onOpen(l.id)}>
                        {l.studentName}
                      </button>
                      <span className={styles.small}>{`${l.divisionLabel} · ${l.no}`}</span>
                    </span>
                  </div>
                  {chips(l)}
                  <p className={styles.body}>{`${l.rangeText} · ${daysText(l.workingDays)}`}</p>
                  <p className={styles.body}>
                    <span className={styles.strong}>{l.reasonTypeLabel}</span>
                    {reads && l.reason ? `: ${l.reason}` : ''}
                  </p>
                  <p className={styles.small}>{`${askedBy(l)} · ${l.createdText}`}</p>
                  <div className={styles.actions}>
                    {decideCell(l)}
                    {details(l)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
