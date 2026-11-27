import { CalendarDays, UserX } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { LeaveRowDto, LeaveShownStatus, LeaveTileDto, MyLeaveDto } from '@/api/dto/leave';
import { useGetMyLeaveQuery } from '@/api/endpoints/leave';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader } from '@/components/ui';
import { daysText } from '@/domain/leave';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { ApplyLeaveDrawer } from '../parts/ApplyLeaveDrawer';
import { LeaveDetailDrawer } from '../parts/LeaveDetailDrawer';
import { LeaveStatusBadge, rangeText } from '../leaveUi';
import ls from '../leave.module.css';
import styles from '../myLeave.module.css';

type Filter = 'All' | Exclude<LeaveShownStatus, 'Info requested'>;
const FILTERS: Filter[] = ['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'];

const NO_STAFF_TEXT = 'You have no staff record in this school.';

/** Flow 13a, screen 1: how many days of each leave are left, what waits for approval, and my applications. */
export function MyLeavePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('My leave');
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<Filter>('All');
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error, refetch } = useGetMyLeaveQuery({ schoolId, status, page });

  const openId = params.get('open');
  const applying = params.get('apply') === '1';
  const setParam = (name: string, value: string | null, extra?: [string, string | null]) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        for (const [k, v] of [[name, value], ...(extra ? [extra] : [])] as [string, string | null][]) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );
  const openDetail = (id: string | null) => setParam('open', id);
  const openApply = (on: boolean) => setParam('apply', on ? '1' : null);
  const afterApplied = (id: string) => setParam('apply', null, ['open', id]);

  return (
    <div className={ls.page}>
      <PageHeader
        title="My leave"
        subtitle={data?.year ? `Leave year ${data.year.name}${data.resetNote ? `. ${data.resetNote}.` : '.'}` : 'Your leave balances and applications.'}
        actions={
          data && (
            <div className={styles.headActions}>
              <ButtonLink to={`/schools/${schoolId}/leave/calendar`} variant="secondary" iconLeft={<CalendarDays size={16} aria-hidden="true" />}>
                Leave calendar
              </ButtonLink>
              <Button disabled={!!data.applyReason && !(data.can.onBehalf && !data.staff)} title={data.applyReason ?? undefined} onClick={() => openApply(true)}>
                Apply for leave
              </Button>
            </div>
          )
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {!data.staff ? (
              <Card>
                <EmptyState
                  icon={UserX}
                  title={NO_STAFF_TEXT}
                  actions={
                    data.can.onBehalf ? (
                      <Button variant="secondary" onClick={() => openApply(true)}>
                        Apply for someone else
                      </Button>
                    ) : undefined
                  }
                >
                  Leave is for staff who work in this school. Ask the HR Executive if you should have a staff record.
                </EmptyState>
              </Card>
            ) : (
              <MyLeaveBody data={data} fetching={isFetching} status={status} onStatus={(s) => { setStatus(s); setPage(1); }} onPage={setPage} onOpen={openDetail} onApply={() => openApply(true)} />
            )}
          </>
        )}
      </QueryState>
      {data && <ApplyLeaveDrawer open={applying} schoolId={schoolId} my={data} onClose={() => openApply(false)} onApplied={afterApplied} />}
      <LeaveDetailDrawer schoolId={schoolId} id={openId} onClose={() => openDetail(null)} />
    </div>
  );
}

interface BodyProps {
  data: MyLeaveDto;
  fetching: boolean;
  status: Filter;
  onStatus: (s: Filter) => void;
  onPage: (p: number) => void;
  onOpen: (id: string) => void;
  onApply: () => void;
}

