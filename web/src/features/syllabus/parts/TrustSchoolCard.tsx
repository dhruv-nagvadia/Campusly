import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';
import type { TrustSyllabusSchoolDto } from '@/api/dto/syllabusProgress';
import { Badge, ButtonLink, ProgressBar } from '@/components/ui';
import { cn } from '@/lib/cn';
import { progressPath } from '../progressUi';
import { weekStart } from './lessonPlanReviewUi';
import styles from '../trustSyllabus.module.css';

function Figure({ label, children, bar }: { label: string; children: ReactNode; bar?: ReactNode }) {
  return (
    <div className={styles.figure}>
      <dt className={styles.figureLabel}>{label}</dt>
      <dd className={styles.figureValue}>
        {children}
        {bar}
      </dd>
    </div>
  );
}

/** One school: the figures a Trustee needs and the way into that school's progress board (read only). */
export function TrustSchoolCard({ school: s }: { school: TrustSyllabusSchoolDto }) {
  const behind = s.behind > 0;
  return (
    <article className={styles.card} aria-labelledby={`trust-syl-${s.schoolId}`}>
      <header className={styles.cardHead}>
        <h2 id={`trust-syl-${s.schoolId}`} className={styles.schoolName}>
          {s.schoolName}
        </h2>
        <div className={styles.badges}>
          <Badge tone="neutral">{s.board}</Badge>
          <Badge tone="accent">{s.yearLabel}</Badge>
        </div>
      </header>
      <dl className={styles.figures}>
        <Figure label="Syllabus covered" bar={<ProgressBar value={s.coveredPercent} max={100} label={`Syllabus covered, ${s.schoolName}`} />}>
          <span className={styles.big}>{`${s.coveredPercent}%`}</span>
        </Figure>
        <Figure label="Planned by now" bar={<ProgressBar value={s.plannedPercent} max={100} label={`Planned by now, ${s.schoolName}`} />}>
          <span className={styles.big}>{`${s.plannedPercent}%`}</span>
        </Figure>
        <Figure label="Behind by 2+ chapters">
          <span className={cn(styles.big, styles.withIcon, behind && styles.danger)}>
            {behind ? <AlertTriangle size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
            {behind ? s.behind : 'None behind'}
          </span>
        </Figure>
        <Figure label="Plans missing">
          <span className={styles.big}>{s.plansMissing}</span>
        </Figure>
        <Figure label="No teacher allotted">
          <span className={styles.big}>{s.noTeacher}</span>
        </Figure>
        <Figure label="Lesson plans this week">
          {s.lessonPlans ? (
            <>
              <span className={styles.big}>{`${s.lessonPlans.submitted} of ${s.lessonPlans.required}`}</span>
              <span className={styles.small}>{`Sent or approved, week of ${weekStart(s.lessonPlans.weekLabel)}.`}</span>
            </>
          ) : (
            <span className={styles.small}>Not asked by this school.</span>
          )}
        </Figure>
      </dl>
      <div className={styles.cardActions}>
        <ButtonLink variant="secondary" to={progressPath(s.schoolId)} aria-label={`Open progress of ${s.schoolName}`}>
          Open progress
        </ButtonLink>
      </div>
    </article>
  );
}
