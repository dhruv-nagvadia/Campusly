import { Link } from 'react-router-dom';
import { useGetParentDiaryQuery } from '@/api/endpoints/diary';
import styles from '../parentDiary.module.css';
import { diaryChildPath, notesChildPath, DIARY_PATH, NOTES_PATH } from './paths';

interface DiaryTabsProps {
  /** The tab that is open. Homework is the default. */
  current?: 'homework' | 'notes';
  /** The chosen child: carried to the other tab, and the count after Notes is this child's. Without it, the first child. */
  studentId?: string | undefined;
}

/** Homework and Notes of the parent's Diary: two links, the count of new notes after Notes. The count comes from the child chips (shared cache with the page). */
export function DiaryTabs({ current = 'homework', studentId }: DiaryTabsProps) {
  const { data } = useGetParentDiaryQuery();
  const children = data?.children ?? [];
  const child = (studentId ? children.find((c) => c.studentId === studentId) : undefined) ?? children[0];
  const wanted = studentId ?? child?.studentId;
  const newNotes = child?.newNotes ?? 0;
  return (
    <ul className={styles.tabs} aria-label="Diary">
      <li>
        <Link to={wanted ? diaryChildPath(wanted) : DIARY_PATH} className={`${styles.tab} ${current === 'homework' ? styles.tabCurrent : ''}`} aria-current={current === 'homework' ? 'page' : undefined}>
          Homework
        </Link>
      </li>
      <li>
        <Link to={wanted ? notesChildPath(wanted) : NOTES_PATH} className={`${styles.tab} ${current === 'notes' ? styles.tabCurrent : ''}`} aria-current={current === 'notes' ? 'page' : undefined}>
          {newNotes > 0 ? `Notes (${newNotes})` : 'Notes'}
        </Link>
      </li>
    </ul>
  );
}
