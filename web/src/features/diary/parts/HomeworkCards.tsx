import { Link } from 'react-router-dom';
import type { HomeworkRowDto } from '@/api/dto/diary';
import styles from '../diary.module.css';
import { DueChip, figuresText, HomeworkChips, whenText } from './HomeworkUi';

interface Props {
  schoolId: string;
  rows: HomeworkRowDto[];
  today: string;
  label: string;
}

/** One card per homework or classwork; the whole card opens the detail (B3). Figures sit under the text on a phone and at the right from a wide container. */
export function HomeworkCards({ schoolId, rows, today, label }: Props) {
  return (
    <ul className={styles.homeCards} aria-label={label}>
      {rows.map((r) => (
        <li key={r.id}>
          <Link className={styles.homeCard} to={`/schools/${schoolId}/diary/homework/${r.id}`}>
            <span className={styles.homeMain}>
              <span className={styles.homeTitle}>{r.title}</span>
              <span className={styles.small}>{`${r.divisionLabel} · ${r.subjectName}`}</span>
              <span className={styles.chipRow}>
                <HomeworkChips row={r} />
                <DueChip row={r} today={today} />
              </span>
              <span className={styles.small}>
                {r.mine
                  ? `Posted ${whenText(r.postedAt)}`
                  : `Posted by ${r.postedBy.name}, ${whenText(r.postedAt)}`}
              </span>
            </span>
            <span className={styles.homeFigures}>{figuresText(r)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
