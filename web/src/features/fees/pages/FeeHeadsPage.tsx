import { Landmark, Tags } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { FeeAccountDto, FeeHeadDto, FeeHeadsDto } from '@/api/dto/fees';
import { useGetFeeHeadsQuery, useSetFeeHeadStatusMutation } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, PageHeader, Tabs, useToast, type Column } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { AccountDrawer } from '../parts/AccountDrawer';
import { HeadDrawer } from '../parts/HeadDrawer';
import styles from '../fees.module.css';

type Tab = 'heads' | 'accounts';
const NEEDS_SETUP = 'Needs fee setup permission.';
const OWNER_ONLY = 'Only an Owner can add or change receiving accounts.';

/** Flow 11, screens 7 to 9: every kind of charge, and the legal entity each one is paid into. */
export function FeeHeadsPage() {
  const { isTrust } = useSchoolArea();
  useDocumentTitle('Fee heads');
  const { data, isLoading, error, refetch } = useGetFeeHeadsQuery();
  const [tab, setTab] = useState<Tab>('heads');
  const [headDrawer, setHeadDrawer] = useState<{ head: FeeHeadDto | null } | null>(null);
  const [accountDrawer, setAccountDrawer] = useState<{ account: FeeAccountDto | null } | null>(null);
  const [setStatus, { isLoading: toggling }] = useSetFeeHeadStatusMutation();
  const toast = useToast();

  const toggle = async (h: FeeHeadDto) => {
    try {
      await setStatus({ id: h.id, active: !h.active }).unwrap();
      toast(h.active ? `${h.name} is inactive. It cannot be added to new structures.` : `${h.name} is active`);
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Fee heads"
        subtitle="Define every kind of charge once, and say which account and receipt series each one is paid into."
        breadcrumb={isTrust ? [{ label: 'Trust' }, { label: 'Fee heads' }] : undefined}
        actions={
          data && (
            <div className={styles.pageActions}>
              {tab === 'accounts' ? (
                <Button disabled={!data.can.editAccounts} title={data.can.editAccounts ? undefined : OWNER_ONLY} onClick={() => setAccountDrawer({ account: null })}>
                  Add receiving account
                </Button>
              ) : (
                <Button disabled={!data.can.editHeads} title={data.can.editHeads ? undefined : NEEDS_SETUP} onClick={() => setHeadDrawer({ head: null })}>
                  Add fee head
                </Button>
              )}
            </div>
          )
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.reason && <Alert tone="info">{data.reason}</Alert>}
            <div className={styles.tabsWrap}>
              <Tabs
                label="Fee heads and accounts"
                items={[
                  { id: 'heads', label: 'Fee heads', count: data.heads.length },
                  { id: 'accounts', label: 'Receiving accounts', count: data.accounts.length },
                ]}
                value={tab}
                onChange={(id) => setTab(id as Tab)}
              />
            </div>
            {tab === 'heads' ? (
              <HeadsTab data={data} busy={toggling} onAdd={() => setHeadDrawer({ head: null })} onEdit={(h) => setHeadDrawer({ head: h })} onToggle={(h) => void toggle(h)} />
            ) : (
              <AccountsTab data={data} onAdd={() => setAccountDrawer({ account: null })} onEdit={(a) => setAccountDrawer({ account: a })} />
            )}
          </>
        )}
      </QueryState>
      {data && headDrawer && <HeadDrawer key={headDrawer.head?.id ?? 'new'} head={headDrawer.head} accounts={data.accounts} onClose={() => setHeadDrawer(null)} />}
      {accountDrawer && <AccountDrawer key={accountDrawer.account?.id ?? 'new'} account={accountDrawer.account} onClose={() => setAccountDrawer(null)} />}
    </div>
  );
}

const statusOf = (h: FeeHeadDto): { label: string; tone: 'success' | 'neutral' | 'info' } => (h.system ? { label: 'System', tone: 'info' } : h.active ? { label: 'Active', tone: 'success' } : { label: 'Inactive', tone: 'neutral' });

