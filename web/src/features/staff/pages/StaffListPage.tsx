import { FileSpreadsheet, Search, ShieldAlert, UserPlus, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { StaffListItemDto, StaffListQuery } from '@/api/dto/staff';
import { useGetStaffListQuery } from '@/api/endpoints/staff';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Avatar, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, Select, Tabs, TextField, type Column } from '@/components/ui';
import { APP_ACCESS_LABELS, EMPLOYMENT_LABELS, EMPLOYMENT_TYPES, type AppAccess, type EmploymentType } from '@/domain/staff';
import { cn } from '@/lib/cn';
import { formatDate, formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { AppAccessBadge, StaffStatusBadge } from '../parts/StaffBadges';
import { StaffFormDrawer } from '../parts/StaffFormDrawer';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../staff.module.css';

const PAGE_SIZE = 25;
type StatusTab = 'current' | 'notice' | 'left' | 'all';
const ACCESS_FILTERS: AppAccess[] = ['active', 'invited', 'none', 'no_login', 'blocked', 'ended'];

/** Flow 5, screen 7: the staff directory of one school. Search, filters, counts and the way in to add or import. */
export function StaffListPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Staff');
  const navigate = useNavigate();
  const [tab, setTab] = useState<StatusTab>('current');
  const [search, setSearch] = useState('');
  const [typed, setTyped] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [type, setType] = useState<EmploymentType | ''>('');
  const [access, setAccess] = useState<AppAccess | ''>('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);

  // Search waits for a short pause in typing, then starts again from page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [typed]);

  const query: { schoolId: string } & StaffListQuery = {
    schoolId,
    q: search,
    department,
    designation,
    type,
    access,
    status: tab,
    page,
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isFetching, error, refetch } = useGetStaffListQuery(query);
  const filtered = !!(search || department || designation || type || access);

  const designationOptions = useMemo(() => (data?.designations ?? []).filter((d) => !department || d.departmentId === department), [data, department]);

  const reset = () => {
    setTyped('');
    setSearch('');
    setDepartment('');
    setDesignation('');
    setType('');
    setAccess('');
    setPage(1);
  };
  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const open = (s: StaffListItemDto) => navigate(`/schools/${schoolId}/staff/${s.id}`);

  const columns: Column<StaffListItemDto>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (s) => (
        <span className={styles.inline}>
          <Avatar name={s.name} size="sm" />
          <span className={cn(styles.docName, s.status === 'left' && styles.mutedRow)}>
            <Link to={`/schools/${schoolId}/staff/${s.id}`} onClick={(e) => e.stopPropagation()}>
              <strong>{s.name}</strong>
            </Link>
            <span className={styles.docMeta}>{s.id}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'post',
      header: 'Designation',
      cell: (s) => (
        <span className={styles.docName}>
          <span>{s.designation}</span>
          <span className={styles.docMeta}>{s.secondDepartment ? `${s.department} and ${s.secondDepartment}` : s.department}</span>
        </span>
      ),
    },
    {
      key: 'mobile',
      header: 'Mobile',
      cell: (s) => (
        <span className={styles.docName}>
          <span>{formatMobile(s.mobile)}</span>
          {s.sharedNumber && <span className={styles.docMeta}>Shared number</span>}
        </span>
      ),
    },
    { key: 'type', header: 'Type', cell: (s) => EMPLOYMENT_LABELS[s.employmentType] },
    { key: 'joined', header: 'Joined', cell: (s) => formatDate(s.joiningDate) },
    { key: 'access', header: 'App access', cell: (s) => <AppAccessBadge access={s.access} /> },
    {
      key: 'status',
      header: 'Status',
      cell: (s) => (
        <span className={styles.inline}>
          <StaffStatusBadge status={s.status} />
          {s.policeMissing && (
            <Badge tone="warning">
              <ShieldAlert size={12} aria-hidden="true" /> Police check missing
            </Badge>
          )}
        </span>
      ),
    },
  ];

  const total = data?.total ?? 0;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Staff"
        subtitle={data?.schoolName}
        breadcrumb={isTrust && data ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Staff' }] : undefined}
        actions={
          data && (
            <div className={styles.pageActions}>
              {data.can.import ? (
                <ButtonLink to={`/schools/${schoolId}/staff/import`} variant="secondary" iconLeft={<FileSpreadsheet size={16} aria-hidden="true" />}>
                  Import from file
                </ButtonLink>
              ) : null}
              <Button iconLeft={<UserPlus size={16} aria-hidden="true" />} onClick={() => setAdding(true)} disabled={!data.can.add} title={data.can.add ? undefined : (data.readOnlyReason ?? undefined)}>
                Add staff
              </Button>
            </div>
          )
        }
      />
      {data?.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            <p className={styles.countsLine}>
              <span>{data.counts.active + data.counts.onNotice} current</span>
              <span>{data.counts.onNotice} on notice</span>
              <span>{data.counts.teaching} teaching</span>
              <span>{data.counts.pendingInvites} invites pending</span>
            </p>

            <div className={styles.toolbar}>
              <Tabs
                label="Filter by status"
                value={tab}
                onChange={(id) => {
                  setTab(id as StatusTab);
                  setPage(1);
                }}
                items={[
                  { id: 'current', label: 'Current', count: data.counts.active + data.counts.onNotice },
                  { id: 'notice', label: 'On notice', count: data.counts.onNotice },
                  { id: 'left', label: 'Left', count: data.counts.left },
                  { id: 'all', label: 'All' },
                ]}
              />
              <TextField
                label="Search staff"
                hideLabel
                type="search"
                placeholder="Search by name, code or mobile"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                prefixNode={<Search size={16} aria-hidden="true" />}
              />
              <div className={styles.filters}>
                <Select
                  label="Department"
                  value={department}
                  onChange={(e) => {
                    change(setDepartment)(e.target.value);
                    setDesignation('');
                  }}
                  options={[{ value: '', label: 'All departments' }, ...data.departments.map((d) => ({ value: d.id, label: d.name }))]}
                />
                <Select
                  label="Designation"
                  value={designation}
                  onChange={(e) => change(setDesignation)(e.target.value)}
                  options={[{ value: '', label: 'All designations' }, ...designationOptions.map((d) => ({ value: d.id, label: d.name }))]}
                />
                <Select
                  label="Employment type"
                  value={type}
                  onChange={(e) => change(setType)(e.target.value as EmploymentType | '')}
                  options={[{ value: '', label: 'All types' }, ...EMPLOYMENT_TYPES.map((t) => ({ value: t, label: EMPLOYMENT_LABELS[t] }))]}
                />
                <Select
                  label="App access"
                  value={access}
                  onChange={(e) => change(setAccess)(e.target.value as AppAccess | '')}
                  options={[{ value: '', label: 'Any access' }, ...ACCESS_FILTERS.map((a) => ({ value: a, label: APP_ACCESS_LABELS[a] }))]}
                />
              </div>
            </div>

            <div role="tabpanel" className={styles.stack} aria-busy={isFetching}>
              {total === 0 ? (
                <Card>
                  {filtered || tab !== 'current' ? (
                    <EmptyState
                      icon={Search}
                      title="No staff match"
                      actions={
                        <Button
                          variant="secondary"
                          onClick={() => {
                            reset();
                            setTab('current');
                          }}
                        >
                          Clear filters
                        </Button>
                      }
                    >
                      Try a different name, code or mobile, or clear the filters.
                    </EmptyState>
                  ) : (
                    <EmptyState icon={Users} title="No staff yet." actions={data.can.add ? <Button onClick={() => setAdding(true)}>Add staff</Button> : undefined}>
                      Add people one by one, or import a file. The Principal is added from Leadership.
                    </EmptyState>
                  )}
                </Card>
              ) : (
                <>
                  <div className={styles.wideTableOnly}>
                    <DataTable caption="Staff" columns={columns} rows={data.items} rowKey={(s) => s.id} onRowClick={open} />
                  </div>
                  <div className={styles.wideCardsOnly}>
                    {data.items.map((s) => (
                      <Link key={s.id} to={`/schools/${schoolId}/staff/${s.id}`} className={cn(styles.itemCard, styles.itemCardLink, s.status === 'left' && styles.itemCardMuted)}>
                        <span className={styles.itemHead}>
                          <span className={styles.inline}>
                            <Avatar name={s.name} size="sm" />
                            <span className={styles.docName}>
                              <strong>{s.name}</strong>
                              <span className={styles.docMeta}>{s.id}</span>
                            </span>
                          </span>
                          <StaffStatusBadge status={s.status} />
                        </span>
                        <span className={styles.docMeta}>
                          {s.designation} · {s.department}
                        </span>
                        <span className={styles.docMeta}>
                          {formatMobile(s.mobile)}
                          {s.sharedNumber ? ' (shared)' : ''} · {EMPLOYMENT_LABELS[s.employmentType]}
                        </span>
                        <span className={styles.inline}>
                          <AppAccessBadge access={s.access} />
                          {s.policeMissing && <Badge tone="warning">Police check missing</Badge>}
                        </span>
                      </Link>
                    ))}
                  </div>
                  <div className={styles.pager}>
                    <span className={styles.muted}>
                      Showing {from} to {to} of {total}
                    </span>
                    <span className={styles.pagerButtons}>
                      <Button variant="secondary" onClick={() => setPage(page - 1)} disabled={page <= 1}>
                        Previous
                      </Button>
                      <Button variant="secondary" onClick={() => setPage(page + 1)} disabled={to >= total}>
                        Next
                      </Button>
                    </span>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </QueryState>

      {adding && <StaffFormDrawer schoolId={schoolId} onClose={() => setAdding(false)} />}
    </div>
  );
}
