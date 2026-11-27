import { Receipt } from 'lucide-react';
import { useState } from 'react';
import type { ReceiptMode } from '@/api/dto/collection';
import { useGetParentReceiptsQuery } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { ButtonLink, Card, EmptyState, PageHeader, Select } from '@/components/ui';
import { PAY_MODES } from '@/domain/collection';
import { cn } from '@/lib/cn';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { DuesPager } from '../parts/DuesPager';
import { FEES_PATH } from '../parts/parent/paths';
import { ReceiptRows } from '../parts/parent/ReceiptRows';
import { WaitingNotice } from '../parts/parent/WaitingNotice';
import styles from '../parts/parent/parent.module.css';

const MODES: ReceiptMode[] = [...PAY_MODES, 'Online'];
const MODE_OPTIONS = [{ value: '', label: 'All modes' }, ...MODES.map((m) => ({ value: m, label: m }))];

/** Flow 12c, screen 18 (list): every receipt of the family's children, at the counter or online. Read only. */
export function ParentReceiptsPage() {
  useDocumentTitle('Receipts');
  const [studentId, setStudentId] = useState('');
  const [yearId, setYearId] = useState('');
  const [mode, setMode] = useState('');
  const [page, setPage] = useState(1);

  const modeFilter = MODES.find((m) => m === mode);
  const { data, isLoading, isFetching, error, refetch } = useGetParentReceiptsQuery({
    ...(studentId ? { studentId } : {}),
    ...(yearId ? { yearId } : {}),
    ...(modeFilter ? { mode: modeFilter } : {}),
    page,
  });

  // A filter change starts again from the first page.
  const pick = (set: (v: string) => void, v: string) => {
    set(v);
    setPage(1);
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Receipts"
        subtitle="Every receipt of your children, from the school counter or paid online."
        actions={
          <ButtonLink to={FEES_PATH} variant="secondary">
            Back to Fees
          </ButtonLink>
        }
      />

      <Card>
        <div className={styles.filterRow}>
          <Select label="Child" value={studentId} onChange={(e) => pick(setStudentId, e.target.value)} options={[{ value: '', label: 'All children' }, ...(data?.children ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
          <Select label="Year" value={yearId} onChange={(e) => pick(setYearId, e.target.value)} options={[{ value: '', label: 'Current year' }, ...(data?.years ?? []).map((y) => ({ value: y.id, label: y.name }))]} />
          <Select label="Mode" value={mode} onChange={(e) => pick(setMode, e.target.value)} options={MODE_OPTIONS} />
        </div>
      </Card>

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            <WaitingNotice waiting={data.waiting} />
            <div className={styles.kpis}>
              <div className={styles.kpi}>
                <span className={styles.kpiLabel}>Paid this year</span>
                <span className={styles.kpiValue}>{formatPaise(data.paidThisYear)}</span>
              </div>
              <div className={styles.kpi}>
                <span className={styles.kpiLabel}>Receipts</span>
                <span className={styles.kpiValue}>{String(data.count)}</span>
              </div>
            </div>
            <Card padded={false}>
              {data.rows.length === 0 ? (
                <EmptyState icon={Receipt} title="No receipts yet." />
              ) : (
                <div className={cn(isFetching && styles.dim)}>
                  <ReceiptRows rows={data.rows} />
                </div>
              )}
            </Card>
            <DuesPager page={data.page} pageSize={data.pageSize} total={data.count} noun="receipts" onPage={setPage} />
          </>
        )}
      </QueryState>
    </div>
  );
}
