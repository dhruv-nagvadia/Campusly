import { Lock, NotebookPen, Plus, SearchX } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { HomeworkListDto, HomeworkScope, HomeworkStatus, HomeworkType } from '@/api/dto/diary';
import { useGetHomeworkListQuery } from '@/api/endpoints/diary';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Select, Skeleton, Tabs, TextField } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../diary.module.css';
import { HomeworkCards } from '../parts/HomeworkCards';
import { HomeworkPager, istToday, pageCount } from '../parts/HomeworkUi';

const SCOPES: HomeworkScope[] = ['mine', 'class', 'school'];
const isScope = (v: string | null): v is HomeworkScope => SCOPES.some((s) => s === v);
const isType = (v: string | null): v is HomeworkType => v === 'homework' || v === 'classwork';
const isStatus = (v: string | null): v is HomeworkStatus => v === 'posted' || v === 'withdrawn';

const SUBTITLE: Record<HomeworkScope, string> = {
  mine: 'What you posted to your divisions.',
  class: 'Everything posted to your class.',
  school: 'Homework of the whole school.',
};

/** Flow 14b-I, screen B1: what a teacher posted, how many parents have seen it, what waits for review, and the way to a new homework. */
export function HomeworkListPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Homework');
  const [params, setParams] = useSearchParams();
  const scopeParam = params.get('scope');
  const typeParam = params.get('type');
  const statusParam = params.get('status');
  const scope = isScope(scopeParam) ? scopeParam : undefined;
  const type = isType(typeParam) ? typeParam : '';
  const status = isStatus(statusParam) ? statusParam : '';
  const divisionId = params.get('divisionId') ?? '';
  const subjectId = params.get('subjectId') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [filtersOpen, setFiltersOpen] = useState(false);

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

  const { data, isLoading, isFetching, error, refetch } = useGetHomeworkListQuery({
    schoolId,
    ...(scope ? { scope } : {}),
    ...(divisionId ? { divisionId } : {}),
    ...(subjectId ? { subjectId } : {}),
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(page > 1 ? { page } : {}),
  });

  const filtered = divisionId !== '' || subjectId !== '' || type !== '' || status !== '' || from !== '' || to !== '';
  const clear = () => go({ divisionId: '', subjectId: '', type: '', status: '', from: '', to: '', page: '' });

  if (isApiError(error) && error.status === 403 && !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Homework" />
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  const active: HomeworkScope = data?.scope ?? scope ?? 'mine';
  const postButton = (wide: boolean) =>
    data &&
    (data.can.post ? (
      <ButtonLink to={`/schools/${schoolId}/diary/homework/new`} iconLeft={<Plus size={16} aria-hidden="true" />} {...(wide ? {} : { size: 'lg' as const })}>
        Post homework
      </ButtonLink>
    ) : active === 'school' ? null : (
      <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled {...(wide ? {} : { size: 'lg' as const })}>
        Post homework
      </Button>
    ));

  return (
    <div className={styles.page}>
      <PageHeader title="Homework" subtitle={SUBTITLE[active]} actions={data && <span className={styles.wideOnly}>{postButton(true)}</span>} />
      {data && !data.can.post && data.postReason && <p className={styles.reasonLine}>{data.postReason}</p>}
      {data?.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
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
            {data.hasClassTab && (
              <Tabs
                label="Homework to show"
                value={active}
                onChange={(id) => go({ scope: id, page: '' })}
                items={[
                  { id: 'mine', label: 'Mine' },
                  { id: 'class', label: 'My class' },
                ]}
              />
            )}
            <Tiles data={data} />
            <Card padded={false}>
              <div className={styles.filterActions}>
                <Button className={styles.filterToggle} size="sm" variant="secondary" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
                  {filtersOpen ? 'Hide filters' : filtered ? 'Filters (on)' : 'Filters'}
                </Button>
              </div>
              <form className={cn(styles.filters, !filtersOpen && styles.filtersHidden)} role="search" aria-label="Filter homework" onSubmit={(e) => e.preventDefault()}>
                <Select label="Division" value={divisionId} onChange={(e) => go({ divisionId: e.target.value, page: '' })} options={[{ value: '', label: 'All divisions' }, ...data.divisions.map((d) => ({ value: d.id, label: d.label }))]} />
                <Select label="Subject" value={subjectId} onChange={(e) => go({ subjectId: e.target.value, page: '' })} options={[{ value: '', label: 'All subjects' }, ...data.subjects.map((s) => ({ value: s.id, label: s.name }))]} />
                <Select
                  label="Type"
                  value={type}
                  onChange={(e) => go({ type: e.target.value, page: '' })}
                  options={[
                    { value: '', label: 'All types' },
                    { value: 'homework', label: 'Homework' },
                    { value: 'classwork', label: 'Classwork' },
                  ]}
                />
                <Select
                  label="Status"
                  value={status}
                  onChange={(e) => go({ status: e.target.value, page: '' })}
                  options={[
                    { value: '', label: 'All statuses' },
                    { value: 'posted', label: 'Posted' },
                    { value: 'withdrawn', label: 'Withdrawn' },
                  ]}
                />
                <TextField label="From" type="date" value={from} max={to || undefined} onChange={(e) => go({ from: e.target.value, page: '' })} />
                <TextField label="To" type="date" value={to} min={from || undefined} onChange={(e) => go({ to: e.target.value, page: '' })} />
              </form>
              {filtered && (
                <div className={styles.filterActions}>
                  <Button size="sm" variant="secondary" onClick={clear}>
                    Clear filters
                  </Button>
                </div>
              )}
            </Card>
            <div className={cn(isFetching && styles.busy)} aria-busy={isFetching || undefined}>
              {data.items.length === 0 ? (
                isFetching ? (
                  <Skeleton lines={5} />
                ) : filtered ? (
                  <EmptyState icon={SearchX} title="No homework matches these filters.">
                    <Button variant="secondary" size="sm" onClick={clear}>
                      Clear filters
                    </Button>
                  </EmptyState>
                ) : (
                  <EmptyState
                    icon={NotebookPen}
                    title={active === 'class' ? 'Nothing was posted to your class yet.' : active === 'school' ? 'No homework has been posted yet.' : 'You have not posted any homework yet.'}
                    actions={
                      data.can.post ? (
                        <ButtonLink to={`/schools/${schoolId}/diary/homework/new`} size="sm">
                          Post homework
                        </ButtonLink>
                      ) : undefined
                    }
                  >
                    {data.postReason}
                  </EmptyState>
                )
              ) : (
                <Card padded={false}>
                  <div className={styles.cardList}>
                    <HomeworkCards schoolId={schoolId} rows={data.items} today={istToday()} label="Homework" />
                  </div>
                  <HomeworkPager
                    page={data.page}
                    pages={pageCount(data.total, data.pageSize)}
                    total={data.total}
                    noun={data.total === 1 ? 'item' : 'items'}
                    previous="Newer"
                    next="Older"
                    onPage={(n) => go({ page: n > 1 ? String(n) : '' })}
                  />
                </Card>
              )}
            </div>
          </>
        )}
      </QueryState>
      {data && active !== 'school' && <div className={styles.postBar}>{postButton(false)}</div>}
    </div>
  );
}

function Tiles({ data }: { data: HomeworkListDto }) {
  return (
    <ul className={styles.tiles} aria-label="This week">
      <li className={styles.tile}>
        <span className={styles.tileLabel}>Posted this week</span>
        <span className={styles.tileValue}>{data.tiles.postedThisWeek}</span>
      </li>
      <li className={styles.tile}>
        <span className={styles.tileLabel}>To review</span>
        <span className={styles.tileValue}>{data.tiles.toReview}</span>
        {data.tiles.toReview === 0 && <span className={styles.small}>Nothing to review</span>}
      </li>
    </ul>
  );
}
