import { ArrowRight, BellRing } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetApprovalSummaryQuery } from '@/api/endpoints/approvals';
import { Badge, ButtonLink, Card, Skeleton } from '@/components/ui';
import { iconFor } from '@/features/approvals/parts/helpers';
import { formatRelative } from '@/lib/format';
import { CaughtUp, Failed } from './DashStates';
import styles from './dashboard.module.css';

/** Principal Home: the approvals waiting for this person, the three oldest first in the list the server sends. */
export function WaitingCard({ approvalsPath }: { approvalsPath: string }) {
  const { data, isLoading, isError, refetch } = useGetApprovalSummaryQuery();
  const count = data?.forYou ?? 0;
  return (
    <Card
      icon={BellRing}
      tone="warning"
      title="Waiting for you"
      actions={count > 0 ? <Badge tone="danger">{`${count} waiting`}</Badge> : undefined}
    >
      {isLoading ? (
        <Skeleton lines={4} />
      ) : isError || !data ? (
        <Failed what="Approvals" onRetry={() => void refetch()} />
      ) : count === 0 ? (
        <CaughtUp text="No approvals are waiting for you." />
      ) : (
        <div className={styles.stack}>
          <p className={styles.muted}>{`${count} ${count === 1 ? 'approval needs' : 'approvals need'} your review`}</p>
          <ul className={styles.rows}>
            {data.items.map((i) => {
              const Icon = iconFor(i.kind);
              return (
                <li key={i.id}>
                  <Link to={i.no ? `${approvalsPath}?request=${i.no}` : i.id} className={styles.row}>
                    <span className={styles.rowIcon} aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    <span className={styles.rowText}>
                      <strong>{i.title}</strong>
                      <span className={styles.muted}>{i.kindLabel ? `${i.kindLabel} · ${i.stateLabel}` : i.stateLabel}</span>
                    </span>
                    {i.at ? <span className={styles.rowMeta}>{formatRelative(i.at)}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
          <ButtonLink to={approvalsPath} variant="secondary" fullWidth iconRight={<ArrowRight size={16} aria-hidden="true" />}>
            Open Approvals
          </ButtonLink>
        </div>
      )}
    </Card>
  );
}
