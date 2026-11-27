import { ArrowDown, ArrowUp, CheckCircle2, Minus } from 'lucide-react';
import { useState } from 'react';
import { baseApi } from '@/api/baseApi';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ResultRecheckFamilyDto, ResultSubjectRowDto, ResultTrendDto, ResultViewDto } from '@/api/dto/results';
import { useAcknowledgeParentResultMutation, useRaiseParentRecheckMutation } from '@/api/endpoints/results';
import { useAppDispatch } from '@/app/hooks';
import { Alert, Badge, Button, Modal, TextArea, useToast } from '@/components/ui';
import { markText } from '@/domain/examGrading';
import { RECHECK_REASON_MAX, RECHECK_REASON_MIN, RESULT_RANK_NOTE, RESULTS_TEXTS } from '@/domain/results';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { newKey } from '../resultsUi';
import styles from '../resultView.module.css';

export type ResultViewer = 'parent' | 'student' | 'preview';

interface Props {
  data: ResultViewDto;
  /** `parent`: acknowledge and re-check are drawn from `data`. `student`: read only. `preview` (c2): the parent's screen with every write left out. */
  viewer: ResultViewer;
  /** The parent page passes the chosen child so the writes carry `childId`. */
  childId?: string;
}

const STUDENT_RECHECK = 'Your parents can ask for a re-check.';
const ASK = 'Ask for a re-check';

const n = (v: number): string => markText(v);

function marksCell(s: ResultSubjectRowDto): string {
  if (s.marks === null) return '–';
  return s.max !== null ? `${n(s.marks)} / ${n(s.max)}` : n(s.marks);
}

