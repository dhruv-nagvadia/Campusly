import { Inbox, ShieldX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetPlanRequestsQuery } from '@/api/endpoints/syllabus';
import { QueryState } from '@/components/layout/QueryState';
import { EmptyState, PageHeader, Tabs } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { PlanRequestList } from '../parts/PlanRequestList';
import styles from '../parts/planDates.module.css';

const SUBTITLE = 'Teachers ask to change dates that are locked. Approve to change the dates at once, or reject with a note.';

type Tab = 'pending' | 'decided';

/** Flow 14c-1, screen c6 (requests): date-change requests, Pending and Decided, with Approve, Reject (note) and Withdraw by what the server allows. */
export function PlanRequestsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Date-change requests');
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'decided' ? 'decided' : 'pending';
  const { data, isLoading, isFetching, error, refetch } = useGetPlanRequestsQuery({ schoolId, status: tab });
  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED' || error.data.code === 'OUT_OF_SCOPE');

  const setTab = (next: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (next === 'decided') n.set('tab', 'decided');
        else n.delete('tab');
        return n;
      },
      { replace: true },
    );

  return (
    <div className={styles.page}>
      <PageHeader title="Date-change requests" subtitle={SUBTITLE} breadcrumb={[{ label: 'Syllabus planner', to: `/schools/${schoolId}/syllabus/planner` }, { label: 'Date-change requests' }]} />
      {denied ? (
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error)}
        </EmptyState>
      ) : (
        <>
          <Tabs
            label="Request status"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'pending', label: 'Pending', ...(data ? { count: data.counts.pending } : {}) },
              { id: 'decided', label: 'Decided', ...(data ? { count: data.counts.decided } : {}) },
            ]}
          />
          <div role="tabpanel" className={styles.stack} aria-busy={isFetching}>
            <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
              {data &&
                (data.items.length === 0 ? (
                  <EmptyState icon={Inbox} title={tab === 'pending' ? 'No date-change requests are waiting.' : 'No requests have been decided yet.'}>
                    {tab === 'pending' ? 'When a teacher asks to change a locked date, it appears here.' : 'Approved, rejected and withdrawn requests appear here.'}
                  </EmptyState>
                ) : (
                  <PlanRequestList schoolId={schoolId} items={data.items} label={tab === 'pending' ? 'Pending requests' : 'Decided requests'} />
                ))}
            </QueryState>
          </div>
        </>
      )}
    </div>
  );
}
