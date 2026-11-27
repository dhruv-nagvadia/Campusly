import { Link } from 'react-router-dom';
import { useGetCollectionDashboardQuery } from '@/api/endpoints/collection';
import { useAppSelector } from '@/app/hooks';
import { Badge, ButtonLink, Card, Skeleton } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { formatPaise } from '@/lib/format';
import styles from '../fees.module.css';

/** Flow 12a: the counter on Home for the Cashier and the Accountant: today's total, what needs attention, and the way to Collect fees. */
export function CounterHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const mine = workspace?.kind === 'school' && (workspace.roleKey === 'cashier' || workspace.roleKey === 'accountant');
  const schoolId = workspace?.school?.id ?? '';
  const { data, isLoading } = useGetCollectionDashboardQuery({ schoolId }, { skip: !mine || !schoolId });
  if (!mine) return null;
  return (
    <Card
      title="Today at the counter"
      actions={
        <ButtonLink to="/school/collect" size="sm">
          Collect fees
        </ButtonLink>
      }
    >
      {isLoading ? (
        <Skeleton lines={3} />
      ) : !data || data.empty ? (
        <p className={styles.muted}>{data?.reason ?? 'Nothing billed yet. Fees appear here once the structures are approved and billed.'}</p>
      ) : (
        <div className={styles.stack}>
          <span className={styles.tileValue}>{formatPaise(data.today.total)}</span>
          <span className={styles.small}>
            {data.today.byMode.length === 0 ? 'Nothing collected yet today' : data.today.byMode.map((m) => `${m.mode} ${formatPaise(m.amount)}`).join(' · ')}
          </span>
          {data.attention.length > 0 && (
            <ul className={styles.stackTight} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {data.attention.slice(0, 4).map((a) => (
                <li key={a.key}>
                  <Link to={a.href}>{a.text}</Link> <Badge tone={a.yours ? 'info' : 'neutral'}>{String(a.count)}</Badge>
                </li>
              ))}
            </ul>
          )}
          <span className={styles.inline}>
            <Link to="/school/receipts">Receipts</Link>
            <Link to="/school/cheques">Cheques</Link>
            <Link to="/school/day-close">Day close</Link>
          </span>
        </div>
      )}
    </Card>
  );
}
