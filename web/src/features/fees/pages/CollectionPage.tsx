import { CheckCircle2, IndianRupee } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { AttentionDto, CollectionDashboardDto, ReceiptRowDto } from '@/api/dto/collection';
import { useGetCollectionDashboardQuery } from '@/api/endpoints/collection';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, ProgressBar, type Column } from '@/components/ui';
import { formatDate, formatPaise, formatTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { collectPath, receiptPath, ReceiptStatusBadge } from '../parts/ReceiptBits';
import cs from '../collection.module.css';
import styles from '../fees.module.css';

const percent = (part: number, whole: number): number => (whole <= 0 ? 0 : Math.round((part / whole) * 100));

/** Flow 12a, screen 1: what came in today and this year, what is overdue, and what needs the office's attention. Read only. */
export function CollectionPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Collection');
  const { data, isLoading, error, refetch } = useGetCollectionDashboardQuery({ schoolId });
  const can = data?.can;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Collection"
        subtitle={data ? `${data.schoolName}${data.year ? ` · ${data.year.name}` : ''}` : undefined}
        actions={
          data && (can?.collect || can?.closeDay) ? (
            <div className={styles.pageActions}>
              {can.closeDay && (
                <ButtonLink to={`/schools/${schoolId}/fees/day-close`} variant="secondary">
                  Close day
                </ButtonLink>
              )}
              {can.collect && <ButtonLink to={collectPath(schoolId)}>Collect fees</ButtonLink>}
            </div>
          ) : undefined
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.reason && <Alert tone="info">{data.year?.status === 'closed' ? 'This academic year is closed. Figures are read only.' : data.reason}</Alert>}
            {data.empty ? (
              <Card>
                <EmptyState icon={IndianRupee} title="Nothing to collect yet">
                  Nothing to collect yet. Fees appear after a fee structure is approved.
                </EmptyState>
              </Card>
            ) : (
              <Dashboard data={data} schoolId={schoolId} />
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}

function Dashboard({ data, schoolId }: { data: CollectionDashboardDto; schoolId: string }) {
  const share = percent(data.thisYear.collected, data.thisYear.billed);
  return (
    <>
      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Collected today</span>
          <span className={styles.kpiValue}>{formatPaise(data.today.total)}</span>
          {data.today.byMode.length > 0 && (
            <ul className={cs.modeLines} aria-label="Collected today by mode">
              {data.today.byMode.map((m) => (
                <li key={m.mode} className={cs.modeLine}>
                  <span>{m.mode}</span>
                  <span className={styles.num}>{formatPaise(m.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Collected this year</span>
          <span className={styles.kpiValue}>{formatPaise(data.thisYear.collected)}</span>
          <span className={styles.small}>{`${share}% of ${formatPaise(data.thisYear.billed)}`}</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Overdue</span>
          <span className={styles.kpiValue}>{formatPaise(data.overdue.amount)}</span>
          <span className={styles.small}>{`${data.overdue.students} ${data.overdue.students === 1 ? 'student' : 'students'}`}</span>
          <div className={cs.tileAction}>
            <Button size="sm" variant="secondary" disabled title="Coming with Dues">
              See defaulters
            </Button>
            <span className={styles.small}>Coming with Dues</span>
          </div>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Next instalment</span>
          {data.next ? (
            <>
              <span className={styles.kpiValue}>{formatPaise(data.next.amount)}</span>
              <span className={styles.small}>{`${data.next.label} · due ${formatDate(data.next.due)}`}</span>
            </>
          ) : (
            <>
              <span className={styles.kpiValue}>-</span>
              <span className={styles.small}>No instalment is waiting.</span>
            </>
          )}
        </div>
      </div>

      <div className={cs.columns}>
        <ByClass rows={data.byClass} />
        <BySeries rows={data.bySeries} />
      </div>

      <div className={cs.columns}>
        <Attention items={data.attention} />
        <Latest rows={data.latest} schoolId={schoolId} />
      </div>
    </>
  );
}

/* ---------- collection by class ---------- */

function ByClass({ rows }: { rows: CollectionDashboardDto['byClass'] }) {
  return (
    <Card title="Collection by class">
      {rows.length === 0 ? (
        <p className={styles.muted}>No classes have fees yet.</p>
      ) : (
        <ul className={cs.barList}>
          {rows.map((r) => (
            <li key={r.className} className={cs.barItem}>
              <div className={cs.barHead}>
                <strong>{r.className}</strong>
                <span className={styles.small}>{`${formatPaise(r.collected)} of ${formatPaise(r.billed)} · ${percent(r.collected, r.billed)}%`}</span>
              </div>
              <div className={cs.barOnly}>
                <ProgressBar value={r.collected} max={r.billed} label={`${r.className} collected`} tone="success" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- by receipt series ---------- */

function BySeries({ rows }: { rows: CollectionDashboardDto['bySeries'] }) {
  const columns: Column<CollectionDashboardDto['bySeries'][number]>[] = [
    { key: 'series', header: 'Series', cell: (r) => <strong>{r.series}</strong> },
    { key: 'count', header: 'Receipts today', align: 'right', cell: (r) => <span className={styles.num}>{r.receiptsToday}</span> },
    { key: 'today', header: 'Amount today', align: 'right', cell: (r) => <span className={styles.num}>{formatPaise(r.amountToday)}</span> },
    { key: 'year', header: 'Amount this year', align: 'right', cell: (r) => <span className={styles.num}>{formatPaise(r.amountYear)}</span> },
  ];
  return (
    <Card title="By receipt series" padded={false}>
      {rows.length === 0 ? (
        <p className={cs.emptyText}>No receipts yet.</p>
      ) : (
        <div className={styles.tableScroll}>
          <DataTable caption="Receipts and amounts by receipt series" columns={columns} rows={rows} rowKey={(r) => r.series} />
        </div>
      )}
    </Card>
  );
}

/* ---------- needs attention ---------- */

function Attention({ items }: { items: AttentionDto[] }) {
  return (
    <Card title="Needs attention">
      {items.length === 0 ? (
        <span className={styles.inline}>
          <CheckCircle2 size={20} aria-hidden="true" />
          <strong>All clear</strong>
        </span>
      ) : (
        <ul className={cs.attentionList}>
          {items.map((i) => (
            <li key={i.key} className={cs.attentionItem}>
              <span className={cs.attentionText}>
                <Link to={i.href}>{i.text}</Link>
                {i.yours && <Badge tone="accent">Yours</Badge>}
              </span>
              <Badge tone="warning">{String(i.count)}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- latest receipts ---------- */

function Latest({ rows, schoolId }: { rows: ReceiptRowDto[]; schoolId: string }) {
  const navigate = useNavigate();
  const columns: Column<ReceiptRowDto>[] = [
    {
      key: 'no',
      header: 'Receipt no.',
      cell: (r) => (
        <Link to={receiptPath(schoolId, r.id)} onClick={(e) => e.stopPropagation()}>
          {r.no}
        </Link>
      ),
    },
    { key: 'student', header: 'Student', cell: (r) => r.studentName },
    { key: 'mode', header: 'Mode', cell: (r) => r.mode },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={styles.num}>{formatPaise(r.amount)}</span> },
    { key: 'time', header: 'Time', cell: (r) => <span className={styles.num}>{formatTime(r.at)}</span> },
  ];
  return (
    <Card title="Latest receipts" padded={false}>
      {rows.length === 0 ? (
        <p className={cs.emptyText}>No receipts yet.</p>
      ) : (
        <>
          <div className={cs.tableFrom640}>
            <DataTable caption="Latest receipts" columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => navigate(receiptPath(schoolId, r.id))} />
          </div>
          <div className={cs.cardsBelow640}>
            {rows.map((r) => (
              <Link key={r.id} to={receiptPath(schoolId, r.id)} className={cs.cardLink}>
                <span className={cs.cardRow}>
                  <strong>{r.no}</strong>
                  <ReceiptStatusBadge status={r.status} chequePending={r.chequePending} />
                </span>
                <span>{r.studentName}</span>
                <span className={cs.cardRow}>
                  <span className={styles.small}>{`${r.mode} · ${formatTime(r.at)}`}</span>
                  <strong className={styles.num}>{formatPaise(r.amount)}</strong>
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
      <div className={cs.cardFooter}>
        <ButtonLink to={`/schools/${schoolId}/fees/receipts`} variant="ghost" size="sm">
          All receipts
        </ButtonLink>
      </div>
    </Card>
  );
}
