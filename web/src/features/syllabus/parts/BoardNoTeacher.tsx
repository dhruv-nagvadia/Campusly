import { AlertTriangle } from 'lucide-react';
import type { NoTeacherRowDto } from '@/api/dto/syllabusProgress';
import { ButtonLink, Card } from '@/components/ui';
import { divisionSubject } from '../progressUi';
import { datesPath, plural } from '../syllabusUi';
import { NO_TEACHER_ID } from './BoardTiles';
import styles from '../board.module.css';

/** R16: published syllabus, no teacher. Listed apart; never behind, never alerted. */
export function BoardNoTeacher({ schoolId, rows }: { schoolId: string; rows: NoTeacherRowDto[] }) {
  if (rows.length === 0) return null;
  return (
    <div id={NO_TEACHER_ID}>
      <Card title={`No teacher allotted (${rows.length})`}>
        <p className={styles.muted}>These subjects have a published syllabus and no teacher. They are left out of the figures and the alerts until a teacher is allotted.</p>
        <ul className={styles.plain} aria-label="Subjects with no teacher">
          {rows.map((r) => (
            <li key={`${r.divisionId}|${r.subjectId}|${r.stream}`} className={styles.noTeacherRow}>
              <span className={styles.cell}>
                <span className={styles.warnLine}>
                  <AlertTriangle size={14} aria-hidden="true" />
                  <strong>{divisionSubject(r)}</strong>
                </span>
                <span className={styles.small}>{`${r.classLabel}. ${r.datedChapters} of ${plural(r.chapters, 'chapter')} ${r.datedChapters === 1 ? 'has' : 'have'} dates.`}</span>
              </span>
              <ButtonLink size="sm" variant="secondary" to={datesPath(schoolId, r.divisionId, r.subjectId)} aria-label={`Set planned dates for ${divisionSubject(r)}`}>
                Set planned dates
              </ButtonLink>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
