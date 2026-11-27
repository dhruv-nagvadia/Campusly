import { Inbox } from 'lucide-react';
import { useGetStudentNoticesQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, EmptyState, PageHeader } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../messages.module.css';
import { CircularListItem } from '../parts/CircularListItem';
import { noticePath } from '../parts/paths';

const NOT_OFFERED = 'Notices are not shown to students of your class.';

/** Flow 14a-1, screen a12 (list): the notices for the student's class, read only. A student's opening is never recorded, so there is no unread state. */
export function StudentNoticesPage() {
  useDocumentTitle('Notices');
  const { data, isLoading, isFetching, error, refetch } = useGetStudentNoticesQuery();
  const items = data ? [...data.items].sort((a, b) => b.at - a.at) : [];

  return (
    <div className={styles.page}>
      <PageHeader title="Notices" subtitle="Notices from the school for your class." />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data &&
          (!data.offered ? (
            <Alert tone="info">{data.reason ?? NOT_OFFERED}</Alert>
          ) : items.length === 0 ? (
            <EmptyState icon={Inbox} title="No notices yet.">
              When the school sends a notice for your class, it shows here.
            </EmptyState>
          ) : (
            <ul className={cn(styles.list, isFetching && styles.busy)} aria-label="Notices" aria-busy={isFetching}>
              {items.map((n) => (
                <CircularListItem key={n.id} to={noticePath(n.id)} title={n.title} number={n.number} at={n.at} preview={n.preview} emergency={n.emergency} tag={n.tag} />
              ))}
            </ul>
          ))}
      </QueryState>
    </div>
  );
}
