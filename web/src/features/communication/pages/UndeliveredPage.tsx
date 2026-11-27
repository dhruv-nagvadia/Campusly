import { CheckCircle2, Download, ShieldX } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetUndeliveredQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Button, Card, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { istDay } from '../../fees/parts/today';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { REASON_LABELS, REASONS, UndeliveredList, type UndeliveredReason } from '../parts/UndeliveredList';
import { undeliveredCsv } from '../parts/UndeliveredCsv';
import styles from '../parts/Undelivered.module.css';

const SUBTITLE = 'Families that no message could reach. Check their mobile numbers and correct them.';

/** Flow 14a-1, screen a5: families no message could reach, with the reason, a link to correct the number, and a CSV. */
export function UndeliveredPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Could not deliver');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { data, isLoading, isFetching, error, refetch } = useGetUndeliveredQuery({ schoolId });

  // The circulars that appear in the list, once each, in the order they first appear.
  const circulars = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of data?.items ?? []) if (r.circularId && !seen.has(r.circularId)) seen.set(r.circularId, r.circularTitle ?? r.circularId);
    return [...seen.entries()];
  }, [data]);

  const askedCircular = params.get('circularId') ?? '';
  const circularId = circulars.some(([id]) => id === askedCircular) ? askedCircular : '';
  const askedReason = params.get('reason') ?? '';
  const reason = REASONS.find((r) => r === askedReason) ?? '';

  const setFilter = (patch: Record<string, string>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );

  const rows = (data?.items ?? []).filter((r) => (circularId === '' || r.circularId === circularId) && (reason === '' || r.reason === reason));
  const filtered = circularId !== '' || reason !== '';

  const download = () => {
    downloadText(`could-not-deliver-${istDay()}.csv`, undeliveredCsv(rows));
    toast(`Downloaded ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}.`);
  };

  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED');

  return (
    <div className={styles.page}>
      <PageHeader title="Could not deliver" subtitle={SUBTITLE} />
      {denied ? (
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error)}
        </EmptyState>
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
          {data &&
            (data.total === 0 && data.items.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="Every family can be reached.">
                No message has failed for any family.
              </EmptyState>
            ) : (
              <div className={styles.stack} aria-busy={isFetching}>
                <Card>
                  <div className={styles.stack}>
                    <p className={styles.summary}>{data.summary}</p>
                    <div className={styles.filters}>
                      <Select
                        label="Circular"
                        value={circularId}
                        onChange={(e) => setFilter({ circularId: e.target.value })}
                        options={[{ value: '', label: 'All circulars' }, ...circulars.map(([id, title]) => ({ value: id, label: title }))]}
                      />
                      <Select
                        label="Reason"
                        value={reason}
                        onChange={(e) => setFilter({ reason: e.target.value })}
                        options={[{ value: '', label: 'All reasons' }, ...REASONS.map((r: UndeliveredReason) => ({ value: r, label: REASON_LABELS[r] }))]}
                      />
                      <div className={styles.filterButtons}>
                        {filtered && (
                          <Button variant="secondary" onClick={() => setFilter({ circularId: '', reason: '' })}>
                            Clear filters
                          </Button>
                        )}
                        <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} disabled={rows.length === 0} onClick={download}>
                          Download CSV
                        </Button>
                      </div>
                    </div>
                    <p className={styles.small} aria-live="polite">
                      {filtered ? `Showing ${rows.length} of ${data.items.length}.` : `${data.items.length} ${data.items.length === 1 ? 'row' : 'rows'}.`}
                    </p>
                  </div>
                </Card>
                {rows.length === 0 ? (
                  <EmptyState title="No families match these filters.">
                    <Button variant="secondary" onClick={() => setFilter({ circularId: '', reason: '' })}>
                      Clear filters
                    </Button>
                  </EmptyState>
                ) : (
                  <UndeliveredList rows={rows} caption="Families that could not be reached" />
                )}
              </div>
            ))}
        </QueryState>
      )}
    </div>
  );
}
