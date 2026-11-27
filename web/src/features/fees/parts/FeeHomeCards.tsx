import { BadgePercent, BellRing, ClipboardList, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetApprovalSummaryQuery } from '@/api/endpoints/approvals';
import { useGetFeeHomeQuery } from '@/api/endpoints/fees';
import { useAppSelector } from '@/app/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, ButtonLink, Card } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import styles from '../fees.module.css';

/**
 * Flow 11, screen 21: the fee and approval work on Home, by role. Counts come from the server on every read; a card shows
 * only data the role may see. The cards are links.
 */
export function FeeHomeCards({ hideWaiting = false }: { hideWaiting?: boolean } = {}) {
  const workspace = useAppSelector(selectActiveWorkspace);
  const trust = workspace?.kind === 'trust';
  const level = workspace?.level;
  const role = workspace?.roleKey;
  const mayApprove = trust ? level !== 'View only' : role === 'principal' || role === 'vice_principal';
  const approvals = useGetApprovalSummaryQuery(undefined, { skip: !mayApprove });
  // Parent and student workspaces have no staff fee cards (their Home has its own).
  const staff = workspace?.kind === 'school' || workspace?.kind === 'trust';
  const home = useGetFeeHomeQuery(undefined, { skip: !staff });
  if (!workspace || !staff) return null;
  if (!mayApprove && !home.data && !home.error && !home.isLoading) return null;

  const to = {
    approvals: trust ? '/trust/approvals' : '/school/approvals',
    mine: '/school/my-requests',
    structures: trust ? '/trust/fees' : '/school/fee-structures',
    concessions: trust ? '/trust/fees' : '/school/concessions',
  };
  const d = home.data;
  const nothingToShow = !mayApprove && !!d && !d.structures && !d.myRequests && !d.concessions;
  if (nothingToShow) return null;

  return (
    <QueryState loading={home.isLoading && !d} error={home.error} retry={() => void home.refetch()} lines={3}>
      <div className={styles.tileGrid}>
        {mayApprove && !hideWaiting && (
          <Card
            icon={BellRing} tone="warning" title="Waiting for you"
            actions={
              <ButtonLink to={to.approvals} size="sm" variant="secondary">
                Open Approvals
              </ButtonLink>
            }
          >
            {trust && level === 'Full access' ? (
              <p className={styles.muted}>Your access level cannot approve.</p>
            ) : (approvals.data?.forYou ?? 0) === 0 ? (
              <p className={styles.muted}>Nothing waiting</p>
            ) : (
              <div className={styles.stack}>
                <span className={styles.tileValue}>{approvals.data?.forYou}</span>
                <ul className={styles.stackTight} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                  {approvals.data?.items.map((i) => (
                    <li key={i.id}>
                      <Link to={i.no ? `${to.approvals}?request=${i.no}` : i.id}>{i.title}</Link> <span className={styles.small}>{i.stateLabel}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        )}
        {d?.myRequests && (
          <Card
            icon={ClipboardList} tone="accent" title="My requests"
            actions={
              <ButtonLink to={to.mine} size="sm" variant="secondary">
                Open
              </ButtonLink>
            }
          >
            {d.myRequests.open === 0 ? (
              <p className={styles.muted}>Nothing waiting</p>
            ) : (
              <div className={styles.stack}>
                <span className={styles.tileValue}>{d.myRequests.open}</span>
                <span className={styles.small}>open</span>
                {d.myRequests.infoRequested > 0 && <Badge tone="warning">{`${d.myRequests.infoRequested} need your reply`}</Badge>}
              </div>
            )}
          </Card>
        )}
        {d?.structures && (
          <Card
            icon={Layers} tone="accent" title="Fee structures"
            actions={
              <ButtonLink to={to.structures} size="sm" variant="secondary">
                Open
              </ButtonLink>
            }
          >
            <div className={styles.stack}>
              <ul className={styles.chipList}>
                <li>
                  <Badge tone="success">{`${d.structures.approved} approved`}</Badge>
                </li>
                <li>
                  <Badge tone="info">{`${d.structures.waiting} waiting`}</Badge>
                </li>
                {d.structures.draft > 0 && (
                  <li>
                    <Badge tone="neutral">{`${d.structures.draft} draft`}</Badge>
                  </li>
                )}
                {d.structures.returned > 0 && (
                  <li>
                    <Badge tone="warning">{`${d.structures.returned} returned`}</Badge>
                  </li>
                )}
              </ul>
              {d.structures.missingClasses > 0 ? <span className={styles.small}>{`${d.structures.missingClasses} classes have no approved structure`}</span> : <span className={styles.small}>Every class has an approved structure</span>}
            </div>
          </Card>
        )}
        {d?.concessions && (
          <Card
            icon={BadgePercent} tone="accent" title="Concessions"
            actions={
              <ButtonLink to={to.concessions} size="sm" variant="secondary">
                Open
              </ButtonLink>
            }
          >
            {d.concessions.pending === 0 ? <p className={styles.muted}>Nothing waiting</p> : <span className={styles.tileValue}>{`${d.concessions.pending} pending`}</span>}
          </Card>
        )}
      </div>
    </QueryState>
  );
}
