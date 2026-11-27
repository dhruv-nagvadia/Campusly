import { CheckCircle2, Inbox, ListChecks } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { RequestTab, RequestTypeFilter } from '@/api/dto/approvals';
import { useGetApprovalsQuery } from '@/api/endpoints/approvals';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, Drawer, EmptyState, PageHeader, Select, Tabs } from '@/components/ui';
import { useDocumentTitle, useMediaQuery } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { DelegationCard } from '../parts/DelegationCard';
import { DecisionModals, type Decision } from '../parts/DecisionModals';
import { InboxLinkedRow, InboxRow } from '../parts/RequestList';
import { RequestDetail, RequestPanel } from '../parts/RequestPanel';
import styles from '../approvals.module.css';

const TYPES: { id: RequestTypeFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'fees', label: 'Fee structures' },
  { id: 'concessions', label: 'Concessions' },
  { id: 'corrections', label: 'Student corrections' },
  { id: 'admissions', label: 'Admissions' },
  { id: 'receipts', label: 'Receipts' },
  { id: 'leave', label: 'Leave' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'circulars', label: 'Circulars' },
  { id: 'notes', label: 'Notes' },
  { id: 'marks', label: 'Marks changes' },
  { id: 'results', label: 'Results' },
];

/** Flow 11, screen 1: one place to clear every approval, then see what waits for others. */
export function ApprovalsPage() {
  const { isTrust, schoolId: areaSchoolId } = useSchoolArea();
  const wide = useMediaQuery('(min-width: 1024px)');
  useDocumentTitle('Approvals');
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Extract<RequestTab, 'for-you' | 'others'>>('for-you');
  const [type, setType] = useState<RequestTypeFilter>(() => TYPES.find((t) => t.id === params.get('type'))?.id ?? 'all');
  const [schoolId, setSchoolId] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [delegating, setDelegating] = useState(false);
  const { data, isLoading, error, refetch } = useGetApprovalsQuery({ tab, type, schoolId });
  const openId = params.get('request');
  const setOpen = (id: string | null) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (id) next.set('request', id);
      else next.delete('request');
      return next;
    }, { replace: true });

  const none = !!data && data.items.length === 0 && data.linked.length === 0;
  const filtered = type !== 'all' || !!schoolId;
  const showSchool = isTrust && (data?.schools.length ?? 0) > 1;
  // Wide screens show the open request beside the list (the first one when none is picked); phones open it in a panel.
  const shown = wide ? (openId ?? data?.items[0]?.no ?? null) : null;
  const split = wide && !!data && data.items.length > 0;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Approvals"
        subtitle="Review requests and take action. What waits for you comes first."
        breadcrumb={isTrust ? [{ label: 'Trust' }, { label: 'Approvals' }] : undefined}
        actions={
          <>
            {data?.delegation === 'principal' && (
              <Button variant="secondary" onClick={() => setDelegating(true)}>
                Delegation while away
              </Button>
            )}
            {!isTrust && areaSchoolId && (
              <ButtonLink variant="secondary" to={`/schools/${areaSchoolId}/approvals/mine`} iconLeft={<ListChecks size={16} aria-hidden="true" />}>
                My requests
              </ButtonLink>
            )}
          </>
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            <div className={styles.inboxBar}>
              <div className={styles.tabsWrap}>
                <Tabs
                  label="Approvals"
                  items={[
                    { id: 'for-you', label: 'Waiting for you', count: data.counts.forYou },
                    { id: 'others', label: 'Waiting for others', count: data.counts.others },
                  ]}
                  value={tab}
                  onChange={(id) => setTab(id as typeof tab)}
                />
              </div>
              <div className={styles.inboxFilters}>
                <div className={styles.schoolFilter}>
                  <Select label="Type" hideLabel value={type} onChange={(e) => setType(e.target.value as RequestTypeFilter)} options={TYPES.map((t) => ({ value: t.id, label: t.id === 'all' ? 'All types' : t.label }))} />
                </div>
                {isTrust && data.schools.length > 1 && (
                  <div className={styles.schoolFilter}>
                    <Select label="School" hideLabel value={schoolId} onChange={(e) => setSchoolId(e.target.value)} options={[{ value: '', label: 'All schools' }, ...data.schools.map((s) => ({ value: s.id, label: s.name }))]} />
                  </div>
                )}
                {filtered && (
                  <Button variant="ghost" onClick={() => { setType('all'); setSchoolId(''); }}>
                    Clear filters
                  </Button>
                )}
              </div>
            </div>
            <div className={split ? styles.split : undefined}>
              <Card
                icon={Inbox}
                tone="accent"
                title={tab === 'for-you' ? 'Waiting for you' : 'Waiting for others'}
                actions={<span className={styles.muted}>{`${data.items.length + data.linked.length} ${data.items.length + data.linked.length === 1 ? 'request' : 'requests'}`}</span>}
                padded={false}
              >
                {none ? (
                  filtered ? (
                    <EmptyState title={type === 'leave' ? 'No leave requests.' : type === 'attendance' ? 'No attendance requests.' : type === 'circulars' ? 'No circular requests.' : type === 'notes' ? 'No notes to check.' : type === 'marks' ? 'No marks changes waiting.' : type === 'results' ? 'No result requests waiting.' : 'Nothing matches this filter'}>
                      <Button variant="secondary" onClick={() => { setType('all'); setSchoolId(''); }}>
                        Clear filters
                      </Button>
                    </EmptyState>
                  ) : (
                    <EmptyState icon={CheckCircle2} title={tab === 'for-you' ? "You're all caught up" : 'Nothing is waiting for others'}>
                      {tab === 'for-you' ? 'You have no request to decide. New requests appear here as they are raised.' : 'Requests that need someone else appear here until they are decided.'}
                    </EmptyState>
                  )
                ) : (
                  <ul className={styles.inboxList}>
                    {data.items.map((r) => (
                      <InboxRow key={r.id} row={r} showSchool={showSchool} selected={shown === r.no} onOpen={(row) => setOpen(row.no)} />
                    ))}
                    {data.linked.map((l) => (
                      <InboxLinkedRow key={l.href + l.title} item={l} showSchool={showSchool} />
                    ))}
                  </ul>
                )}
              </Card>
              {split && shown && <RequestDetail key={shown} requestId={shown} />}
            </div>
          </>
        )}
      </QueryState>
      {!wide && <RequestPanel requestId={openId} onClose={() => setOpen(null)} />}
      <DecisionModals decision={decision} onClose={() => setDecision(null)} />
      <Drawer open={delegating} onClose={() => setDelegating(false)} title="Delegation while away" subtitle="Principal requests of this school">
        <DelegationCard scope="principal" />
      </Drawer>
    </div>
  );
}
