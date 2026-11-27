import type { SyllabusChangeDto, SyllabusChangeKind } from '@/api/dto/syllabus';
import { Badge, EmptyState } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { plural } from '../syllabusUi';
import styles from '../syllabusTree.module.css';

const KIND_LABEL: Record<SyllabusChangeKind, string> = {
  added_chapter: 'Added chapter',
  added_unit: 'Added unit',
  dropped_chapter: 'Dropped chapter',
  renamed: 'Renamed',
  reordered: 'Reordered',
  topic_added: 'Added topic',
  topic_dropped: 'Dropped topic',
  periods_changed: 'Changed periods',
  outcomes_changed: 'Changed outcomes',
  published: 'Published',
  imported: 'Imported',
};

/** Flow 14c-1, screen c2, tab "Change log": every change to the syllabus, newest first. Never edited. */
export function ChangeLog({ changes }: { changes: SyllabusChangeDto[] }) {
  if (changes.length === 0) return <EmptyState title="No changes yet.">Changes to this syllabus appear here with their reason.</EmptyState>;
  return (
    <ul className={styles.log} aria-label="Change log">
      {changes.map((c) => (
        <li key={c.id} className={styles.logRow}>
          <span className={styles.logHead}>
            <Badge tone={c.kind === 'dropped_chapter' || c.kind === 'topic_dropped' ? 'warning' : 'neutral'}>{KIND_LABEL[c.kind]}</Badge>
            <span className={styles.small}>{`Version ${c.version}`}</span>
          </span>
          <span>{c.detail}</span>
          {c.reason && <span>{`Reason: ${c.reason}`}</span>}
          <span className={styles.small}>
            {`${c.by}, ${formatDateTime(c.at)}`}
            {c.divisionsWithProgress > 0 && `. ${plural(c.divisionsWithProgress, 'division had', 'divisions had')} progress in this chapter.`}
          </span>
        </li>
      ))}
    </ul>
  );
}
