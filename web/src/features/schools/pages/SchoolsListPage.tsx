import { Plus, School as SchoolIcon, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { SchoolListItemDto } from '@/api/dto/school';
import { useGetSchoolsQuery } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, Tabs, TextField, type Column } from '@/components/ui';
import { CAMPUS_LABELS, MANAGEMENT_LABELS, type SchoolStatus } from '@/domain/school';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { ReadOnlyBanner } from '@/features/trust/parts/ReadOnlyBanner';
import { BillingStateBadge } from '@/features/billing/parts/BillingStateBadge';
import { SchoolStatusBadge } from '../parts/SchoolStatusBadge';
import styles from '../schools.module.css';

type Filter = 'all' | SchoolStatus;

const NO_ADD = 'Only an Owner or Full access can add schools';

/** Flow 4, screen 1: every school of the Trust in one list, and the way to add one. */
export function SchoolsListPage() {
  useDocumentTitle('Schools');
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useGetSchoolsQuery();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.items ?? []).filter((s) => (filter === 'all' || s.status === filter) && (!q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)));
  }, [data, filter, search]);

  const count = (f: Filter) => (data?.items ?? []).filter((s) => f === 'all' || s.status === f).length;
  const open = (s: SchoolListItemDto) => navigate(`/schools/${s.id}`);

  const columns: Column<SchoolListItemDto>[] = [
    {
      key: 'school',
      header: 'School',
      cell: (s) => (
        <span className={cn(styles.docName, s.status === 'archived' && styles.mutedRow)}>
          <Link to={`/schools/${s.id}`} onClick={(e) => e.stopPropagation()}>
            <strong>{s.name}</strong>
          </Link>
          <span className={styles.docMeta}>
            {CAMPUS_LABELS[s.campus]} · {MANAGEMENT_LABELS[s.management]}
          </span>
        </span>
      ),
    },
    { key: 'code', header: 'Code', cell: (s) => s.code },
    { key: 'boards', header: 'Boards and medium', cell: (s) => s.boards },
    { key: 'city', header: 'City', cell: (s) => s.city },
    { key: 'staff', header: 'Staff', align: 'right', cell: (s) => s.staff },
    { key: 'divisions', header: 'Divisions', align: 'right', cell: (s) => s.divisions },
    { key: 'year', header: 'Academic year', cell: (s) => s.academicYear ?? <span className={styles.muted}>Not created</span> },
    { key: 'status', header: 'Status', cell: (s) => <StatusCell s={s} /> },
    { key: 'billing', header: 'Subscription', cell: (s) => <BillingStateBadge state={s.billing} /> },
  ];

  const newSchool = (full: boolean) => {
    if (!data) return null;
    if (data.canCreate) {
      return (
        <ButtonLink to="/schools/new/basics" iconLeft={<Plus size={16} aria-hidden="true" />} fullWidth={full}>
          New school
        </ButtonLink>
      );
    }
    return (
      <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled title={NO_ADD} fullWidth={full}>
        New school
      </Button>
    );
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Schools"
        subtitle="Every campus of your Trust. Each school has its own plan and payment."
        actions={newSchool(false)}
      />
      <ReadOnlyBanner />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()}>
        {data && (
          <>
            {data.needPayment > 0 && (
              <Alert
                tone="warning"
                action={
                  <ButtonLink to="/trust/billing" size="sm" variant="secondary">
                    Open billing
                  </ButtonLink>
                }
              >
                {data.needPayment} {data.needPayment === 1 ? 'school needs' : 'schools need'} a payment.
              </Alert>
            )}
            {data.createBlockedReason === 'READ_ONLY' && <p className={styles.muted}>{NO_ADD}.</p>}

            {data.items.length === 0 ? (
              <Card>
                <EmptyState icon={SchoolIcon} title="No school yet." actions={data.canCreate ? <ButtonLink to="/schools/new/basics">New school</ButtonLink> : undefined}>
                  Add the first campus of your Trust.
                </EmptyState>
              </Card>
            ) : (
              <>
                <div className={styles.toolbar}>
                  <Tabs
                    label="Filter by status"
                    value={filter}
                    onChange={(id) => setFilter(id as Filter)}
                    items={[
                      { id: 'all', label: 'All', count: count('all') },
                      { id: 'setting_up', label: 'Setting up', count: count('setting_up') },
                      { id: 'live', label: 'Live', count: count('live') },
                      { id: 'archived', label: 'Archived', count: count('archived') },
                    ]}
                  />
                  <div className={styles.toolbarSearch}>
                    <TextField
                      label="Search schools"
                      hideLabel
                      type="search"
                      placeholder="Search by name or code"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      prefixNode={<Search size={16} aria-hidden="true" />}
                    />
                  </div>
                </div>
                <div role="tabpanel" className={styles.stack}>
                  {shown.length === 0 ? (
                    <Card>
                      <EmptyState icon={Search} title="No schools match your search">
                        Try a different name or code, or choose All.
                      </EmptyState>
                    </Card>
                  ) : (
                    <>
                      <div className={styles.wideTableOnly}>
                        <DataTable caption="Schools" columns={columns} rows={shown} rowKey={(s) => s.id} onRowClick={open} />
                      </div>
                      <div className={styles.wideCardsOnly}>
                        {shown.map((s) => (
                          <Link key={s.id} to={`/schools/${s.id}`} className={cn(styles.itemCard, styles.itemCardLink, s.status === 'archived' && styles.itemCardMuted)}>
                            <span className={styles.itemHead}>
                              <span className={styles.docName}>
                                <strong>{s.name}</strong>
                                <span className={styles.docMeta}>
                                  {s.code} · {s.city}
                                </span>
                              </span>
                              <SchoolStatusBadge status={s.status} />
                            </span>
                            <span className={styles.inline}>
                              <BillingStateBadge state={s.billing} />
                            </span>
                            <span className={styles.docMeta}>{s.boards}</span>
                            <span className={styles.docMeta}>
                              {s.staff} staff · {s.divisions} divisions · {s.academicYear ?? 'Academic year not created'}
                            </span>
                            {s.udiseMissing && s.status !== 'archived' && <Badge tone="warning">UDISE missing</Badge>}
                          </Link>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}

function StatusCell({ s }: { s: SchoolListItemDto }) {
  return (
    <span className={styles.docName}>
      <span>
        <SchoolStatusBadge status={s.status} />
      </span>
      {s.udiseMissing && s.status !== 'archived' && (
        <span>
          <Badge tone="warning">UDISE missing</Badge>
        </span>
      )}
    </span>
  );
}
