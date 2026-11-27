import { BellRing, Play } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { CheckLessonPlansDto, CheckSentDto, CheckRowRefDto, SyllabusAlertDto, SyllabusRunDto } from '@/api/dto/syllabusProgress';
import { useGetSyllabusAlertsQuery, useGetSyllabusCheckQuery, useRunSyllabusCheckMutation } from '@/api/endpoints/syllabusProgress';
import { Alert, Badge, Button, Card, EmptyState, Select, Skeleton, useToast } from '@/components/ui';
import { formatTime } from '@/lib/format';
import { addDays } from '../../fees/parts/today';
import { lessonPlanReviewPath } from '../lessonPlanUi';
import { ALERT_KIND_LABEL, ALERT_KINDS, dayText, stamp } from '../progressUi';
import { plural } from '../syllabusUi';
import { weekStart } from './lessonPlanReviewUi';
import styles from '../board.module.css';

const refsText = (list: CheckRowRefDto[]): string => list.map((r) => `${r.divisionLabel} ${r.subjectName}`).join(', ');
const refused = (e: unknown): boolean => isApiError(e) && (e.status === 403 || e.data.code === 'NOT_ALLOWED');
const RETRY = (fn: () => void) => (
  <Button size="sm" variant="secondary" onClick={fn}>
    Try again
  </Button>
);

function RunFacts({ run }: { run: SyllabusRunDto }) {
  const facts: [string, number][] = [
    ['Subjects checked', run.rowsChecked],
    ['Behind by 2 or more', run.behind],
    ['Alerts sent', run.alertsSent],
    ['Daily summaries sent', run.summariesSent],
    ['Plan reminders sent', run.remindersSent],
    ['Not-submitted notices sent', run.notSubmittedSent],
  ];
  return (
    <>
      <p className={styles.muted}>{`Last run for ${dayText(run.date)}: ${stamp(run.runAt)}, by ${run.triggeredByName}.`}</p>
      <dl className={styles.facts}>
        {facts.map(([label, n]) => (
          <div key={label} className={styles.fact}>
            <dt>{label}</dt>
            <dd>{n.toLocaleString('en-IN')}</dd>
          </div>
        ))}
      </dl>
      {run.noTeacher.length > 0 && <p className={styles.small}>{`No teacher allotted (left out): ${refsText(run.noTeacher)}.`}</p>}
      {run.noPlan.length > 0 && <p className={styles.small}>{`No planned dates (left out of the alerts): ${refsText(run.noPlan)}.`}</p>}
    </>
  );
}

/** "Week of 19 Oct: 6 of 9 plans sent, 2 not submitted." and the next reminder or notice, with the way to the review page (14c-3). */
function PlanCheckLine({ schoolId, plans }: { schoolId: string; plans: CheckLessonPlansDto }) {
  return (
    <div className={styles.cell}>
      <p className={styles.muted}>
        {`Lesson plans, week of ${weekStart(plans.weekLabel)}: ${plans.submitted} of ${plans.required} sent, ${plans.notSubmitted} not submitted.`}
        {plans.next ? ` Next: ${plans.next.text}.` : ''}
        {plans.dueNow ? ' A reminder or notice is due now. It goes out when this page next loads, or press Run the check now.' : ''}
      </p>
      <Link className={styles.link} to={lessonPlanReviewPath(schoolId, { week: plans.week })}>
        Review lesson plans
      </Link>
    </div>
  );
}

/** What one press sent, in words: "2 alerts, 1 daily summary, 5 plan reminders, 1 not-submitted notice", or that nothing was due. */
export function sentText(s: CheckSentDto): string {
  const parts = [
    s.alerts > 0 ? plural(s.alerts, 'alert') : '',
    s.summaries > 0 ? plural(s.summaries, 'daily summary', 'daily summaries') : '',
    s.reminders > 0 ? plural(s.reminders, 'plan reminder') : '',
    s.notSubmitted > 0 ? plural(s.notSubmitted, 'not-submitted notice') : '',
  ].filter((t) => t !== '');
  return parts.length === 0 ? 'Nothing was due, so nothing was sent.' : `Sent now: ${parts.join(', ')}.`;
}

