import { Link } from 'react-router-dom';
import { useGetParentDiaryQuery } from '@/api/endpoints/diary';
import { useAppSelector } from '@/app/hooks';
import { Badge, ButtonLink, Card } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import styles from '../parentDiary.module.css';
import { newNotesText } from './helpers';
import { NOTES_PATH, notesChildPath } from './paths';

/**
 * Flow 14b-III, screen B21: "New notes" on a Parent's Home, one line per child who has a note not opened yet ("1 new note"). The card is hidden while it loads,
 * when it cannot be read, when no child is linked and when no child has a new note; the Diary explains problems. Points are never part of it.
 */
export function NewNotesHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const isParent = workspace?.kind === 'parent';
  const { data } = useGetParentDiaryQuery(undefined, { skip: !isParent });
  if (!isParent || !data) return null;
  const withNew = data.children.filter((c) => c.newNotes > 0);
  if (withNew.length === 0) return null;
  return (
    <Card
      title="New notes"
      actions={
        <ButtonLink to={NOTES_PATH} size="sm">
          Open notes
        </ButtonLink>
      }
    >
      <ul className={styles.homeList} aria-label="New notes">
        {withNew.map((c) => (
          <li key={c.studentId} className={styles.homeRow}>
            <Link to={notesChildPath(c.studentId)} className={styles.homeName}>
              {c.name}
            </Link>
            <Badge tone="accent">{newNotesText(c.newNotes)}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
