import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ProgressBoardDto, ProgressClassChipDto, ProgressStatusFilter } from '@/api/dto/syllabusProgress';
import { cn } from '@/lib/cn';
import { lessonPlanReviewPath } from '../lessonPlanUi';
import { weekStart } from './lessonPlanReviewUi';
import styles from '../board.module.css';

export const NO_TEACHER_ID = 'syllabus-no-teacher';

interface TilesProps {
  /** Needed for the Lesson plans tile, which opens the review page (c12) of this school. */
  schoolId: string;
  tiles: ProgressBoardDto['tiles'];
  status: ProgressStatusFilter;
  onStatus: (status: ProgressStatusFilter) => void;
}

function Tile({ label, value, note, tone, children }: { label: string; value: ReactNode; note?: string; tone?: 'danger'; children?: ReactNode }) {
  return (
    <>
      <span className={styles.tileLabel}>{label}</span>
      <span className={cn(styles.tileValue, tone === 'danger' && styles.danger)}>{value}</span>
      {note && <span className={styles.small}>{note}</span>}
      {children}
    </>
  );
}

/** The six figures of R22. "Behind" and "Plans missing" are buttons that filter the rows to those; "No teacher" jumps to its list. */
export function BoardTiles({ schoolId, tiles, status, onStatus }: TilesProps) {
  const { covered, planned, behind, plansMissing, noTeacher, lessonPlans } = tiles;
  const toggle = (s: ProgressStatusFilter) => onStatus(status === s ? 'all' : s);
  return (
    <ul className={styles.tiles} aria-label="Syllabus figures">
      <li className={styles.tile}>
        <Tile label="Syllabus covered" value={`${covered.percent}%`} note={`${covered.done} of ${covered.active} chapters`} />
      </li>
      <li className={styles.tile}>
        <Tile label="Planned by now" value={`${planned.percent}%`} note={`${planned.planned} of ${planned.active} chapters`} />
      </li>
      <li className={cn(styles.tile, styles.tileAction)}>
        <button type="button" className={styles.tileButton} aria-pressed={status === 'behind'} onClick={() => toggle('behind')}>
          <Tile label="Behind by 2+ chapters" value={<span className={styles.valueIcon}>{behind > 0 ? <AlertTriangle size={20} aria-hidden="true" /> : <CheckCircle2 size={20} aria-hidden="true" />}{behind}</span>} tone={behind > 0 ? 'danger' : undefined} note={status === 'behind' ? 'Showing these. Press to show all.' : 'Press to show these.'} />
        </button>
      </li>
      <li className={cn(styles.tile, styles.tileAction)}>
        <button type="button" className={styles.tileButton} aria-pressed={status === 'no_plan'} onClick={() => toggle('no_plan')}>
          <Tile label="Plans missing" value={plansMissing} note={status === 'no_plan' ? 'Showing these. Press to show all.' : 'No planned dates yet.'} />
        </button>
      </li>
      <li className={styles.tile}>
        {noTeacher > 0 ? (
          <a className={styles.tileLink} href={`#${NO_TEACHER_ID}`}>
            <Tile label="No teacher allotted" value={noTeacher} note="See the list below." />
          </a>
        ) : (
          <Tile label="No teacher allotted" value={0} note="Every subject has a teacher." />
        )}
      </li>
      <li className={cn(styles.tile, lessonPlans && styles.tileAction)}>
        {lessonPlans ? (
          <Link className={styles.tileLink} to={lessonPlanReviewPath(schoolId, { week: lessonPlans.week })}>
            <Tile label="Lesson plans this week" value={`${lessonPlans.submitted} of ${lessonPlans.required}`} note={`Sent or approved, week of ${weekStart(lessonPlans.weekLabel)}.`}>
              <span className={cn(styles.small, lessonPlans.toReview > 0 && styles.danger)}>{lessonPlans.toReview > 0 ? `${lessonPlans.toReview} to review` : 'Nothing to review.'}</span>
            </Tile>
          </Link>
        ) : (
          <Tile label="Lesson plans this week" value="-" note="Not asked by this school." />
        )}
      </li>
    </ul>
  );
}

interface ChipsProps {
  chips: ProgressClassChipDto[];
  classId: string;
  onClass: (classId: string) => void;
}

/** One button per class: "N behind" or "on track". Icon and words, never colour alone. */
export function BoardClassChips({ chips, classId, onClass }: ChipsProps) {
  if (chips.length === 0) return null;
  return (
    <ul className={styles.chips} aria-label="Classes">
      {chips.map((c) => {
        const behind = c.behind > 0;
        return (
          <li key={c.classId}>
            <button type="button" className={cn(styles.chip, behind && styles.chipBehind)} aria-pressed={classId === c.classId} onClick={() => onClass(classId === c.classId ? '' : c.classId)}>
              {behind ? <AlertTriangle size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}
              <span className={styles.chipName}>{c.classLabel}</span>
              <span>{c.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