/** The daily check (R30): when it runs, the lesson plan side, the last run with its counts, and Run the check now. Hidden when the server refuses the person. */
export function BoardCheck({ schoolId }: { schoolId: string }) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetSyllabusCheckQuery({ schoolId });
  const [run, { isLoading: running }] = useRunSyllabusCheckMutation();
  const [runError, setRunError] = useState<{ tone: 'warning' | 'danger'; text: string } | null>(null);
  const [sent, setSent] = useState<CheckSentDto | null>(null);

  if (refused(error) && !data) return null;
  if (isLoading) return <Skeleton lines={3} />;
  if (error && !data) return <Alert tone="danger" title="We could not load the daily check" action={RETRY(() => void refetch())}>{errorMessage(error)}</Alert>;
  if (!data) return null;

  const doRun = async () => {
    setRunError(null);
    setSent(null);
    try {
      const res = await run({ schoolId }).unwrap();
      toast(res.message);
      if (res.sent) setSent(res.sent);
    } catch (e) {
      setRunError(errorCode(e) === 'NOT_WORKING_DAY' ? { tone: 'warning', text: 'Today is not a teaching day, so the check does not run.' } : { tone: 'danger', text: errorMessage(e) });
    }
  };

  const state = !data.workingDay
    ? 'Today is not a teaching day. The check does not run, but plan reminders still go out.'
    : data.dueNow
      ? `Today's check is due. It runs when this page next loads, or press Run the check now.`
      : data.lastRun?.date === data.today
        ? `Today's check ran at ${formatTime(data.lastRun.runAt)}.`
        : `The check runs on every teaching day at ${data.checkTime}.`;

  return (
    <div className={styles.block}>
      <div className={styles.blockHead}>
        <div className={styles.cell}>
          <h3 className={styles.blockTitle}>Daily check</h3>
          <p className={styles.muted}>{state}</p>
        </div>
        <div className={styles.runBox}>
          <Button variant="secondary" iconLeft={<Play size={16} aria-hidden="true" />} loading={running} disabled={!data.can.run} onClick={() => void doRun()}>
            Run the check now
          </Button>
          {!data.can.run && data.readOnlyReason && <p className={styles.small}>{data.readOnlyReason}</p>}
        </div>
      </div>
      {runError && <Alert tone={runError.tone}>{runError.text}</Alert>}
      {sent && <Alert tone="success">{sentText(sent)}</Alert>}
      {data.lessonPlans && <PlanCheckLine schoolId={schoolId} plans={data.lessonPlans} />}
      {data.lastRun ? <RunFacts run={data.lastRun} /> : <p className={styles.muted}>No check has run yet.</p>}
    </div>
  );
}

const PERIODS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
];
const PAGE = 10;

const PLAN_KINDS: SyllabusAlertDto['kind'][] = ['plan_reminder_1', 'plan_reminder_2', 'plan_not_submitted'];

function AlertRow({ a, schoolId }: { a: SyllabusAlertDto; schoolId: string }) {
  const planWeek = PLAN_KINDS.includes(a.kind) && a.week ? a.week : null;
  const what = a.subjectName && a.divisionLabel ? `${a.divisionLabel} ${a.subjectName}` : null;
  return (
    <li className={styles.alertRow}>
      <div className={styles.alertHead}>
        <Badge tone={a.kind === 'principal_lag' ? 'danger' : a.kind === 'teacher_lag' || a.kind === 'plan_not_submitted' ? 'warning' : 'info'}>{ALERT_KIND_LABEL[a.kind]}</Badge>
        <span className={styles.small}>{stamp(a.queuedAt)}</span>
        <span className={styles.small}>{a.sentAt ? 'Sent' : 'Waiting to send'}</span>
      </div>
      <p className={styles.alertText}>{a.message}</p>
      <span className={styles.small}>{`To ${a.personName} (${a.personRole})${what ? `, about ${what}` : ''}${a.lag !== null && a.kind !== 'daily_summary' ? `, behind by ${a.lag}` : ''}.`}</span>
      {planWeek && (
        <Link className={styles.link} to={lessonPlanReviewPath(schoolId, { week: planWeek, ...(a.kind === 'plan_not_submitted' ? { tab: 'not_submitted' as const } : {}) })}>
          {`Open the lesson plans for the week of ${weekStart(dayText(planWeek))}`}
        </Link>
      )}
    </li>
  );
}

