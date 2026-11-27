import { BookOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isApiError } from '@/api/dto/common';
import type { HomeworkType, ParentHomeworkItemDto } from '@/api/dto/diary';
import { useGetParentHomeworkQuery, useMarkHomeworkSeenMutation } from '@/api/endpoints/diary';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, EmptyState, Select } from '@/components/ui';
import { cn } from '@/lib/cn';
import styles from '../parentDiary.module.css';
import { ChildNotFound } from './ChildNotFound';
import { dayHeading } from './helpers';
import { HomeworkCard } from './HomeworkCard';
import { SubmitDrawer } from './SubmitDrawer';

type Filter = 'all' | HomeworkType;

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'homework', label: 'Homework' },
  { value: 'classwork', label: 'Classwork' },
];

const EMPTY_TITLE: Record<Filter, string> = { all: 'No homework yet.', homework: 'No homework yet.', classwork: 'No classwork yet.' };

/** The homework and classwork of one child: filter, days, cards, pages. Opening it marks the cards not yet seen as seen, once (HW11). */
export function ChildHomework({ studentId }: { studentId: string }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [submitting, setSubmitting] = useState<ParentHomeworkItemDto | null>(null);
  const { data, isLoading, isFetching, error, refetch } = useGetParentHomeworkQuery({ studentId, ...(filter === 'all' ? {} : { type: filter }), page });
  const [markSeen] = useMarkHomeworkSeenMutation();
  const sent = useRef(new Set<string>());

  // Seen marking: a GET never writes (D3), so the page sends the ids it has not sent yet. A failure is silent; the next opening tries again.
  useEffect(() => {
    if (!data || data.studentId !== studentId) return;
    const ids = data.items.filter((i) => !i.seen && !sent.current.has(i.id)).map((i) => i.id);
    if (ids.length === 0) return;
    ids.forEach((i) => sent.current.add(i));
    void markSeen({ studentId, homeworkIds: ids })
      .unwrap()
      .catch(() => ids.forEach((i) => sent.current.delete(i)));
  }, [data, studentId, markSeen]);

  if (error && isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND')) return <ChildNotFound />;

  const days: { day: string; items: ParentHomeworkItemDto[] }[] = [];
  for (const item of data?.items ?? []) {
    const last = days[days.length - 1];
    if (last && last.day === item.day) last.items.push(item);
    else days.push({ day: item.day, items: [item] });
  }
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className={styles.stack}>
      <div className={styles.filterRow}>
        <Select
          label="Show"
          value={filter}
          options={FILTERS}
          onChange={(e) => {
            setFilter(e.target.value as Filter);
            setPage(1);
          }}
        />
      </div>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && (
          <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {days.length === 0 ? (
              <EmptyState icon={BookOpen} title={EMPTY_TITLE[filter]}>
                When a teacher posts homework or classwork, it shows here.
              </EmptyState>
            ) : (
              days.map((d) => (
                <section key={d.day} className={styles.day} aria-label={dayHeading(d.day)}>
                  <h2 className={styles.dayTitle}>{dayHeading(d.day)}</h2>
                  <ul className={styles.list}>
                    {d.items.map((item) => (
                      <HomeworkCard key={item.id} item={item} onSubmit={setSubmitting} />
                    ))}
                  </ul>
                </section>
              ))
            )}
            {pages > 1 && (
              <nav className={styles.pager} aria-label="Pages">
                <Button variant="secondary" size="sm" disabled={page <= 1 || isFetching} onClick={() => setPage(page - 1)}>
                  Newer
                </Button>
                <span className={styles.small}>{`Page ${data.page} of ${pages}`}</span>
                <Button variant="secondary" size="sm" disabled={page >= pages || isFetching} onClick={() => setPage(page + 1)}>
                  Older
                </Button>
              </nav>
            )}
          </div>
        )}
      </QueryState>
      {submitting && data && <SubmitDrawer key={submitting.id} item={submitting} studentId={studentId} childName={data.childName} limits={data.submitLimits} onClose={() => setSubmitting(null)} />}
    </div>
  );
}
