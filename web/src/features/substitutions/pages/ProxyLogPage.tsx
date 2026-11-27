import { Lock } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetProxyCountsQuery } from '@/api/endpoints/substitutions';
import { QueryState } from '@/components/layout/QueryState';
import { EmptyState, PageHeader, Tabs, type TabItem } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../log.module.css';
import { ProxyAllowanceTab } from '../parts/ProxyAllowanceTab';
import { ProxyCountsTab } from '../parts/ProxyCountsTab';
import { ProxyLogTab } from '../parts/ProxyLogTab';
import { SubstitutionNav } from '../parts/SubstitutionNav';

const TABS = [
  { id: 'week', label: 'Proxies this week' },
  { id: 'earlier', label: 'Earlier' },
  { id: 'allowance', label: 'Allowance' },
] as const satisfies readonly TabItem[];
type TabId = (typeof TABS)[number]['id'];

const isTab = (v: string | null): v is TabId => TABS.some((t) => t.id === v);

/** Flow 13e, screen E9: proxies this week against the limits, every earlier substitution, and the monthly allowance. */
export function ProxyLogPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Proxy log and allowance');
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const tab: TabId = isTab(asked) ? asked : 'week';
  // The counts feed the first tab, the teacher filter of the second, and the links of the row above.
  const counts = useGetProxyCountsQuery({ schoolId });

  const header = <PageHeader title="Proxy log and allowance" subtitle="Proxies taken this week, every earlier substitution, and the monthly allowance." />;

  if (isApiError(counts.error) && counts.error.status === 403) {
    return (
      <div className={styles.page}>
        {header}
        <SubstitutionNav schoolId={schoolId} />
        <EmptyState icon={Lock} title="You do not have access to the proxy log.">
          {errorMessage(counts.error)}
        </EmptyState>
      </div>
    );
  }

  const choose = (id: string) =>
    // Each tab has its own filters: moving to another tab starts it from its defaults.
    setParams(id === 'week' ? {} : { tab: id }, { replace: true });

  const teachers = (counts.data?.rows ?? []).map((r) => ({ id: r.staffId, name: r.name })).sort((a, b) => a.name.localeCompare(b.name));
  const label = TABS.find((t) => t.id === tab)?.label ?? '';

  return (
    <div className={styles.page}>
      {header}
      <SubstitutionNav schoolId={schoolId} can={counts.data?.can} />
      <Tabs label="Proxy log" items={[...TABS]} value={tab} onChange={choose} />
      <div role="tabpanel" aria-label={label} className={styles.panel}>
        {tab === 'week' && (
          <QueryState loading={counts.isLoading} error={counts.data ? undefined : counts.error} retry={() => void counts.refetch()} lines={8}>
            {counts.data && <ProxyCountsTab data={counts.data} />}
          </QueryState>
        )}
        {tab === 'earlier' && <ProxyLogTab schoolId={schoolId} teachers={teachers} />}
        {tab === 'allowance' && <ProxyAllowanceTab schoolId={schoolId} />}
      </div>
    </div>
  );
}