/** Alerts that went out (table 3.9), newest first. Follows the Class filter of the page. Hidden when the server refuses the person. */
export function BoardAlertList({ schoolId, classId, today }: { schoolId: string; classId: string; today: string }) {
  const [days, setDays] = useState('7');
  const [kind, setKind] = useState('');
  const [shown, setShown] = useState(PAGE);
  const kindFilter = ALERT_KINDS.find((k) => k === kind);
  const { data, isLoading, isFetching, error, refetch } = useGetSyllabusAlertsQuery({
    schoolId,
    from: addDays(today, -Number(days)),
    to: today,
    ...(kindFilter ? { kind: kindFilter } : {}),
    ...(classId ? { classId } : {}),
  });

  if (refused(error) && !data) return null;
  const counted = ALERT_KINDS.filter((k) => (data?.counts[k] ?? 0) > 0);

  return (
    <div className={styles.block}>
      <h3 className={styles.blockTitle}>Alerts sent</h3>
      <div className={styles.alertFilters} role="search" aria-label="Filter the alerts">
        <Select label="Period" value={days} onChange={(e) => (setDays(e.target.value), setShown(PAGE))} options={PERIODS} />
        <Select label="Kind" value={kind} onChange={(e) => (setKind(e.target.value), setShown(PAGE))} options={[{ value: '', label: 'All kinds' }, ...ALERT_KINDS.map((k) => ({ value: k, label: ALERT_KIND_LABEL[k] }))]} />
      </div>
      {classId !== '' && <p className={styles.small}>Showing the class chosen above.</p>}
      {isLoading ? (
        <Skeleton lines={3} />
      ) : error && !data ? (
        <Alert tone="danger" title="We could not load the alerts" action={RETRY(() => void refetch())}>
          {errorMessage(error)}
        </Alert>
      ) : data ? (
        <div aria-busy={isFetching || undefined} className={isFetching ? styles.busy : undefined}>
          {counted.length > 0 && (
            <ul className={styles.countChips} aria-label="Alerts by kind">
              {counted.map((k) => (
                <li key={k}>
                  <Badge tone="neutral">{`${ALERT_KIND_LABEL[k]}: ${data.counts[k] ?? 0}`}</Badge>
                </li>
              ))}
            </ul>
          )}
          {data.items.length === 0 ? (
            <EmptyState icon={BellRing} title="No alerts in these days.">
              An alert goes to a teacher when a subject reaches the lag level of the settings, or when a lesson plan is due.
            </EmptyState>
          ) : (
            <>
              <ul className={styles.plain} aria-label="Alerts, newest first">
                {data.items.slice(0, shown).map((a) => (
                  <AlertRow key={a.id} a={a} schoolId={schoolId} />
                ))}
              </ul>
              {data.items.length > shown && (
                <Button variant="secondary" size="sm" onClick={() => setShown((n) => n + PAGE)}>
                  {`Show more (${plural(data.items.length - shown, 'alert')} left)`}
                </Button>
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** The card at the bottom of the board: the daily check, then the alerts. */
export function BoardAlerts({ schoolId, classId, today }: { schoolId: string; classId: string; today: string }) {
  return (
    <Card title="Alerts and the daily check" className={styles.alertsCard}>
      <div className={styles.blocks}>
        <BoardCheck schoolId={schoolId} />
        <BoardAlertList schoolId={schoolId} classId={classId} today={today} />
      </div>
    </Card>
  );
}
