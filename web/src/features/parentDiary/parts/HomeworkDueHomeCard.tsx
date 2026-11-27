import { Link } from 'react-router-dom';
import { useGetParentDiaryQuery } from '@/api/endpoints/diary';
import { useAppSelector } from '@/app/hooks';
import { Badge, ButtonLink, Card } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import styles from '../parentDiary.module.css';
import { dueCountText } from './helpers';
import { DIARY_PATH, diaryChildPath } from './paths';

/** Flow 14b-I: "Homework due" on a Parent's Home, one line per child. Nothing is shown while it loads, when it cannot be read or when no child is linked; Diary itself explains problems. */
export function HomeworkDueHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const isParent = workspace?.kind === 'parent';
  const { data } = useGetParentDiaryQuery(undefined, { skip: !isParent });
  if (!isParent || !data || data.children.length === 0) return null;
  return (
    <Card
      title="Homework due"
      actions={
        <ButtonLink to={DIARY_PATH} size="sm">
          Open Diary
        </ButtonLink>
      }
    >
      <ul className={styles.homeList} aria-label="Homework due">
        {data.children.map((c) => (
          <li key={c.studentId} className={styles.homeRow}>
            <Link to={diaryChildPath(c.studentId)} className={styles.homeName}>
              {c.name}
            </Link>
            <Badge tone={c.homeworkDue > 0 ? 'warning' : 'neutral'}>{dueCountText(c.homeworkDue)}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