function MyLeaveBody({ data, fetching, status, onStatus, onPage, onOpen, onApply }: BodyProps) {
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const closed = data.year?.status === 'closed';
  return (
    <>
      {closed && (
        <Alert tone="info" title="This leave year is closed">
          You can read your leave, but not change it.
        </Alert>
      )}
      {data.applyReason && !closed && <Alert tone="warning">{data.applyReason}</Alert>}

      <ul className={ls.tiles} aria-label="Leave balances">
        {data.tiles.map((t) => (
          <Tile key={t.code} tile={t} />
        ))}
      </ul>

      {data.upcoming && (
        <Card title="Coming up">
          <div className={styles.upcoming}>
            <span>{`Next: ${data.upcoming.typeCodes.join(' + ')} ${rangeText(data.upcoming.from, data.upcoming.to)}, ${daysText(data.upcoming.days)}`}</span>
            <Button size="sm" variant="secondary" onClick={() => data.upcoming && onOpen(data.upcoming.id)}>
              View
            </Button>
          </div>
        </Card>
      )}

      <Card title="My leave" padded={false}>
        <div className={styles.filterWrap}>
          <ul className={ls.chips} aria-label="Filter by status">
            {FILTERS.map((f) => (
              <li key={f}>
                <button type="button" className={cn(ls.chip, status === f && ls.chipOn)} aria-pressed={status === f} onClick={() => onStatus(f)}>
                  {f}
                </button>
              </li>
            ))}
          </ul>
        </div>
        {data.rows.length === 0 ? (
          status === 'All' ? (
            <EmptyState title="You have not applied for leave yet.">
              {!data.applyReason && (
                <Button onClick={onApply}>Apply for leave</Button>
              )}
            </EmptyState>
          ) : (
            <EmptyState title={`No ${status.toLowerCase()} leave`}>
              <Button variant="secondary" onClick={() => onStatus('All')}>
                Show all
              </Button>
            </EmptyState>
          )
        ) : (
          <>
            <ul className={cn(ls.list, fetching && styles.dim)} aria-busy={fetching || undefined}>
              {data.rows.map((r) => (
                <Row key={r.id} row={r} onOpen={onOpen} />
              ))}
            </ul>
            {data.total > data.pageSize && (
              <div className={ls.pager}>
                <Button size="sm" variant="secondary" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>
                  Previous
                </Button>
                <span className={ls.small}>{`Page ${data.page} of ${pages}`}</span>
                <Button size="sm" variant="secondary" disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </>
  );
}

function Tile({ tile: t }: { tile: LeaveTileDto }) {
  const off = !t.eligible;
  let main = '';
  if (!off) main = t.noLimit ? (t.statutory ? 'By law' : 'No limit') : `${t.left} left of ${t.allowed}`;
  return (
    <li className={cn(styles.tile, off && styles.tileOff)} aria-disabled={off || undefined}>
      <div className={styles.tileHead}>
        <span className={styles.tileCode}>{t.code}</span>
        {off && <Badge tone="neutral">Not available</Badge>}
      </div>
      <span className={styles.tileName}>{t.name}</span>
      {off ? (
        <span className={styles.tileReason}>{t.reason}</span>
      ) : (
        <>
          <span className={styles.tileMain}>{main}</span>
          {t.usesBalance && (
            <span className={styles.tileNote}>
              {t.pending > 0 ? `${t.pending} pending · ` : ''}
              {`Used ${t.used}`}
            </span>
          )}
        </>
      )}
    </li>
  );
}

function Row({ row: r, onOpen }: { row: LeaveRowDto; onOpen: (id: string) => void }) {
  const waiting = r.status === 'Pending' || r.status === 'Info requested';
  return (
    <li className={cn(ls.row, styles.clickRow)} onClick={() => onOpen(r.id)}>
      <div className={ls.rowInfo}>
        <button type="button" className={styles.rowButton} onClick={(e) => { e.stopPropagation(); onOpen(r.id); }}>
          {r.no}
        </button>
        <div className={styles.rowMeta}>
          <span className={ls.inline}>
            {r.typeCodes.map((c) => (
              <Badge key={c} tone="accent">
                {c}
              </Badge>
            ))}
          </span>
          <span>{rangeText(r.from, r.to)}</span>
          <span>{daysText(r.days)}</span>
        </div>
      </div>
      <div className={ls.rowSide}>
        <LeaveStatusBadge status={r.status} taken={r.taken} />
        {waiting && r.stepText && <span className={ls.small}>{r.stepText}</span>}
      </div>
    </li>
  );
}
