import { Lock, Megaphone, Plus, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { CircularKind, CircularListDto, CircularStatus } from '@/api/dto/communication';
import { useGetAudienceOptionsQuery, useGetCircularsQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Select, Skeleton, TextField } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../circulars.module.css';
import { CircularList, CircularPager } from '../parts/CircularList';
import { KIND_LABEL, pageCount, STATUS_LABEL } from '../parts/CircularUi';

const KINDS: CircularKind[] = ['circular', 'poll', 'consent'];
const STATUSES: CircularStatus[] = ['awaiting', 'sent', 'returned', 'withdrawn', 'cancelled'];
const isKind = (v: string | null): v is CircularKind => KINDS.some((k) => k === v);
const isStatus = (v: string | null): v is CircularStatus => STATUSES.some((s) => s === v);

/** Flow 14a-1, screen A1: what the school sent, how many families read it, and the way to a new circular. */
export function CircularsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Circulars');
  const [params, setParams] = useSearchParams();
  const kindParam = params.get('kind');
  const statusParam = params.get('status');
  const kind = isKind(kindParam) ? kindParam : '';
  const status = isStatus(statusParam) ? statusParam : '';
  const classId = params.get('classId') ?? '';
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const go = (patch: Record<string, string>) =>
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

  // The search box types freely; the address (and so the query) follows 300 ms after the last key.
  const [search, setSearch] = useState(q);
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => go({ q: search.trim(), page: '' }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` only calls the address setter
  }, [search, q]);

  const { data, isLoading, isFetching, error, refetch } = useGetCircularsQuery({
    schoolId,
    ...(kind ? { kind } : {}),
    ...(status ? { status } : {}),
    ...(classId ? { classId } : {}),
    ...(q ? { q } : {}),
    ...(page > 1 ? { page } : {}),
  });
  const options = useGetAudienceOptionsQuery({ schoolId });
  const classes = options.data?.classes ?? [];

  const filtered = kind !== '' || status !== '' || classId !== '' || q !== '';
  const clear = () => {
    setSearch('');
    go({ kind: '', status: '', classId: '', q: '', page: '' });
  };

  const denied = isApiError(error) && error.status === 403;
  const title = data?.own ? 'My circulars' : 'Circulars';
  const header = (
    <PageHeader
      title={title}
      subtitle="Everything the school has sent to parents and staff, and who has read it."
      actions={
        data &&
        (data.can.send ? (
          <ButtonLink to={`/schools/${schoolId}/circulars/new`} iconLeft={<Plus size={16} aria-hidden="true" />}>
            New circular
          </ButtonLink>
        ) : (
          <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled title={data.sendReason ?? undefined}>
            New circular
          </Button>
        ))
      }
    />
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You do not have access to circulars.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      {data && !data.can.send && data.sendReason && <p className={styles.reasonLine}>{data.sendReason}</p>}
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {error && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            <Tiles data={data} schoolId={schoolId} />
            <Card padded={false}>
              <form className={styles.filters} role="search" aria-label="Filter circulars" onSubmit={(e) => e.preventDefault()}>
                <Select label="Kind" value={kind} onChange={(e) => go({ kind: e.target.value, page: '' })} options={[{ value: '', label: 'All kinds' }, ...KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))]} />
                <Select label="Status" value={status} onChange={(e) => go({ status: e.target.value, page: '' })} options={[{ value: '', label: 'All statuses' }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]} />
                {classes.length > 0 && (
                  <Select label="Class" value={classId} onChange={(e) => go({ classId: e.target.value, page: '' })} options={[{ value: '', label: 'All classes' }, ...classes.map((c) => ({ value: c.id, label: c.label }))]} />
                )}
                <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Title or number" />
              </form>
              {filtered && (
                <div className={styles.filterActions}>
                  <Button size="sm" variant="secondary" onClick={clear}>
                    Clear filters
                  </Button>
                </div>
              )}
            </Card>
            <Card padded={false}>
              <div className={cn(isFetching && styles.busy)} aria-busy={isFetching || undefined}>
                {data.items.length === 0 ? (
                  isFetching ? (
                    <div className={styles.cards}>
                      <Skeleton lines={5} />
                    </div>
                  ) : filtered ? (
                    <EmptyState icon={SearchX} title="No circular matches.">
                      <Button variant="secondary" size="sm" onClick={clear}>
                        Clear filters
                      </Button>
                    </EmptyState>
                  ) : (
                    <EmptyState
                      icon={Megaphone}
                      title="No circular has been sent yet."
                      actions={
                        data.can.send ? (
                          <ButtonLink to={`/schools/${schoolId}/circulars/new`} size="sm">
                            New circular
                          </ButtonLink>
                        ) : undefined
                      }
                    >
                      {data.sendReason}
                    </EmptyState>
                  )
                ) : (
                  <>
                    <CircularList schoolId={schoolId} rows={data.items} caption="Circulars" />
                    <CircularPager page={data.page} pages={pageCount(data.total, data.pageSize)} total={data.total} noun={data.total === 1 ? 'circular' : 'circulars'} onPage={(n) => go({ page: n > 1 ? String(n) : '' })} />
                  </>
                )}
              </div>
            </Card>
          </>
        )}
      </QueryState>
    </div>
  );
}

function Tiles({ data, schoolId }: { data: CircularListDto; schoolId: string }) {
  const { tiles } = data;
  return (
    <ul className={styles.tiles} aria-label="This term">
      <li className={styles.tile}>
        <span className={styles.tileLabel}>Sent this term</span>
        <span className={styles.tileValue}>{tiles.sentThisTerm}</span>
      </li>
      <li className={styles.tile}>
        <span className={styles.tileLabel}>Average read rate</span>
        <span className={styles.tileValue}>{tiles.averageReadPercent === null ? '-' : `${tiles.averageReadPercent}%`}</span>
        {tiles.averageReadPercent === null && <span className={styles.small}>No circular is older than 24 hours yet.</span>}
      </li>
      <li className={styles.tile}>
        <span className={styles.tileLabel}>Waiting for approval</span>
        <span className={styles.tileValue}>{tiles.waitingForApproval}</span>
        {tiles.waitingForApproval > 0 && (
          <Link className={styles.tileLink} to={`/schools/${schoolId}/approvals`}>
            Open approvals
          </Link>
        )}
      </li>
    </ul>
  );
}
