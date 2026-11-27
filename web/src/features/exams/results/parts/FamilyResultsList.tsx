import { CalendarOff, ClipboardList, Lock, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ResultListItemDto, ResultsFamilyListDto } from '@/api/dto/results';
import { Badge, ButtonLink, EmptyState, Tabs } from '@/components/ui';
import { RESULTS_TEXTS } from '@/domain/results';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { parentResultPath, studentResultPath } from '../resultsUi';
import styles from '../resultView.module.css';

interface Props {
  data: ResultsFamilyListDto;
  viewer: 'parent' | 'student';
  busy?: boolean;
  onChild?: (studentId: string) => void;
  /** Where "Back" goes from an empty state (the Exams tab). */
  backTo: string;
}

function Item({ item, to }: { item: ResultListItemDto; to: string }) {
  const withdrawn = item.state === 'withdrawn';
  return (
    <li className={styles.item}>
      <Link to={to} className={cn(styles.itemLink, item.isNew && styles.itemNew)}>
        <div className={styles.itemHead}>
          <h2 className={styles.itemName}>{item.examName}</h2>
          <span className={styles.tags}>
            {item.isNew && <Badge tone="accent">{RESULTS_TEXTS.newResult}</Badge>}
            {item.correctedText && <Badge tone="info">{item.correctedText}</Badge>}
            {withdrawn && <Badge tone="warning">Withdrawn</Badge>}
            {item.rechecksOpen > 0 && <Badge tone="neutral">{`${item.rechecksOpen} re-check${item.rechecksOpen === 1 ? '' : 's'} open`}</Badge>}
          </span>
        </div>
        <span className={styles.small}>{[item.termName, `Published ${formatDate(item.publishedAt)}`, item.version > 1 ? `Version ${item.version}` : null].filter(Boolean).join('. ')}</span>
        {withdrawn ? <span className={styles.small}>{RESULTS_TEXTS.withdrawnFamily}</span> : item.headline && <span className={styles.itemHeadline}>{item.headline}</span>}
        {item.ackText && <span className={styles.small}>{item.ackText}</span>}
      </Link>
    </li>
  );
}

/** c9 (parent) and c10 (student): the published results of one child, newest first, with "New". Every state of the list has its own sentence. */
export function FamilyResultsList({ data, viewer, busy, onChild, backTo }: Props) {
  const kids = data.children;
  const who = viewer === 'parent' ? kids.find((k) => k.studentId === data.childId) : data.self;
  const back = (
    <ButtonLink to={backTo} variant="secondary">
      Back to Exams
    </ButtonLink>
  );

  if (data.state === 'no_child') {
    return <EmptyState icon={Users} title={data.emptyText ?? 'No child is linked to this mobile number. Ask the school office.'} actions={back} />;
  }
  return (
    <div className={cn(styles.stack, busy && styles.muted)} aria-busy={busy || undefined}>
      {viewer === 'parent' && kids.length > 1 && onChild && (
        <Tabs label="Choose a child" items={kids.map((k) => ({ id: k.studentId, label: k.name, count: k.newCount > 0 ? k.newCount : undefined }))} value={data.childId ?? ''} onChange={onChild} />
      )}
      {who && <p className={styles.small}>{`${who.name}, ${who.classLabel}${data.yearName ? `. ${data.yearName}` : ''}`}</p>}
      {data.state === 'no_year' && <EmptyState icon={CalendarOff} title={data.emptyText ?? 'There is no school year to show results for.'} actions={back} />}
      {data.state === 'limited' && <EmptyState icon={Lock} tone="warning" title={data.emptyText ?? RESULTS_TEXTS.limited} actions={back} />}
      {data.state === 'class_not_allowed' && <EmptyState icon={Lock} title={data.emptyText ?? RESULTS_TEXTS.studentNotYet} actions={back} />}
      {data.state === 'empty' && <EmptyState icon={ClipboardList} title={data.emptyText ?? (who ? RESULTS_TEXTS.noResultsChild(who.name) : RESULTS_TEXTS.noResults)} actions={back} />}
      {data.state === 'ok' && data.items.length === 0 && <EmptyState icon={ClipboardList} title={data.emptyText ?? RESULTS_TEXTS.noResults} actions={back} />}
      {data.state === 'ok' && data.items.length > 0 && (
        <>
          {data.newCount > 0 && <p className={styles.small}>{`${data.newCount} new ${data.newCount === 1 ? 'result' : 'results'}`}</p>}
          <ul className={styles.items} aria-label="Results">
            {data.items.map((item) => (
              <Item key={item.publicationId} item={item} to={viewer === 'parent' ? parentResultPath(item.publicationId, data.childId ?? undefined) : studentResultPath(item.publicationId)} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
