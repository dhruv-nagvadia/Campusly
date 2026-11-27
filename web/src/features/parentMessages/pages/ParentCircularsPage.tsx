import { Inbox } from 'lucide-react';
import { useGetParentCircularsQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, EmptyState, PageHeader } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../messages.module.css';
import { CircularListItem } from '../parts/CircularListItem';
import { awaitingCount, awaitingText } from '../parts/formHelpers';
import { MessagesTabs } from '../parts/MessagesTabs';
import { circularPath } from '../parts/paths';

/** Flow 14a-1, screen a9: the circulars of the family, newest first; unread ones have a dot, an accent border and the word New. Read only. */
export function ParentCircularsPage() {
  useDocumentTitle('Messages');
  const { data, isLoading, isFetching, error, refetch } = useGetParentCircularsQuery();
  const items = data ? [...data.items].sort((a, b) => b.at - a.at) : [];
  const awaiting = awaitingCount(items);

  return (
    <div className={styles.page}>
      <PageHeader title="Messages" subtitle="Circulars from the school." />
      <MessagesTabs unread={data?.unread ?? 0} />
      {awaiting > 0 && <Alert tone="warning">{awaitingText(awaiting)}</Alert>}
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data &&
          (items.length === 0 ? (
            <EmptyState icon={Inbox} title="No circulars yet.">
              When the school sends a circular, it shows here.
            </EmptyState>
          ) : (
            <ul className={cn(styles.list, isFetching && styles.busy)} aria-label="Circulars" aria-busy={isFetching}>
              {items.map((c) => (
                <CircularListItem
                  key={c.id}
                  to={circularPath(c.id)}
                  title={c.title}
                  number={c.number}
                  at={c.at}
                  preview={c.preview}
                  emergency={c.emergency}
                  tag={c.tag}
                  unread={c.unread}
                  kind={c.kind}
                  senderLabel={c.senderLabel}
                  forLabel={c.forLabel}
                  answerState={c.answerState}
                  closesOn={c.closesOn}
                />
              ))}
            </ul>
          ))}
      </QueryState>
    </div>
  );
}
