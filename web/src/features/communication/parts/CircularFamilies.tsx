import { Users } from 'lucide-react';
import { useState } from 'react';
import type { FamilyReadState } from '@/api/dto/communication';
import { useGetCircularFamiliesQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, Button, EmptyState, Skeleton, type BadgeTone } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { timeText } from '@/domain/communication';
import { cn } from '@/lib/cn';
import styles from '../circularDetail.module.css';
import { CHANNEL_LABEL, pageCount } from './CircularUi';

const STATE_LABEL: Record<FamilyReadState, string> = { read: 'Read', delivered: 'Delivered', failed: 'Failed', not_delivered: 'Not delivered' };
const STATE_TONE: Record<FamilyReadState, BadgeTone> = { read: 'success', delivered: 'info', failed: 'danger', not_delivered: 'warning' };
const FILTERS: FamilyReadState[] = ['read', 'delivered', 'failed', 'not_delivered'];

/** The Families tab: read status per guardian, filtered by state and paged. The server masks the mobile (R21). */
export function CircularFamilies({ schoolId, circularId }: { schoolId: string; circularId: string }) {
  const [state, setState] = useState<FamilyReadState | ''>('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error, refetch } = useGetCircularFamiliesQuery({ schoolId, circularId, ...(state ? { state } : {}), ...(page > 1 ? { page } : {}) });
  const pick = (s: FamilyReadState | '') => {
    setState(s);
    setPage(1);
  };
  const total = data ? data.counts.read + data.counts.delivered + data.counts.failed + data.counts.notDelivered : 0;

  return (
    <div className={styles.stack}>
      <ul className={styles.filterRow} aria-label="Show families">
        <li>
          <button type="button" className={cn(styles.chip, state === '' && styles.chipOn)} aria-pressed={state === ''} onClick={() => pick('')}>
            {data ? `All (${total})` : 'All'}
          </button>
        </li>
        {FILTERS.map((s) => (
          <li key={s}>
            <button type="button" className={cn(styles.chip, state === s && styles.chipOn)} aria-pressed={state === s} onClick={() => pick(s)}>
              {data ? `${STATE_LABEL[s]} (${s === 'not_delivered' ? data.counts.notDelivered : data.counts[s]})` : STATE_LABEL[s]}
            </button>
          </li>
        ))}
      </ul>
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={6}>
        {data &&
          (data.items.length === 0 ? (
            isFetching ? (
              <Skeleton lines={4} />
            ) : (
              <EmptyState icon={Users} title="No family in this group." />
            )
          ) : (
            <div className={cn(isFetching && styles.busy)} aria-busy={isFetching || undefined}>
              <ul className={styles.famList} aria-label="Families">
                {data.items.map((f) => (
                  <li key={f.familyId} className={styles.family}>
                    <div className={styles.stack}>
                      <strong>{f.studentLabels}</strong>
                      <span>
                        <Badge tone={STATE_TONE[f.state]}>{STATE_LABEL[f.state]}</Badge>
                      </span>
                    </div>
                    <ul className={styles.guardians}>
                      {f.guardians.map((g, i) => (
                        <li key={`${g.name}-${i}`} className={styles.guardian}>
                          <span>{`${g.name} (${g.relation})`}</span>
                          <span className={styles.small}>{g.mobile}</span>
                          <Badge tone={STATE_TONE[g.state]}>{STATE_LABEL[g.state]}</Badge>
                          {g.state === 'read' && g.at !== null && <span className={styles.small}>{`${g.channel ? `on ${CHANNEL_LABEL[g.channel]}, ` : ''}${formatDate(g.at)}, ${timeText(g.at)}`}</span>}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
              <nav className={styles.pager} aria-label="Pages">
                <span className={styles.small}>{`Page ${data.page} of ${pageCount(data.total, data.pageSize)} · ${data.total} ${data.total === 1 ? 'family' : 'families'}`}</span>
                <span className={styles.pagerButtons}>
                  <Button size="sm" variant="secondary" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>
                    Previous page
                  </Button>
                  <Button size="sm" variant="secondary" disabled={data.page >= pageCount(data.total, data.pageSize)} onClick={() => setPage(data.page + 1)}>
                    Next page
                  </Button>
                </span>
              </nav>
            </div>
          ))}
      </QueryState>
    </div>
  );
}
