import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import type { LeaderDto, LeadershipDto } from '@/api/dto/school';
import { useGetLeadershipQuery } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, PageHeader, type Column } from '@/components/ui';
import { ARCHIVED_BANNER, LEADER_ROLE_LABELS } from '@/domain/school';
import { formatDate, formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useAppSelector } from '@/app/hooks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { LeaderDrawer } from '../parts/LeaderDrawer';
import { PrincipalDrawer } from '../parts/PrincipalDrawer';
import { RemoveLeaderModal } from '../parts/RemoveLeaderModal';
import styles from '../schools.module.css';

type Dialog = { kind: 'principal' } | { kind: 'replace' } | { kind: 'leader' } | { kind: 'remove'; leader: LeaderDto; cancelHandover?: boolean } | null;

/** Flow 4, screen 9: Leadership. The Principal, a planned handover, the other leaders and past Principals. */
export function LeadershipPage() {
  const { schoolId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetLeadershipQuery(schoolId);
  useDocumentTitle('Leadership');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
        {data && <Leadership data={data} />}
      </QueryState>
    </div>
  );
}

function PersonCell({ l }: { l: LeaderDto }) {
  return (
    <span className={styles.personText}>
      <span className={styles.nameLine}>
        {l.name}
        {l.isYou && <Badge tone="info">You</Badge>}
        {l.invited && <Badge tone="warning">Invite pending</Badge>}
      </span>
      <span className={styles.docMeta}>{formatMobile(l.mobile)}</span>
    </span>
  );
}

function Leadership({ data }: { data: LeadershipDto }) {
  const workspace = useAppSelector(selectActiveWorkspace);
  const isTrust = workspace?.kind === 'trust';
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const { school, principal, upcoming, leaders, past, can } = data;
  const archived = school.status === 'archived';
  const back = isTrust ? `/schools/${school.id}` : '/school/profile';

  const columns: Column<LeaderDto>[] = [
    { key: 'name', header: 'Name', cell: (l) => <PersonCell l={l} /> },
    { key: 'role', header: 'Role', cell: (l) => l.roleLabel },
    { key: 'scope', header: 'Covers', cell: (l) => l.scope },
    { key: 'since', header: 'Since', cell: (l) => formatDate(l.since) },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (l) =>
        can.manageLeaders && !archived ? (
          <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'remove', leader: l })} aria-label={`Remove ${l.name}`}>
            Remove
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Leadership"
        subtitle={school.name}
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: school.name, to: back }, { label: 'Leadership' }] : undefined}
      />
      {archived && <Alert tone="warning">{ARCHIVED_BANNER}</Alert>}

      <Card title="Principal">
        <div className={styles.principalRow}>
          {principal ? (
            <div className={styles.person}>
              <PersonCell l={principal} />
              <span className={styles.docMeta}>Principal since {formatDate(principal.since)}</span>
            </div>
          ) : (
            <p className={styles.muted}>No Principal yet. Assign one so the school can finish setup.</p>
          )}
          {!archived && (
            <div className={styles.stack}>
              {principal && can.replace && (
                <Button variant="secondary" onClick={() => setDialog({ kind: 'replace' })} disabled={!!data.replaceBlockedReason} title={data.replaceBlockedReason}>
                  Replace Principal
                </Button>
              )}
              {!principal && can.assign && <Button onClick={() => setDialog({ kind: 'principal' })}>Assign Principal</Button>}
              {principal && !upcoming && data.replaceBlockedReason && <span className={styles.small}>{data.replaceBlockedReason}</span>}
            </div>
          )}
        </div>
      </Card>

      {upcoming && (
        <Alert
          tone="info"
          action={
            can.cancelHandover && !archived ? (
              <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'remove', leader: upcoming, cancelHandover: true })}>
                Cancel handover
              </Button>
            ) : undefined
          }
        >
          {upcoming.name} takes over as Principal on {formatDate(upcoming.since)}. {principal ? `${principal.name} stays Principal until then.` : ''}
        </Alert>
      )}

      <Card
        title="Other leaders"
        actions={
          can.manageLeaders && !archived ? (
            <Button size="sm" iconLeft={<UserPlus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'leader' })}>
              Add leader
            </Button>
          ) : undefined
        }
      >
        {leaders.length === 0 ? (
          <EmptyState icon={UserPlus} title="None yet.">
            Vice Principals, Section Heads and Coordinators appear here.
          </EmptyState>
        ) : (
          <>
            <div className={styles.tableOnly}>
              <DataTable caption="Other leaders" columns={columns} rows={leaders} rowKey={(l) => l.id} />
            </div>
            <div className={styles.cardsOnly}>
              {leaders.map((l) => (
                <div key={l.id} className={styles.itemCard}>
                  <PersonCell l={l} />
                  <span className={styles.docMeta}>
                    {LEADER_ROLE_LABELS[l.role]} · {l.scope}
                  </span>
                  <span className={styles.docMeta}>Since {formatDate(l.since)}</span>
                  {can.manageLeaders && !archived && (
                    <Button variant="secondary" onClick={() => setDialog({ kind: 'remove', leader: l })} aria-label={`Remove ${l.name}`} fullWidth>
                      Remove
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {past.length > 0 && (
        <Card title="Past Principals">
          <ul className={styles.checkList}>
            {past.map((l) => (
              <li key={l.id} className={styles.personText}>
                <strong>{l.name}</strong>
                <span className={styles.docMeta}>
                  {formatDate(l.since)} to {l.until ? formatDate(l.until) : 'now'}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {dialog?.kind === 'principal' && <PrincipalDrawer school={school} onClose={close} />}
      {dialog?.kind === 'replace' && principal && <PrincipalDrawer school={school} replacing={principal.name} onClose={close} />}
      {dialog?.kind === 'leader' && <LeaderDrawer school={school} leadership={data} onClose={close} />}
      {dialog?.kind === 'remove' && <RemoveLeaderModal school={school} leader={dialog.leader} cancelHandover={dialog.cancelHandover} onClose={close} />}
    </>
  );
}
