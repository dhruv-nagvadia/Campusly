import { AlertTriangle, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PlannerClassDto, PlannerDivisionDto, PlannerSubjectDto } from '@/api/dto/syllabus';
import { Badge, Button, ButtonLink, Card } from '@/components/ui';
import { cn } from '@/lib/cn';
import { countsText, datesPath, editorPath, sourceText, STATE_LABEL, STATE_TONE, subjectTitle } from '../syllabusUi';
import styles from '../planner.module.css';

interface Props {
  schoolId: string;
  cls: PlannerClassDto;
  subjects: PlannerSubjectDto[];
  onStart: (cls: PlannerClassDto, subject: PlannerSubjectDto) => void;
}

/** One class of the planner: a row per subject with its status, counts, source, divisions and the Open or Start button. */
export function PlannerClassCard({ schoolId, cls, subjects, onStart }: Props) {
  return (
    <Card title={`${cls.classLabel} · ${cls.board}`} padded={false} aria-label={`${cls.classLabel} subjects`}>
      <ul className={styles.rows}>
        {subjects.map((s) => (
          <SubjectRow key={`${s.subjectId}|${s.stream}`} schoolId={schoolId} cls={cls} subject={s} onStart={onStart} />
        ))}
      </ul>
    </Card>
  );
}

function SubjectRow({ schoolId, cls, subject: s, onStart }: { schoolId: string; cls: PlannerClassDto; subject: PlannerSubjectDto; onStart: Props['onStart'] }) {
  const open = editorPath(schoolId, cls.classId, s.subjectId, s.stream);
  const title = subjectTitle(s);
  const source = sourceText(s.source, s.sourceName);
  return (
    <li className={styles.row}>
      <div className={styles.cell}>
        <span className={styles.subjectLine}>
          <span className={styles.subjectName}>{title}</span>
          <Badge tone={STATE_TONE[s.status]}>{STATE_LABEL[s.status]}</Badge>
        </span>
      </div>
      <div className={styles.cell}>
        {s.status === 'none' ? (
          <span className={styles.muted}>Nothing started.</span>
        ) : (
          <>
            <span>{countsText(s.counts)}</span>
            {source && <span className={styles.small}>{source}</span>}
          </>
        )}
      </div>
      <div className={styles.cell}>
        {s.status === 'published' ? (
          s.divisions.length === 0 ? (
            <span className={styles.small}>This class has no division yet.</span>
          ) : (
            <ul className={styles.divisions} aria-label={`Divisions, ${title}`}>
              {s.divisions.map((d) => (
                <li key={d.divisionId}>
                  <DivisionChip schoolId={schoolId} subjectId={s.subjectId} subjectName={title} division={d} />
                </li>
              ))}
            </ul>
          )
        ) : s.status === 'draft' ? (
          <span className={styles.small}>Teachers see this after you publish.</span>
        ) : null}
      </div>
      <div className={styles.actions}>
        {s.status === 'none' ? (
          <Button size="sm" variant="secondary" disabled={!s.can.start} onClick={() => onStart(cls, s)} aria-label={`Start the syllabus of ${cls.classLabel} ${title}`}>
            Start
          </Button>
        ) : s.can.open ? (
          <ButtonLink size="sm" variant="secondary" to={open} aria-label={`Open the syllabus of ${cls.classLabel} ${title}`}>
            Open
          </ButtonLink>
        ) : (
          <Button size="sm" variant="secondary" disabled aria-label={`Open the syllabus of ${cls.classLabel} ${title}`}>
            Open
          </Button>
        )}
        {(s.status === 'none' ? !s.can.start : !s.can.open) && s.readOnlyReason && <p className={styles.small}>{s.readOnlyReason}</p>}
      </div>
    </li>
  );
}

function DivisionChip({ schoolId, subjectId, subjectName, division: d }: { schoolId: string; subjectId: string; subjectName: string; division: PlannerDivisionDto }) {
  return (
    <Link to={datesPath(schoolId, d.divisionId, subjectId)} className={styles.division} aria-label={`Planned dates of ${d.label} ${subjectName}`}>
      <span className={styles.divisionName}>{d.label}</span>
      {d.teacherName ? (
        <span className={styles.divisionLine}>{d.teacherName}</span>
      ) : (
        <span className={cn(styles.divisionLine, styles.warn)}>
          <AlertTriangle size={14} aria-hidden="true" />
          No teacher allotted
        </span>
      )}
      <span className={styles.divisionLine}>
        {d.locked && <Lock size={14} aria-hidden="true" />}
        {d.planState === 'planned' ? 'Dates set' : d.planState === 'no_plan' ? 'No dates yet' : 'Not published'}
        {d.locked && ', locked'}
      </span>
    </Link>
  );
}