function HeadsTab({ data, busy, onAdd, onEdit, onToggle }: { data: FeeHeadsDto; busy: boolean; onAdd: () => void; onEdit: (h: FeeHeadDto) => void; onToggle: (h: FeeHeadDto) => void }) {
  const can = data.can.editHeads;
  const buttons = (h: FeeHeadDto) =>
    h.system ? null : (
      <span className={styles.actions}>
        <Button size="sm" variant="secondary" disabled={!can} title={can ? undefined : NEEDS_SETUP} onClick={() => onEdit(h)}>
          Edit
        </Button>
        <Button size="sm" variant="ghost" disabled={!can || busy} title={can ? undefined : NEEDS_SETUP} onClick={() => onToggle(h)}>
          {h.active ? 'Make inactive' : 'Make active'}
        </Button>
      </span>
    );
  const columns: Column<FeeHeadDto>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (h) => (
        <span className={cn(styles.cellName, !h.active && styles.dim)}>
          <strong>{h.name}</strong>
          <span className={styles.small}>{h.code}</span>
        </span>
      ),
    },
    { key: 'type', header: 'Type', cell: (h) => h.type },
    { key: 'billing', header: 'Billing', cell: (h) => h.billing },
    { key: 'into', header: 'Paid into', cell: (h) => h.accountName },
    { key: 'ref', header: 'Refundable', cell: (h) => (h.refundable ? 'Yes' : '') },
    { key: 'used', header: 'Used in', cell: (h) => (h.system ? '' : `${h.usedIn} structure${h.usedIn === 1 ? '' : 's'}`) },
    { key: 'status', header: 'Status', cell: (h) => <Badge tone={statusOf(h).tone}>{statusOf(h).label}</Badge> },
    { key: 'act', header: 'Action', align: 'right', cell: (h) => buttons(h) },
  ];
  if (data.heads.length === 0) {
    return (
      <Card>
        <EmptyState icon={Tags} title="No fee heads yet" actions={<Button disabled={!can} onClick={onAdd}>Add fee head</Button>}>
          Add the heads you charge, such as Tuition and Annual fee. Structures are built from them.
        </EmptyState>
      </Card>
    );
  }
  return (
    <Card padded={false}>
      <div className={styles.wideTableOnly}>
        <DataTable caption="Fee heads" columns={columns} rows={data.heads} rowKey={(h) => h.id} />
      </div>
      <div className={styles.wideCardsOnly}>
        {data.heads.map((h) => (
          <div key={h.id} className={cn(styles.itemCard, !h.active && styles.dim)}>
            <div className={styles.itemHead}>
              <span className={styles.cellName}>
                <strong>{h.name}</strong>
                <span className={styles.small}>{h.code} · {h.type} · {h.billing}</span>
              </span>
              <Badge tone={statusOf(h).tone}>{statusOf(h).label}</Badge>
            </div>
            <span className={styles.small}>Paid into {h.accountName}{h.refundable ? ' · Refundable' : ''}{h.system ? '' : ` · Used in ${h.usedIn} structure${h.usedIn === 1 ? '' : 's'}`}</span>
            {buttons(h) && <div className={styles.cardActions}>{buttons(h)}</div>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function AccountsTab({ data, onAdd, onEdit }: { data: FeeHeadsDto; onAdd: () => void; onEdit: (a: FeeAccountDto) => void }) {
  const can = data.can.editAccounts;
  const edit = (a: FeeAccountDto) => (
    <Button size="sm" variant="secondary" disabled={!can} title={can ? undefined : OWNER_ONLY} onClick={() => onEdit(a)}>
      Edit
    </Button>
  );
  const columns: Column<FeeAccountDto>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (a) => (
        <span className={cn(styles.cellName, !a.active && styles.dim)}>
          <strong>{a.main ? 'Main account' : a.shortName || a.holder}</strong>
          <span className={styles.small}>{a.holder}</span>
        </span>
      ),
    },
    { key: 'bank', header: 'Bank', cell: (a) => a.bank },
    { key: 'no', header: 'Account number', cell: (a) => <span className={styles.num}>{a.accountNo}</span> },
    { key: 'ifsc', header: 'IFSC', cell: (a) => a.ifsc },
    { key: 'pan', header: 'PAN', cell: (a) => a.pan },
    { key: 'prefix', header: 'Receipt prefix', cell: (a) => (a.main ? "Each school's prefix" : a.prefix) },
    { key: 'last', header: 'Last receipt number', cell: (a) => a.lastNo },
    { key: 'status', header: 'Status', cell: (a) => <Badge tone={a.active ? 'success' : 'neutral'}>{a.active ? 'Active' : 'Inactive'}</Badge> },
    { key: 'act', header: 'Action', align: 'right', cell: edit },
  ];
  if (data.accounts.length === 0) {
    return (
      <Card>
        <EmptyState icon={Landmark} title="No receiving accounts yet" actions={<Button disabled={!can} onClick={onAdd}>Add receiving account</Button>}>
          A receiving account is a legal entity that receives money, such as the Trust, a transport firm or a caterer.
        </EmptyState>
      </Card>
    );
  }
  return (
    <>
      {!can && <Alert tone="info">{OWNER_ONLY} Account numbers show the last 4 digits only.</Alert>}
      <Card padded={false}>
        <div className={styles.wideTableOnly}>
          <DataTable caption="Receiving accounts" columns={columns} rows={data.accounts} rowKey={(a) => a.id} />
        </div>
        <div className={styles.wideCardsOnly}>
          {data.accounts.map((a) => (
            <div key={a.id} className={cn(styles.itemCard, !a.active && styles.dim)}>
              <div className={styles.itemHead}>
                <span className={styles.cellName}>
                  <strong>{a.main ? 'Main account' : a.shortName || a.holder}</strong>
                  <span className={styles.small}>{a.holder}</span>
                </span>
                <Badge tone={a.active ? 'success' : 'neutral'}>{a.active ? 'Active' : 'Inactive'}</Badge>
              </div>
              <span className={styles.small}>{a.bank} · {a.accountNo} · {a.ifsc}</span>
              <span className={styles.small}>PAN {a.pan} · {a.main ? "Each school's receipt prefix" : `Prefix ${a.prefix}`} · Last receipt number {a.lastNo}</span>
              <div className={styles.cardActions}>{edit(a)}</div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
