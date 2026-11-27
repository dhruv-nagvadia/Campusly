import { useState } from 'react';
import { Link } from 'react-router-dom';
import { isApiError } from '@/api/dto/common';
import { useGetSyllabusPlannerQuery } from '@/api/endpoints/syllabus';
import { Alert, Badge, Button, Select, Skeleton } from '@/components/ui';
import { countsText, editorPath, STATE_LABEL, STATE_TONE } from '../syllabusUi';
import styles from './ClassSyllabusLinks.module.css';

interface ClassChoice {
  /** "classId|stream", the key of a column of the periods table. */
  key: string;
  classId: string;
  stream: string;
  label: string;
}

/**
 * Flow 14c-1, c14: the "Syllabus" link per subject of one class, on the Flow 6 Subjects screen. It reads the planner of that class and opens
 * the syllabus editor (c2). A person the planner refuses (403) sees nothing here.
 */
export function ClassSyllabusLinks({ schoolId, classes }: { schoolId: string; classes: ClassChoice[] }) {
  const [picked, setPicked] = useState('');
  const current = classes.find((c) => c.key === picked) ?? classes[0];
  const { data, isLoading, error, refetch } = useGetSyllabusPlannerQuery({ schoolId, classId: current?.classId ?? '' }, { skip: !current });

  if (!current) return null;
  if (isApiError(error) && (error.status === 403 || error.status === 404) && !data) return null;

  const cls = data?.classes.find((c) => c.classId === current.classId);
  const subjects = (cls?.subjects ?? []).filter((s) => s.stream === current.stream);

  return (
    <section className={styles.section} aria-labelledby="syllabus-links">
      <h3 id="syllabus-links" className={styles.title}>
        Syllabus of one class
      </h3>
      <p className={styles.small}>Open the syllabus of a subject, or start it. The syllabus lists the units, chapters and topics that teachers follow.</p>
      <Select label="Class" value={current.key} onChange={(e) => setPicked(e.target.value)} options={classes.map((c) => ({ value: c.key, label: c.label }))} />
      {isLoading ? (
        <Skeleton lines={3} />
      ) : error && !data ? (
        <Alert
          tone="danger"
          action={
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          We could not load the syllabus list.
        </Alert>
      ) : subjects.length === 0 ? (
        <p className={styles.small}>No subject of this class has a syllabus place yet.</p>
      ) : (
        <ul className={styles.list}>
          {subjects.map((s) => (
            <li key={`${s.subjectId}|${s.stream}`} className={styles.row}>
              <span className={styles.text}>
                <span className={styles.name}>{s.subjectName}</span>
                <span className={styles.small}>{s.status === 'none' ? 'Nothing started.' : countsText(s.counts)}</span>
              </span>
              <span className={styles.end}>
                <Badge tone={STATE_TONE[s.status]}>{STATE_LABEL[s.status]}</Badge>
                {s.can.open || s.can.start ? (
                  <Link className={styles.link} to={editorPath(schoolId, current.classId, s.subjectId, s.stream)} aria-label={`${s.status === 'none' ? 'Start' : 'Open'} the syllabus of ${s.subjectName}`}>
                    {s.status === 'none' ? 'Start syllabus' : 'Open syllabus'}
                  </Link>
                ) : (
                  <span className={styles.small}>{s.readOnlyReason ?? 'Not available.'}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
