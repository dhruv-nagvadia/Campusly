import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { LessonPlanReviewDto, ReviewWeekChoiceDto } from '@/api/dto/lessonPlans';
import { Button, Select } from '@/components/ui';
import { lessonPlanReviewPath } from '../lessonPlanUi';
import { weekStart } from './lessonPlanReviewUi';
import styles from '../lessonPlanReview.module.css';

const KIND_WORD: Record<ReviewWeekChoiceDto['kind'], string> = { earlier: '', this: ', this week', next: ', next week', later: '' };

const optionLabel = (w: ReviewWeekChoiceDto): string => `${w.label}${KIND_WORD[w.kind]}${w.waiting > 0 ? ` (${w.waiting} waiting)` : ''}`;

interface Props {
  schoolId: string;
  data: LessonPlanReviewDto;
  classId: string;
  teacherId: string;
  onWeek: (week: string) => void;
}

/** The week switcher (a select, earlier and later buttons), the week heading, the due line and the other weeks that still have plans waiting. */
export function LessonPlanWeekBar({ schoolId, data, classId, teacherId, onWeek }: Props) {
  const idx = data.weeks.findIndex((w) => w.week === data.week);
  // Weeks are newest first: the next one in the list is the earlier week.
  const earlier = idx >= 0 ? data.weeks[idx + 1] : undefined;
  const later = idx > 0 ? data.weeks[idx - 1] : undefined;
  const options = data.weeks.map((w) => ({ value: w.week, label: optionLabel(w) }));
  if (idx < 0) options.unshift({ value: data.week, label: data.weekLabel.replace(/^Week of /, '') });

  return (
    <section className={styles.weekBar} aria-label="Week">
      <div className={styles.weekTop}>
        <Select label="Week" value={data.week} onChange={(e) => onWeek(e.target.value)} options={options} />
        <div className={styles.arrows}>
          <Button variant="secondary" iconLeft={<ChevronLeft size={16} aria-hidden="true" />} disabled={!earlier} onClick={() => earlier && onWeek(earlier.week)}>
            Earlier week
          </Button>
          <Button variant="secondary" iconRight={<ChevronRight size={16} aria-hidden="true" />} disabled={!later} onClick={() => later && onWeek(later.week)}>
            Later week
          </Button>
        </div>
      </div>
      <h2 className={styles.weekHeading}>{data.weekLabel}</h2>
      <p className={styles.muted}>{data.due.text}</p>
      {data.otherWeeks.length > 0 && (
        <ul className={styles.alsoList} aria-label="Other weeks with plans waiting">
          <li className={styles.muted}>Also waiting:</li>
          {data.otherWeeks.map((w) => (
            <li key={w.week}>
              <Link className={styles.link} to={lessonPlanReviewPath(schoolId, { week: w.week, tab: 'submitted', classId, teacherId })}>
                {`week of ${weekStart(w.label)} (${w.waiting})`}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
