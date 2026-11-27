import { useSearchParams } from 'react-router-dom';
import { useGetOnlineSettingsQuery } from '@/api/endpoints/online';
import { PageHeader, Tabs } from '@/components/ui';
import { addDaysIso } from '@/domain/academic';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../students/useSchoolArea';
import { OnlineFigures } from '../parts/online/OnlineFigures';
import { OnlineSettingsTab } from '../parts/online/OnlineSettingsTab';
import type { OnlineTab } from '../parts/online/onlineBits';
import { OrdersTab } from '../parts/online/OrdersTab';
import { SettlementsTab } from '../parts/online/SettlementsTab';
import { WebhooksTab } from '../parts/online/WebhooksTab';
import { istDay } from '../parts/today';
import feeStyles from '../fees.module.css';

const TABS: { id: OnlineTab; label: string }[] = [
  { id: 'orders', label: 'Orders' },
  { id: 'settlements', label: 'Settlements' },
  { id: 'webhooks', label: 'Webhook log' },
  { id: 'settings', label: 'Settings' },
];

const isTab = (v: string | null): v is OnlineTab => TABS.some((t) => t.id === v);

/**
 * Flow 12c, screen 19: every online payment: the orders, what the bank will pay (settlements), what the gateway sent (webhook log)
 * and the settings. The open tab is kept in the address (`?tab=`), so a link opens the same tab.
 */
export function OnlinePaymentsPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Online payments');
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: OnlineTab = isTab(tabParam) ? tabParam : 'orders';

  // The figures come with every answer of the server; the settings answer is small and always needed for the Settings tab.
  const figures = useGetOnlineSettingsQuery({ schoolId });
  const totals = figures.data?.totals;

  // Every tab starts with its own filters: moving to another tab drops the filters of the last one.
  const openTab = (id: string) => setParams({ tab: id }, { replace: true });

  // The Webhook log looks back a year here, so an older parked payment is not missed.
  const today = istDay();
  const attentionTo = `?${new URLSearchParams({ tab: 'webhooks', result: 'Needs attention', from: addDaysIso(today, -364), to: today }).toString()}`;

  const label = TABS.find((t) => t.id === tab)?.label ?? 'Orders';

  return (
    <div className={feeStyles.page}>
      <PageHeader
        title="Online payments"
        subtitle="Every online payment: what was ordered, what the gateway confirmed, what the bank will pay and what needs attention."
        breadcrumb={isTrust ? [{ label: 'Trust' }, { label: 'Fee structures', to: '/trust/fees' }, { label: 'Online payments' }] : undefined}
      />
      <OnlineFigures totals={totals} attentionTo={attentionTo} />
      <div className={feeStyles.tabsWrap}>
        <Tabs
          label="Online payments"
          items={TABS.map((t) => (t.id === 'webhooks' && totals && totals.attention > 0 ? { ...t, count: totals.attention } : t))}
          value={tab}
          onChange={openTab}
        />
      </div>
      <div role="tabpanel" aria-label={label} className={feeStyles.stack}>
        {tab === 'orders' && <OrdersTab schoolId={schoolId} />}
        {tab === 'settlements' && <SettlementsTab schoolId={schoolId} />}
        {tab === 'webhooks' && <WebhooksTab schoolId={schoolId} />}
        {tab === 'settings' && <OnlineSettingsTab schoolId={schoolId} />}
      </div>
    </div>
  );
}
