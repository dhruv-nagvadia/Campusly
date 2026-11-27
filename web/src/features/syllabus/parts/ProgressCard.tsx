import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import type { MineCardDto, ProgressTopicDto } from '@/api/dto/syllabusProgress';
import { useGetProgressDetailQuery } from '@/api/endpoints/syllabusProgress';
import { Alert, Badge, Button, ButtonLink, Card, ProgressBar } from '@/components/ui';
import { ProgressStatusChip } from './ProgressStatusChip';
import { ProgressTopicList } from './ProgressTopicList';
import { TickOptions } from './TickOptions';
import { TickUndoModal, type UndoTarget } from './TickUndoModal';
import { coveredText, dateProblem, detailPath, plannedByText, plannedText, planDay, tickRange, type DetailFrom } from './progressUi';
import { useTickCalls, type TickChoice } from './tickCalls';
import styles from './progress.module.css';

interface Props {
  schoolId: string;
  card: MineCardDto;
  today: string;
  backDateDays: number;
  /** Where the "All chapters" page sends the person back to. */
  from: DetailFrom;
}

/** One division-subject of the teacher (C7): progress, the chapter being taught, and ticking. Read only on the "My class" tab. */
export function ProgressCard({ schoolId, card, today, backDateDays, from }: Props) {
  const scope = { schoolId, divisionId: card.divisionId, subjectId: card.subjectId };
  const current = card.current;
  const title = `${card.divisionLabel} ${card.subjectName}${card.streamLabel ? ` (${card.streamLabel})` : ''}`;
  const published = card.syllabusState === 'published';
  const ticking = card.can.tick && current !== null;

  const detail = useGetProgressDetailQuery({ schoolId, divisionId: card.divisionId, subjectId: card.subjectId }, { skip: !ticking });
  const calls = useTickCalls(scope);
  const [choice, setChoice] = useState<TickChoice>({ date: today, bySub: false });
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [undo, setUndo] = useState<UndoTarget | null>(null);

  const range = tickRange(today, detail.data?.limits.backDateDays ?? backDateDays, detail.data?.yearStart);
  const badDate = dateProblem(choice.date, range);
  const substituteDays = detail.data?.substituteDays ?? [];
  const subToday = substituteDays.find((d) => d.date === choice.date);
  const chapterName = current ? `Chapter ${current.number} ${current.name}` : '';
  const f = card.figures;

  const after = (ok: boolean) => {
    if (ok) {
      setChoice({ date: today, bySub: false });
      setOptionsOpen(false);
    }
  };
  const tickTopic = async (t: ProgressTopicDto) => {
    if (current) after(await calls.tick(current.chapterId, t.topicId, choice, today));
  };
  const tickChapter = async () => {
    if (current) after(await calls.tick(current.chapterId, null, choice, today));
  };
  const askUndo = (t: ProgressTopicDto) => {
    if (current) setUndo({ chapterId: current.chapterId, chapterName, topicId: t.topicId, topicName: t.name, needsReason: t.undoNeedsReason });
  };

  const optionsText = `Saved for ${choice.date === today ? `today (${planDay(today)})` : planDay(choice.date)}${choice.bySub ? '. Taught by a substitute' : ''}${subToday && !choice.bySub ? `. A substitute covered this class${choice.date === today ? ' today' : ''}` : ''}.`;
  const dateShown = calls.dateError ?? badDate;

  return (
    <Card className={styles.card}>
      <div className={styles.cardBody}>
        <div className={styles.head}>
          <div className={styles.headText}>
            <strong className={styles.title}>{title}</strong>
            <span className={styles.muted}>{card.classLabel}</span>
          </div>
          {f && <ProgressStatusChip status={f.status} label={f.statusLabel} />}
        </div>

        {!published && <p className={styles.small}>The syllabus is not published yet. It appears here when the Coordinator publishes it.</p>}
        {published && !card.teacher && <p className={styles.small}>No teacher allotted.</p>}

        {f && (
          <div className={styles.stackSm}>
            <ProgressBar value={f.chaptersDone} max={f.chaptersActive} label={`Chapters covered, ${title}`} tone={f.percent === 100 ? 'success' : 'accent'} />
            <p className={styles.line}>{coveredText(f)}</p>
            <p className={styles.small}>{plannedByText(f)}</p>
          </div>
        )}

        {f && f.stage === 'revision' && <Alert tone="success">Revision: every chapter is done.</Alert>}
        {f && f.stage === 'no_chapters' && <p className={styles.small}>This syllabus has no active chapters left.</p>}

        {current && (
          <section className={styles.now} aria-label={`Now teaching, ${title}`}>
            <div className={styles.nowHead}>
              <strong className={styles.nowTitle}>Now: {chapterName}</strong>
              {current.overdue && (
                <Badge tone="warning">
                  <AlertTriangle size={12} aria-hidden="true" /> Overdue
                </Badge>
              )}
            </div>
            <p className={styles.small}>
              {current.unitName}. {plannedText(current.plannedStart, current.plannedEnd)}.
            </p>

            {calls.error && <Alert tone="danger">{calls.error}</Alert>}

            {current.topics.length > 0 ? (
              <ProgressTopicList
                chapterId={current.chapterId}
                chapterName={chapterName}
                topics={current.topics}
                canTick={ticking}
                disabled={calls.busy || !!badDate}
                busyKey={calls.busyKey}
                label={`Topics of ${chapterName}`}
                onTick={(t) => void tickTopic(t)}
                onUndo={askUndo}
              />
            ) : (
              ticking && <p className={styles.small}>This chapter has no topics. Mark the whole chapter when it is done.</p>
            )}

            {ticking && (
              <>
                <div className={styles.doneRow}>
                  <Button className={styles.touchBtn} loading={calls.busyKey === `${current.chapterId}:`} disabled={calls.busy || !!badDate} onClick={() => void tickChapter()}>
                    Mark chapter done<span className="sr-only">: {chapterName}</span>
                  </Button>
                  {current.topics.length > 0 && <span className={styles.small}>Ticks every topic that is not ticked yet.</span>}
                </div>
                <div className={styles.optionsLine}>
                  <span className={styles.small}>{optionsText}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className={styles.touchBtn}
                    aria-expanded={optionsOpen || !!dateShown}
                    iconRight={optionsOpen || dateShown ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                    onClick={() => setOptionsOpen((v) => !v)}
                  >
                    Date and note<span className="sr-only"> for {title}</span>
                  </Button>
                </div>
                {(optionsOpen || !!dateShown) && (
                  <TickOptions
                    choice={choice}
                    onChange={(p) => {
                      calls.clearError();
                      setChoice((c) => ({ ...c, ...p }));
                    }}
                    range={range}
                    backDateDays={detail.data?.limits.backDateDays ?? backDateDays}
                    substituteDays={substituteDays}
                    disabled={calls.busy}
                    error={dateShown}
                  />
                )}
              </>
            )}
          </section>
        )}

        {published && !card.can.tick && card.readOnlyReason &&<p className={styles.small}>{card.readOnlyReason}</p>}
      </div>

      {published && (
        <div className={styles.cardFoot}>
          <ButtonLink to={detailPath(schoolId, card.divisionId, card.subjectId, from)} variant="secondary" className={styles.touchBtn}>
            All chapters<span className="sr-only"> of {title}</span>
          </ButtonLink>
        </div>
      )}

      <TickUndoModal scope={scope} target={undo} onClose={() => setUndo(null)} />
    </Card>
  );
}
