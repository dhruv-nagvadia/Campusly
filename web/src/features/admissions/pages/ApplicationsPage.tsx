import { ClipboardList, FileSpreadsheet, ListOrdered, Search, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { ApplicationRowDto, ApplicationTab } from '@/api/dto/admissions';
import { useGetApplicationsQuery } from '@/api/endpoints/admissions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, Select, Tabs, TextField, type Column, type TabItem } from '@/components/ui';
import { QUOTAS, QUOTA_LABELS } from '@/domain/admissions';
import { useDocumentTitle } from '@/lib/hooks';
import { AgeBadge, QuotaBadge, StageBadge } from '../parts/AdmissionBadges';
import { SeatStrip } from '../parts/SeatStrip';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../admissions.module.css';

const PAGE_SIZE = 25;
const SEARCH_MIN = 2;

const TAB_ITEMS: { id: ApplicationTab; label: string }[] = [
  { id: 'all', label: 'All open' },
  { id: 'registered', label: 'Registered' },
  { id: 'documents_verified', label: 'Documents verified' },
  { id: 'interaction', label: 'Interaction' },
  { id: 'awaiting_principal', label: 'Awaiting Principal' },
  { id: 'awaiting_trustee', label: 'Awaiting Trustee' },
  { id: 'offer_sent', label: 'Offer sent' },
  { id: 'waitlisted', label: 'Waitlisted' },
  { id: 'admitted', label: 'Admitted' },
  { id: 'closed', label: 'Closed' },
];

/** Flow 10, screen 9: every application of the admitting year with its stage, next step and the seats left per class. */
export function ApplicationsPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Applications');
  const navigate = useNavigate();
  const [tab, setTab] = useState<ApplicationTab>('all');
  const [classKey, setClassKey] = useState('');
  const [quota, setQuota] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Search waits for a short pause in typing and starts again from page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [typed]);

  const searching = search.length >= SEARCH_MIN;
  const { data, isLoading, isFetching, error, refetch } = useGetApplicationsQuery({ schoolId, tab, classKey, quota, q: searching ? search : '', page, pageSize: PAGE_SIZE });
  const filtered = !!(classKey || quota || searching);
  const reset = () => {
    setClassKey('');
    setQuota('');
    setTyped('');
    setSearch('');
    setPage(1);
  };

  const total = data?.total ?? 0;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const open = (a: ApplicationRowDto) => navigate(`/schools/${schoolId}/admissions/applications/${a.id}`);
  const link = (a: ApplicationRowDto) => `/schools/${schoolId}/admissions/applications/${a.id}`;

  const tabItems: TabItem[] = TAB_ITEMS.map((t) => ({ id: t.id, label: t.label, count: data?.counts[t.id] ?? 0, hidden: t.id === 'awaiting_trustee' && (data?.counts.awaiting_trustee ?? 0) === 0 && tab !== 'awaiting_trustee' }));
  const tags = (a: ApplicationRowDto) => (
    <span className={styles.inline}>
      <QuotaBadge quota={a.quota} />
      <AgeBadge status={a.ageStatus} flag={a.ageFlag} />
      {a.noSeat && <Badge tone="danger">No seat</Badge>}
    </span>
  );

  const columns: Column<ApplicationRowDto>[] = [
    {
      key: 'number',
      header: 'Application no.',
      cell: (a) => (
        <Link to={link(a)} onClick={(e) => e.stopPropagation()}>
          {a.number}
        </Link>
      ),
    },
    {
      key: 'child',
      header: 'Child',
      cell: (a) => (
        <span className={styles.docName}>
          <strong>{a.name}</strong>
          <span className={styles.docMeta}>{a.mobile}</span>
        </span>
      ),
    },
    { key: 'class', header: 'Class', cell: (a) => a.classLabel },
    { key: 'quota', header: 'Quota', cell: (a) => QUOTA_LABELS[a.quota] },
    {
      key: 'stage',
      header: 'Stage',
      cell: (a) => (
        <span className={styles.docName}>
          <StageBadge stage={a.stage} label={a.stageLabel} />
          {a.closedReason && <span className={styles.docMeta}>{a.closedReason}</span>}
        </span>
      ),
    },
    { key: 'next', header: 'Next step', cell: (a) => a.nextStep },
    { key: 'flags', header: 'Flags', cell: tags },
    { key: 'age', header: 'Age of application', align: 'right', cell: (a) => `${a.ageDays} ${a.ageDays === 1 ? 'day' : 'days'}` },
  ];

  const actions = data && (
    <div className={styles.pageActions}>
      <ButtonLink to={`/schools/${schoolId}/admissions/waitlist`} variant="secondary" iconLeft={<ListOrdered size={16} aria-hidden="true" />}>
        Waitlist
      </ButtonLink>
      {data.can.importRte ? (
        <ButtonLink to={`/schools/${schoolId}/admissions/rte-import`} variant="secondary" iconLeft={<FileSpreadsheet size={16} aria-hidden="true" />}>
          Import RTE list
        </ButtonLink>
      ) : (
        <Button variant="secondary" iconLeft={<FileSpreadsheet size={16} aria-hidden="true" />} disabled title={data.importReason ?? undefined}>
          Import RTE list
        </Button>
      )}
      {data.can.register ? (
        <ButtonLink to={`/schools/${schoolId}/admissions/register`} iconLeft={<UserPlus size={16} aria-hidden="true" />}>
          Register a child
        </ButtonLink>
      ) : (
        <Button iconLeft={<UserPlus size={16} aria-hidden="true" />} disabled title={data.readOnlyReason ?? 'Your role cannot register children.'}>
          Register a child
        </Button>
      )}
    </div>
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Applications"
        subtitle={data ? `${data.schoolName}${data.year ? ` · Admissions for ${data.year.name}` : ''}` : undefined}
        breadcrumb={isTrust && data ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Applications' }] : undefined}
        actions={actions}
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {!data.year && (
              <Alert tone="warning" title="No year chosen" action={<ButtonLink to={`/schools/${schoolId}/admissions/settings`} variant="secondary" size="sm">Admission settings</ButtonLink>}>
                Choose the academic year to admit for in Admission settings first.
              </Alert>
            )}
            {data.year && data.noClasses && (
              <Alert tone="warning" title="No classes in this year yet">
                {data.year.name} has no classes. Set up the classes for the year before children can be registered.
              </Alert>
            )}
            {data.year && !data.open && <Alert tone="info">Admissions are closed for the public links. The desk can still register and process children.</Alert>}

            {data.seats.length > 0 && (
              <Card title="Seats">
                <SeatStrip seats={data.seats} />
              </Card>
            )}

            <div className={styles.tabsWrap}>
              <Tabs
                label="Application stages"
                items={tabItems}
                value={tab}
                onChange={(id) => {
                  setTab(id as ApplicationTab);
                  setPage(1);
                }}
              />
            </div>

            <div className={styles.toolbar}>
              <TextField
                label="Search applications"
                hideLabel
                type="search"
                placeholder="Search by child, application number or mobile"
                helper={typed.trim().length > 0 && typed.trim().length < SEARCH_MIN ? `Type at least ${SEARCH_MIN} letters to search.` : undefined}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                prefixNode={<Search size={16} aria-hidden="true" />}
              />
              <div className={styles.filters}>
                <Select
                  label="Class"
                  value={classKey}
                  onChange={(e) => {
                    setClassKey(e.target.value);
                    setPage(1);
                  }}
                  options={[{ value: '', label: 'All classes' }, ...data.seats.map((s) => ({ value: s.classKey, label: s.classLabel }))]}
                />
                <Select
                  label="Quota"
                  value={quota}
                  onChange={(e) => {
                    setQuota(e.target.value);
                    setPage(1);
                  }}
                  options={[{ value: '', label: 'All quotas' }, ...QUOTAS.map((q) => ({ value: q, label: QUOTA_LABELS[q] }))]}
                />
                <div>
                  <Button variant="ghost" onClick={reset} disabled={!filtered && typed === ''}>
                    Clear filters
                  </Button>
                </div>
              </div>
            </div>

            <div role="region" aria-label="Application list" className={styles.stack} aria-busy={isFetching}>
              {total === 0 ? (
                <Card>
                  {filtered || tab !== 'all' ? (
                    <EmptyState
                      icon={Search}
                      title="No applications match."
                      actions={
                        <Button
                          variant="secondary"
                          onClick={() => {
                            reset();
                            setTab('all');
                          }}
                        >
                          Show all open applications
                        </Button>
                      }
                    >
                      Change the stage, class or search.
                    </EmptyState>
                  ) : (
                    <EmptyState
                      icon={ClipboardList}
                      title="No applications yet. Register a child from an enquiry."
                      actions={
                        <ButtonLink to={`/schools/${schoolId}/admissions/enquiries`} variant="secondary">
                          Open enquiries
                        </ButtonLink>
                      }
                    >
                      {data.can.register ? 'Registered children appear here with their stage and next step.' : 'Your role can look at applications but not register children.'}
                    </EmptyState>
                  )}
                </Card>
              ) : (
                <>
                  <div className={styles.wideTableOnly}>
                    <DataTable caption="Applications" columns={columns} rows={data.items} rowKey={(a) => a.id} onRowClick={open} />
                  </div>
                  <div className={styles.wideCardsOnly}>
                    {data.items.map((a) => (
                      <Link key={a.id} to={link(a)} className={styles.itemCard}>
                        <span className={styles.itemHead}>
                          <span className={styles.docName}>
                            <strong>{a.name}</strong>
                            <span className={styles.docMeta}>
                              {a.number} · {a.classLabel}
                            </span>
                          </span>
                          <StageBadge stage={a.stage} label={a.stageLabel} />
                        </span>
                        <span className={styles.docMeta}>Next step: {a.nextStep}</span>
                        {a.closedReason && <span className={styles.docMeta}>{a.closedReason}</span>}
                        <span className={styles.docMeta}>
                          {a.ageDays} {a.ageDays === 1 ? 'day' : 'days'} old
                        </span>
                        {tags(a)}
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
    </div>
  );
}
