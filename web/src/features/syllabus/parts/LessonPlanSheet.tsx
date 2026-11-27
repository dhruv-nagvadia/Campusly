import type { LessonPlanDetailDto } from '@/api/dto/lessonPlans';
import { NO_CLASS_REASON_LABEL, WEEK_STATE_LABEL } from '../lessonPlanUi';
import { shortStamp } from './LessonPlanRows';
import styles from '../lessonPlanReview.module.css';

/** The A4 lesson plan sheet of one plan: school, teacher and week, number, status, version, reviewer, remark and every block. Hidden on screen; the only thing printed. */
export function LessonPlanSheet({ detail: d, schoolName }: { detail: LessonPlanDetailDto; schoolName: string }) {
  const week = d.weekLabel.replace(/^Week of /, '');
  return (
    <section className={styles.sheet} aria-hidden="true">
      <header className={styles.sheetHead}>
        <span>{schoolName}</span>
        <h1 className={styles.sheetTitle}>{`Lesson plan: ${d.teacher.name}, week of ${week}`}</h1>
        <span>{`${d.number}. ${WEEK_STATE_LABEL[d.state]}${d.plan.version !== null ? `, version ${d.plan.version}` : ''}${d.plan.late ? ', sent late' : ''}.`}</span>
        {d.plan.reviewedBy && d.plan.reviewedAt !== null && <span>{`Decided by ${d.plan.reviewedBy}${d.plan.reviewerRole ? ` (${d.plan.reviewerRole})` : ''}, ${shortStamp(d.plan.reviewedAt)}.`}</span>}
        {d.plan.remark && <span>{`Remark: ${d.plan.remark}`}</span>}
      </header>
      {d.lines.map((l) => (
        <div key={l.key} className={styles.sheetBlock}>
          <strong>{`${l.divisionLabel} ${l.subjectName}${l.streamLabel ? ` (${l.streamLabel})` : ''}, ${l.periods} ${l.periods === 1 ? 'period' : 'periods'}`}</strong>
          {l.noClass ? (
            <span>{`No class this week${l.noClassReason ? `: ${NO_CLASS_REASON_LABEL[l.noClassReason]}` : ''}`}</span>
          ) : (
            <>
              {l.chapterName && <span>{`Chapter: ${l.chapterNumber !== null ? `${l.chapterNumber} ` : ''}${l.chapterName}`}</span>}
              <span>{`Topic: ${l.topic}`}</span>
              <span>{`Method: ${l.method}`}</span>
              {l.activity && <span>{`Activity or aid: ${l.activity}`}</span>}
              {l.homework && <span>{`Homework planned: ${l.homework}`}</span>}
            </>
          )}
        </div>
      ))}
    </section>
  );
}
