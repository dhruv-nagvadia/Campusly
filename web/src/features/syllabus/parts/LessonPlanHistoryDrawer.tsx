import { useState } from 'react';
import type { LessonPlanAction, LessonPlanHistoryRowDto, LessonPlanLineDto } from '@/api/dto/lessonPlans';
import { Button, Drawer } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { NO_CLASS_REASON_LABEL } from '../lessonPlanUi';
import styles from '../lessonPlan.module.css';

const ACTION: Record<LessonPlanAction, string> = { submitted: 'Sent', edited: 'Edited', returned: 'Returned', approved: 'Approved', reopened: 'Reopened' };

/** "Version 2: Edited by Isha Menon (Teacher)" or, for a decision, "Returned by Anjali Mehta (Coordinator)". */
const historyTitle =(r: LessonPlanHistoryRowDto): string =>
  `${r.version !== null ? `Version ${r.version}: ` : ''}${ACTION[r.action]} by ${r.by}${r.byRole ? ` (${r.byRole})` : ''}`;

function VersionLines({ lines }: { lines: LessonPlanLineDto[] }) {
  return (
    <ul className={styles.versionLines} aria-label="Lines of this version">
      {lines.map((l) => (
        <li key={l.key} className={styles.versionLine}>
          <strong>
            {l.divisionLabel} {l.subjectName}
          </strong>
          {l.noClass ? (
            <p className={styles.small}>No class this week{l.noClassReason ? `: ${NO_CLASS_REASON_LABEL[l.noClassReason]}` : ''}.</p>
          ) : (
            <dl className={styles.versionFacts}>
              <dt>Chapter</dt>
              <dd>{l.chapterName ? `Chapter ${l.chapterNumber ?? ''}. ${l.chapterName}` : 'No chapter chosen'}</dd>
              <dt>Topic</dt>
              <dd>{l.topic || 'Not written'}</dd>
              <dt>Teaching method</dt>
              <dd>{l.method || 'Not written'}</dd>
              {l.activity && (
                <>
                  <dt>Activity or teaching aid</dt>
                  <dd>{l.activity}</dd>
                </>
              )}
              {l.homework && (
                <>
                  <dt>Homework planned</dt>
                  <dd>{l.homework}</dd>
                </>
              )}
            </dl>
          )}
        </li>
      ))}
    </ul>
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  history: LessonPlanHistoryRowDto[];
}

/** Versions and decisions, newest first, each with a read-only View of the lines of that version. */
export function LessonPlanHistoryDrawer({ open, onClose, history }: Props) {
  const [shown, setShown] = useState<string | null>(null);
  return (
    <Drawer open={open} onClose={onClose} title="Versions" subtitle="Every version you sent and every decision, newest first." size="lg">
      <ul className={styles.history} aria-label="Versions and decisions">
        {history.map((r) => (
          <li key={r.id} className={styles.historyRow}>
            <div className={styles.historyHead}>
              <div className={styles.historyText}>
                <strong>{historyTitle(r)}</strong>
                <span className={styles.small}>{formatDateTime(r.at)}</span>
              </div>
              {r.lines.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  className={styles.touchBtn}
                  aria-expanded={shown === r.id}
                  onClick={() => setShown(shown === r.id ? null : r.id)}
                >
                  {shown === r.id ? 'Hide' : 'View'}
                  <span className="sr-only"> {r.version !== null ? `version ${r.version}` : ACTION[r.action]}</span>
                </Button>
              )}
            </div>
            {r.remark && <blockquote className={styles.remark}>{r.remark}</blockquote>}
            {shown === r.id && r.lines.length > 0 && <VersionLines lines={r.lines} />}
          </li>
        ))}
        {history.length === 0 && <li className={styles.small}>Nothing yet. A version is saved each time you send the plan.</li>}
      </ul>
    </Drawer>
  );
}