/** The people at the bottom of a result: who asked and who answered, newest first. */
function Requests({ list }: { list: ResultRecheckFamilyDto[] }) {
  if (list.length === 0) return null;
  return (
    <ul className={styles.requests} aria-label="Re-check requests">
      {list.map((r) => (
        <li key={r.id} className={styles.request}>
          <p className={styles.small}>{`Re-check asked on ${formatDate(r.raisedAt)} by ${r.raisedByName}`}</p>
          <p className={styles.body}>{r.reason}</p>
          {r.status === 'answered' ? (
            <>
              <p className={styles.small}>{RESULTS_TEXTS.recheckAnswered(r.answeredByName ?? 'the teacher', r.answeredAt ? formatDate(r.answeredAt) : '')}</p>
              {r.reply && <p className={styles.reply}>{r.reply}</p>}
            </>
          ) : (
            <p className={styles.small}>{RESULTS_TEXTS.recheckOpenLine}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** What sits under a subject: the open and answered requests, the reason the button is not there, and the button. */
function RecheckBlock({ s, live, onAsk }: { s: ResultSubjectRowDto; live: boolean; onAsk: (s: ResultSubjectRowDto) => void }) {
  const r = s.recheck;
  if (r.requests.length === 0 && !r.canAsk && !r.reason) return null;
  return (
    <div className={styles.recheck}>
      <Requests list={r.requests} />
      {r.reason && <p className={styles.small}>{r.reason}</p>}
      {live && r.canAsk && (
        <div>
          <Button variant="secondary" size="sm" onClick={() => onAsk(s)} aria-label={`${ASK} for ${s.subjectName}`}>
            {ASK}
          </Button>
        </div>
      )}
    </div>
  );
}

function hasExtras(s: ResultSubjectRowDto): boolean {
  return s.recheck.requests.length > 0 || s.recheck.canAsk || !!s.recheck.reason;
}

function SubjectTexts({ s }: { s: ResultSubjectRowDto }) {
  return (
    <>
      {s.remark && (
        <p className={styles.remark}>
          {s.remark}
          {s.remarkCorrected && <> <Badge tone="info">{RESULTS_TEXTS.remarkCorrected}</Badge></>}
        </p>
      )}
      {s.graceText && <p className={styles.remark}>{s.graceText}</p>}
      {s.correctedText && (
        <p className={styles.remark}>
          <Badge tone="info">{s.correctedText}</Badge>
        </p>
      )}
    </>
  );
}

function SubjectTable({ data, live, onAsk }: { data: ResultViewDto; live: boolean; onAsk: (s: ResultSubjectRowDto) => void }) {
  const c = data.columns;
  const figCols = [c.marks, c.percent, c.grade].filter(Boolean).length;
  const cols = 1 + figCols + (c.classAverage ? 1 : 0) + (c.highest ? 1 : 0);
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption className="sr-only">Subject results</caption>
        <thead>
          <tr>
            <th scope="col">Subject</th>
            {c.marks && <th scope="col" className={styles.num}>Marks</th>}
            {c.percent && <th scope="col" className={styles.num}>Percent</th>}
            {c.grade && <th scope="col" className={styles.num}>Grade</th>}
            {c.classAverage && <th scope="col" className={styles.num}>Class average</th>}
            {c.highest && <th scope="col" className={styles.num}>Highest</th>}
          </tr>
        </thead>
        {data.subjects.map((s) => (
          <tbody key={s.subjectId}>
            <tr>
              <th scope="row">
                <div className={styles.subjectCell}>
                  <span className={styles.subjectName}>{s.subjectName}</span>
                  <SubjectTexts s={s} />
                </div>
              </th>
              {s.codeText ? (
                <>
                  {figCols > 0 && (
                    <td colSpan={figCols} className={styles.num}>
                      <span className={styles.codeText}>{s.codeText}</span>
                    </td>
                  )}
                </>
              ) : (
                <>
                  {c.marks && <td className={styles.num}>{marksCell(s)}</td>}
                  {c.percent && <td className={styles.num}>{s.percent === null ? '–' : `${n(s.percent)}%`}</td>}
                  {c.grade && <td className={styles.num}>{s.grade ?? '–'}</td>}
                </>
              )}
              {c.classAverage && <td className={styles.num}>{s.classAverage === null ? '–' : n(s.classAverage)}</td>}
              {c.highest && <td className={styles.num}>{s.classHighest === null ? '–' : n(s.classHighest)}</td>}
            </tr>
            {hasExtras(s) && (
              <tr className={styles.extraRow}>
                <td colSpan={cols}>
                  <RecheckBlock s={s} live={live} onAsk={onAsk} />
                </td>
              </tr>
            )}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function SubjectCards({ data, live, onAsk }: { data: ResultViewDto; live: boolean; onAsk: (s: ResultSubjectRowDto) => void }) {
  const c = data.columns;
  return (
    <ul className={styles.cards} aria-label="Subject results">
      {data.subjects.map((s) => (
        <li key={s.subjectId} className={styles.subCard}>
          <div className={styles.subHead}>
            <strong>{s.subjectName}</strong>
            {s.codeText && <span className={styles.codeText}>{s.codeText}</span>}
          </div>
          {!s.codeText && (c.marks || c.percent || c.grade) && (
            <dl className={styles.figs}>
              {c.marks && (
                <div>
                  <dt>Marks</dt>
                  <dd>{marksCell(s)}</dd>
                </div>
              )}
              {c.percent && (
                <div>
                  <dt>Percent</dt>
                  <dd>{s.percent === null ? '–' : `${n(s.percent)}%`}</dd>
                </div>
              )}
              {c.grade && (
                <div>
                  <dt>Grade</dt>
                  <dd>{s.grade ?? '–'}</dd>
                </div>
              )}
              {c.classAverage && (
                <div>
                  <dt>Class average</dt>
                  <dd>{s.classAverage === null ? '–' : n(s.classAverage)}</dd>
                </div>
              )}
              {c.highest && (
                <div>
                  <dt>Highest</dt>
                  <dd>{s.classHighest === null ? '–' : n(s.classHighest)}</dd>
                </div>
              )}
            </dl>
          )}
          <SubjectTexts s={s} />
          <RecheckBlock s={s} live={live} onAsk={onAsk} />
        </li>
      ))}
    </ul>
  );
}

function Arrow({ arrow, prev }: { arrow: 'up' | 'down' | 'same' | null; prev: string | null }) {
  if (!arrow) return null;
  const text = arrow === 'up' ? `Up from ${prev ?? 'before'}` : arrow === 'down' ? `Down from ${prev ?? 'before'}` : `Same as ${prev ?? 'before'}`;
  const Icon = arrow === 'up' ? ArrowUp : arrow === 'down' ? ArrowDown : Minus;
  return (
    <span className={cn(styles.iconWord, arrow === 'up' ? styles.arrowUp : arrow === 'down' ? styles.arrowDown : styles.arrowSame)}>
      <Icon size={16} aria-hidden="true" />
      <span className="sr-only">{text}</span>
    </span>
  );
}

/** "PT1 72% then HY 78%" with an arrow for the last two points. */
function Progress({ trend }: { trend: ResultTrendDto }) {
  const subjects = trend.subjects.filter((s) => s.points.length > 0);
  const overall = trend.overall;
  if (trend.exams.length === 0 || (subjects.length === 0 && overall.length === 0)) return null;
  const line = (points: { shortName: string; text: string }[]) => points.map((p) => `${p.shortName} ${p.text}`).join(' then ');
  const overallArrow = (() => {
    const have = overall.filter((p) => p.percent !== null);
    if (have.length < 2) return null;
    const a = have[have.length - 2]?.percent ?? 0;
    const b = have[have.length - 1]?.percent ?? 0;
    return b > a ? 'up' : b < a ? 'down' : 'same';
  })();
  return (
    <section className={styles.stack} aria-labelledby="result-progress">
      <h3 id="result-progress" className={styles.sectionTitle}>
        {RESULTS_TEXTS.progressTitle}
      </h3>
      {trend.exams.length === 1 && <p className={styles.small}>{RESULTS_TEXTS.trendOne}</p>}
      <ul className={styles.progressList} aria-label={RESULTS_TEXTS.progressTitle}>
        {overall.length > 0 && (
          <li className={styles.progressItem}>
            <span className={styles.strong}>Overall</span>
            <span className={styles.progressValues}>
              {line(overall)}
              <Arrow arrow={overallArrow} prev={overall.length >= 2 ? (overall[overall.length - 2]?.text ?? null) : null} />
            </span>
          </li>
        )}
        {subjects.map((s) => (
          <li key={s.subjectId} className={styles.progressItem}>
            <span className={styles.strong}>{s.subjectName}</span>
            <span className={styles.progressValues}>
              {line(s.points)}
              <Arrow arrow={s.arrow} prev={s.points.length >= 2 ? (s.points[s.points.length - 2]?.text ?? null) : null} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The "Acknowledge" block: the button for a guardian, the line "Acknowledged by ..." for everyone, the student's sentence. No undo. */
function AckBlock({ data, live, childId }: { data: ResultViewDto; live: boolean; childId: string }) {
  const toast = useToast();
  const [acknowledge, { isLoading }] = useAcknowledgeParentResultMutation();
  const [failure, setFailure] = useState<string | null>(null);
  const [key] = useState(() => newKey());
  const a = data.acknowledgement;

  const press = async () => {
    setFailure(null);
    try {
      const res = await acknowledge({ publicationId: data.publicationId, body: { childId, clientRequestId: key } }).unwrap();
      toast(res.alreadyBy ? res.message || RESULTS_TEXTS.alreadyAcknowledged(res.alreadyBy, formatDate(res.acknowledgement.at ?? Date.now())) : RESULTS_TEXTS.acknowledged);
    } catch (e) {
      setFailure(errorMessage(e));
    }
  };

  if (a.acknowledged) {
    return (
      <section className={cn(styles.ack, styles.ackDone)} aria-label="Acknowledgement">
        <p className={cn(styles.body, styles.iconWord)}>
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{a.text ?? RESULTS_TEXTS.acknowledgedBy(a.byName ?? 'a guardian', a.at ? formatDate(a.at) : '')}</span>
        </p>
      </section>
    );
  }
  if (live && a.canAcknowledge) {
    return (
      <section className={cn(styles.ack, styles.ackLive)} aria-label="Acknowledgement">
        <p className={styles.body}>
          <span className={styles.strong}>I have seen this result.</span> {RESULTS_TEXTS.acknowledgeHint}
        </p>
        {failure && <Alert tone="danger">{failure}</Alert>}
        <div className={styles.ackActions}>
          <Button onClick={() => void press()} loading={isLoading}>
            Acknowledge
          </Button>
        </div>
      </section>
    );
  }
  if (a.reason) {
    return (
      <section className={styles.ack} aria-label="Acknowledgement">
        <p className={styles.body}>{a.reason}</p>
      </section>
    );
  }
  return null;
}

/** The window line of the whole result: until when, closed, or off, and what a re-check is. */
function WindowLine({ data, viewer }: { data: ResultViewDto; viewer: ResultViewer }) {
  const w = data.recheck;
  const text = viewer === 'student' && w.state === 'open' ? STUDENT_RECHECK : w.text;
  return (
    <section className={styles.stack} aria-label="Re-check">
      <p className={styles.body}>{text}</p>
      {w.state !== 'off' && <p className={styles.small}>{w.what}</p>}
    </section>
  );
}

const CLOSED_CODES = ['WINDOW_CLOSED', 'RECHECK_OFF', 'RECHECK_OPEN', 'NOT_IN_RESULT', 'NOT_PUBLISHED'];

/** The small dialog: one subject, a reason of 3 to 300 characters. A closed window or an open request is told in the dialog and the result reloads behind it. */
function AskRecheck({ publicationId, childId, target, onClose }: { publicationId: string; childId: string; target: ResultSubjectRowDto; onClose: () => void }) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const [raise, { isLoading }] = useRaiseParentRecheckMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [key] = useState(() => newKey());

  const send = async () => {
    const text = reason.trim();
    setNotice(null);
    if (text.length < RECHECK_REASON_MIN || text.length > RECHECK_REASON_MAX) {
      setError(`Write what should be checked, ${RECHECK_REASON_MIN} to ${RECHECK_REASON_MAX} characters.`);
      return;
    }
    setError(null);
    try {
      const res = await raise({ publicationId, body: { childId, subjectId: target.subjectId, reason: text, clientRequestId: key } }).unwrap();
      toast(res.message || RESULTS_TEXTS.recheckSent);
      onClose();
    } catch (e) {
      if (isApiError(e) && e.data.fields?.reason) setError(e.data.fields.reason);
      else {
        setNotice(errorMessage(e));
        if (isApiError(e) && CLOSED_CODES.includes(e.data.code)) dispatch(baseApi.util.invalidateTags(['ResultsParent']));
      }
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`${ASK}: ${target.subjectName}`}
      locked={isLoading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void send()} loading={isLoading}>
            Send request
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {notice && <Alert tone="danger">{notice}</Alert>}
        <TextArea
          label={`What should be checked in ${target.subjectName}`}
          helper={RESULTS_TEXTS.recheckReasonHint}
          value={reason}
          maxLength={RECHECK_REASON_MAX}
          rows={4}
          error={error ?? undefined}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(null);
          }}
          disabled={isLoading}
        />
        <p className={styles.counter} aria-live="polite">{`${reason.length} of ${RECHECK_REASON_MAX} characters`}</p>
        <p className={styles.small}>{RESULTS_TEXTS.recheckWhat}</p>
      </div>
    </Modal>
  );
}

/**
 * Flow 15c-1: the one result component of c2 (preview), c9 (parent) and c10 (student): header, overall figure, the subject table (tablet and up) or cards (phone)
 * with only the columns of `data.columns`, remarks, "Progress this year", the acknowledgement block and the re-check forms and replies, the withdrawn message and
 * "Corrected on". A hidden value is `null` and has no column. Writes are live only for the parent and only where the server's flags say so.
 */
export function ResultView({ data, viewer, childId }: Props) {
  const live = viewer === 'parent';
  const who = childId ?? data.child.studentId;
  const [asking, setAsking] = useState<ResultSubjectRowDto | null>(null);
  const published = data.publishedAt > 0 ? `Published ${formatDate(data.publishedAt)}` : null;

  const head = (
    <header className={styles.head}>
      <div className={styles.headTop}>
        <h2 className={styles.examName}>{data.examName}</h2>
        <div className={styles.tags}>
          {data.isNew && viewer !== 'preview' && <Badge tone="accent">{RESULTS_TEXTS.newResult}</Badge>}
          {viewer === 'preview' && <Badge tone="warning">Preview, not published</Badge>}
          {data.correctedText && <Badge tone="info">{data.correctedText}</Badge>}
        </div>
      </div>
      <p className={styles.small}>{[data.child.name, data.classLabel, data.divisionLabel, data.child.roll !== null ? `Roll ${data.child.roll}` : null].filter(Boolean).join(', ')}</p>
      <p className={styles.small}>{[data.termName, published, data.version > 1 ? `Version ${data.version}` : null].filter(Boolean).join('. ')}</p>
    </header>
  );

  if (data.state === 'withdrawn') {
    return (
      <div className={styles.view}>
        {head}
        <Alert tone="warning">{data.message ?? RESULTS_TEXTS.withdrawnFamily}</Alert>
      </div>
    );
  }

  const o = data.overall;
  const c = data.columns;
  const tiles: { label: string; value: string }[] = [];
  if (c.percent && o.percent !== null) tiles.push({ label: 'Overall percent', value: `${n(o.percent)}%` });
  if (c.grade && o.grade !== null) tiles.push({ label: 'Overall grade', value: o.grade });
  if (c.rank && o.rank !== null) tiles.push({ label: 'Rank in class', value: o.rankOf !== null ? `${o.rank} of ${o.rankOf}` : String(o.rank) });

  return (
    <div className={styles.view}>
      {head}
      {tiles.length > 0 && (
        <dl className={styles.tiles} aria-label="Overall result">
          {tiles.map((t) => (
            <div key={t.label} className={styles.tile}>
              <dt>{t.label}</dt>
              <dd>{t.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {c.rank && o.rank !== null && viewer === 'preview' && <p className={styles.small}>{RESULT_RANK_NOTE}</p>}
      <SubjectTable data={data} live={live} onAsk={setAsking} />
      <SubjectCards data={data} live={live} onAsk={setAsking} />
      <Progress trend={data.trend} />
      {viewer !== 'preview' && <WindowLine data={data} viewer={viewer} />}
      {viewer !== 'preview' && <AckBlock data={data} live={live} childId={who} />}
      {asking && <AskRecheck publicationId={data.publicationId} childId={who} target={asking} onClose={() => setAsking(null)} />}
    </div>
  );
}
