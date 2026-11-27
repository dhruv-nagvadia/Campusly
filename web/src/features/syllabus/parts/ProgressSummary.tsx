import type { ProgressDetailDto } from '@/api/dto/syllabusProgress';
import { Alert, Card, ProgressBar, TextField } from '@/components/ui';
import { ProgressStatusChip } from './ProgressStatusChip';
import { coveredText, planDay, plural } from './progressUi';
import styles from './progress.module.css';

interface Props {
  detail: ProgressDetailDto;
  /** The date the figures are for; the page's `?asOf` or today. */
  asOf: string;
  onAsOf: (value: string) => void;
  asOfError: string | undefined;
}

/** The figures of one division-subject (R20, R21) and the "show progress as of" date. */
export function ProgressSummary({ detail, asOf, onAsOf, asOfError }: Props) {
  const f = detail.figures;
  const title = `${detail.divisionLabel} ${detail.subjectName}`;
  const earlier = asOf !== detail.today;
  return (
    <Card title="Progress">
      <div className={styles.stack}>
        {f ? (
          <>
            <div className={styles.summaryTop}>
              <ProgressStatusChip status={f.status} label={f.statusLabel} />
              <span className={styles.line}>{coveredText(f)}</span>
            </div>
            <ProgressBar value={f.chaptersDone} max={f.chaptersActive} label={`Chapters covered, ${title}`} tone={f.percent === 100 ? 'success' : 'accent'} />
            <dl className={styles.facts}>
              <div>
                <dt>Planned by {earlier ? planDay(asOf) : 'today'}</dt>
                <dd>
                  {plural(f.plannedByToday, 'chapter')} ({f.plannedPercent}%)
                </dd>
              </div>
              <div>
                <dt>Chapters with dates</dt>
                <dd>
                  {f.datedChapters} of {f.chaptersActive}
                </dd>
              </div>
              <div>
                <dt>{f.stage === 'revision' ? 'Stage' : 'Now teaching'}</dt>
                <dd>{f.stage === 'revision' ? 'Revision: every chapter is done.' : f.nowTeaching ? `Chapter ${f.nowTeaching.number} ${f.nowTeaching.name}` : 'No active chapters left'}</dd>
              </div>
              <div>
                <dt>Last tick</dt>
                <dd>{f.lastTickOn ? planDay(f.lastTickOn) : 'None yet'}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p className={styles.small}>{detail.teacher ? 'There are no figures yet.' : 'No teacher is allotted, so there are no figures. Allot a teacher to start counting progress.'}</p>
        )}
        <div className={styles.asOf}>
          <TextField
            type="date"
            label="Show progress as of"
            value={asOf}
            min={detail.yearStart}
            max={detail.today}
            error={asOfError}
            helper={`Between ${planDay(detail.yearStart)} and today.`}
            onChange={(e) => onAsOf(e.target.value)}
          />
        </div>
        {earlier && <Alert tone="info">Figures as of {planDay(asOf)}. Show today’s figures to tick.</Alert>}
      </div>
    </Card>
  );
}
