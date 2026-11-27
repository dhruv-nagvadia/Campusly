import { AlertTriangle, CalendarRange, FileX, Lock, ShieldX, Shuffle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { PlanCapacityDto, PlanWarningDto } from '@/api/dto/syllabus';
import { useGetPlanQuery, useSavePlanMutation } from '@/api/endpoints/syllabus';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, EmptyState, PageHeader, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields } from '../../students/forms';
import { PlanChapterRow } from '../parts/PlanChapterRow';
import { PlanLockPanel } from '../parts/PlanLockPanel';
import { PlanRequestDialogs, type RequestDialog } from '../parts/PlanRequestDialogs';
import { PlanRequestDrawer } from '../parts/PlanRequestDrawer';
import { PlanRequestList } from '../parts/PlanRequestList';
import { PlanExcludeModal, PlanWarningsModal } from '../parts/PlanSaveDialogs';
import { PlanSpreadDrawer } from '../parts/PlanSpreadDrawer';
import {
  changeCount,
  checkRows,
  draftFrom,
  draftSignature,
  hasErrors,
  lockWords,
  moveRow,
  orderSlots,
  planDay,
  planKey,
  plural,
  requestOf,
  rowErrorsFromServer,
  toInput,
  type DraftRow,
  type RowErrors,
} from '../parts/planDraft';
import styles from '../parts/planDates.module.css';

const DENIED_CODES = ['NOT_ALLOWED', 'OUT_OF_SCOPE', 'READ_ONLY', 'NOT_ALLOTTED'];
const MISSING_CODES = ['NO_SYLLABUS', 'NOT_PUBLISHED'];

/** The warnings the server lists on a `CONFIRM_REQUIRED` answer. */
function warningsOf(e: unknown): PlanWarningDto[] {
  const list = isApiError(e) ? e.data.details?.warnings : undefined;
  return Array.isArray(list) ? (list as PlanWarningDto[]) : [];
}

/** Flow 14c-1, screen c6: planned dates of one division and subject: dates, warnings, capacity, spread, lock and date-change requests. */
export function PlannedDatesPage() {
  const { schoolId } = useSchoolArea();
  const { divisionId = '', subjectId = '' } = useParams();
  useDocumentTitle('Planned dates');
  const toast = useToast();
  const { data: plan, isLoading, isFetching, error, refetch } = useGetPlanQuery({ schoolId, divisionId, subjectId });
  const [save, { isLoading: saving }] = useSavePlanMutation();
  const [runCheck] = useSavePlanMutation();

  // The draft is what the person is editing; `base` is what is saved. Both start over when the saved plan changes.
  const [draft, setDraft] = useState<DraftRow[]>([]);
  const [base, setBase] = useState<DraftRow[]>([]);
  const [seenKey, setSeenKey] = useState('');
  const key = plan ? planKey(plan) : '';
  if (plan && key !== seenKey) {
    const fresh = draftFrom(plan);
    setSeenKey(key);
    setDraft(fresh);
    setBase(fresh);
  }

  const [spreadOpen, setSpreadOpen] = useState(false);
  const [excludeId, setExcludeId] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [withdraw, setWithdraw] = useState<RequestDialog | null>(null);
  const [confirm, setConfirm] = useState<PlanWarningDto[] | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<{ sig: string; errors: Record<string, RowErrors> } | null>(null);
  const [check, setCheck] = useState<{ sig: string; warnings: PlanWarningDto[]; capacity: PlanCapacityDto } | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const saveRequestId = useRef(id('pls'));

  const sig = draftSignature(draft);
  const dirty = plan !== undefined && sig !== draftSignature(base);
  const clientErrors = plan ? checkRows(draft, plan.yearStart, plan.yearEnd) : {};
  const invalid = hasErrors(clientErrors);
  const canCheck = plan !== undefined && dirty && !invalid && plan.can.edit;

  // While editing, the page asks the server to check the dates (nothing is saved) and shows what it finds.
  const latest = { draft, plan };
  const latestRef = useRef(latest);
  useEffect(() => {
    latestRef.current = latest;
  });
  useEffect(() => {
    const now = latestRef.current;
    if (!canCheck || !now.plan) return;
    let live = true;
    const timer = setTimeout(() => {
      const p = now.plan;
      if (!p) return;
      runCheck({ schoolId, divisionId, subjectId, body: { chapters: toInput(now.draft, orderSlots(p)), acknowledged: [], dryRun: true, clientRequestId: id('chk') } })
        .unwrap()
        .then((r) => {
          if (!live) return;
          setCheck({ sig, warnings: r.plan.warnings, capacity: r.plan.capacity });
          setCheckFailed(false);
        })
        .catch(() => {
          if (live) setCheckFailed(true);
        });
    }, 600);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // The check follows the draft signature; the draft itself is read through the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCheck, sig, schoolId, divisionId, subjectId]);

  const code = isApiError(error) ? error.data.code : '';
  if (error && !plan) {
    const missing = MISSING_CODES.includes(code);
    const denied = isApiError(error) && (error.status === 403 || error.status === 404 || DENIED_CODES.includes(code));
    return (
      <div className={styles.page}>
        <PageHeader title="Planned dates" />
        {missing || denied ? (
          <EmptyState icon={missing ? FileX : ShieldX} tone={missing ? 'neutral' : 'warning'} title={missing ? 'There are no planned dates to show yet.' : 'You cannot see this page.'}>
            {errorMessage(error)}
          </EmptyState>
        ) : (
          <QueryState loading={false} error={error} retry={() => void refetch()}>
            {null}
          </QueryState>
        )}
      </div>
    );
  }
  if (isLoading || !plan) {
    return (
      <div className={styles.page}>
        <PageHeader title="Planned dates" />
        <QueryState loading error={null} retry={() => void refetch()} lines={8}>
          {null}
        </QueryState>
      </div>
    );
  }

  const live = dirty ? (check && check.sig === sig ? check : null) : null;
  const warnings = dirty ? (live?.warnings ?? []) : plan.warnings;
  const capacity = live?.capacity ?? plan.capacity;
  const checking = canCheck && live === null && !checkFailed;
  const rowWarnings = (chapterId: string) => warnings.filter((w) => w.chapterId === chapterId);
  const generalWarnings = warnings.filter((w) => w.chapterId === null);
  const shownErrors = (chapterId: string): RowErrors | undefined => ({
    ...(serverErrors && serverErrors.sig === sig ? serverErrors.errors[chapterId] : {}),
    ...(attempted ? clientErrors[chapterId] : {}),
  });

  const byId = new Map(plan.chapters.map((c) => [c.chapterId, c]));
  const changes = changeCount(base, draft);
  const dated = draft.filter((r) => !r.excluded && r.start && r.end).length;
  const active = draft.filter((r) => !r.excluded).length;
  const lockWordsList = plan.locks.map((l) => lockWords(l.termName, l.termId)).join(', ');
  const lockedForTeacher = plan.locks.length > 0 && !plan.can.lock;
  const spreadReason = plan.can.spread ? undefined : lockedForTeacher ? 'You cannot spread while the dates are locked. Send a request instead.' : (plan.readOnlyReason ?? 'You cannot spread these dates.');

  const patchRow = (chapterId: string, patch: Partial<DraftRow>) => setDraft((rows) => rows.map((r) => (r.chapterId === chapterId ? { ...r, ...patch } : r)));
  const reset = (fresh: DraftRow[]) => {
    setDraft(fresh);
    setBase(fresh);
  };

  const discard = () => {
    reset(base);
    setAttempted(false);
    setServerErrors(null);
    setCheck(null);
    setSaveError(null);
  };

  const doSave = async (acknowledged: string[]) => {
    setSaveError(null);
    try {
      const r = await save({ schoolId, divisionId, subjectId, body: { chapters: toInput(draft, orderSlots(plan)), acknowledged, clientRequestId: saveRequestId.current } }).unwrap();
      toast(r.message);
      saveRequestId.current = id('pls');
      setConfirm(null);
      setAttempted(false);
      setServerErrors(null);
      setCheck(null);
      // The saved plan is read again by the tag refresh; until it arrives the draft already equals what was saved.
      reset(draftFrom(r.plan));
    } catch (e) {
      const asked = warningsOf(e);
      if (errorCode(e) === 'CONFIRM_REQUIRED' && asked.length > 0 && acknowledged.length === 0) {
        setConfirm(asked);
        return;
      }
      const fields = serverFields(e);
      if (fields) {
        const mapped = rowErrorsFromServer(fields, draft);
        if (hasErrors(mapped)) {
          setServerErrors({ sig, errors: mapped });
          setConfirm(null);
          setTimeout(focusFirstError, 0);
          return;
        }
      }
      setSaveError(errorMessage(e));
      if (errorCode(e) === 'PLAN_LOCKED') {
        setConfirm(null);
        void refetch();
      }
    }
  };

  const onSave = () => {
    setAttempted(true);
    setSaveError(null);
    if (invalid) {
      setTimeout(focusFirstError, 0);
      return;
    }
    if (warnings.length > 0) setConfirm(warnings);
    else void doSave([]);
  };

  const requestChapter = requestId ? byId.get(requestId) : undefined;
  const requestRow = requestId ? draft.find((r) => r.chapterId === requestId) : undefined;
  const excludeChapter = excludeId ? byId.get(excludeId) : undefined;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Planned dates"
        subtitle={`${plan.divisionLabel} · ${plan.subjectName} · ${plan.teacher ? `Teacher: ${plan.teacher.name}` : 'No teacher allotted'}`}
        breadcrumb={[{ label: plan.can.lock ? 'Syllabus planner' : 'My planned dates', to: `/schools/${schoolId}/syllabus/${plan.can.lock ? 'planner' : 'dates'}` }, { label: 'Planned dates' }]}
        actions={
          <Button variant="secondary" iconLeft={<Shuffle size={16} aria-hidden="true" />} disabled={!plan.can.spread} title={spreadReason} onClick={() => setSpreadOpen(true)}>
            Spread evenly
          </Button>
        }
      />
      {lockedForTeacher && !plan.can.spread && <p className={styles.small}>{spreadReason}</p>}

      <div className={styles.stack} aria-busy={isFetching}>
        {plan.readOnlyReason && <Alert tone="info">{plan.readOnlyReason}</Alert>}
        {plan.locks.length > 0 && (
          <Alert tone="warning" title={`Dates are locked for ${lockWordsList}`}>
            {plan.can.lock
              ? `Locked by ${plan.locks[0]?.lockedBy ?? 'the Coordinator'}. You can still change them directly.`
              : plan.can.request
                ? `Locked by ${plan.locks[0]?.lockedBy ?? 'the Coordinator'}. Change a date with Request change.`
                : `Locked by ${plan.locks[0]?.lockedBy ?? 'the Coordinator'}.`}
          </Alert>
        )}

        <Card>
          <div className={styles.summary}>
            <div className={styles.summaryText}>
              <p className={styles.summaryLine}>
                <CalendarRange size={16} aria-hidden="true" /> {dated} of {active} chapters have dates
              </p>
              <p className={styles.small}>Planned finish: {planDay(plan.finishDate)}. Year: {planDay(plan.yearStart)} to {planDay(plan.yearEnd)}.</p>
            </div>
          </div>
          <div className={styles.summaryAlert}>
            <Alert tone={capacity.short || capacity.noPeriods ? 'warning' : 'info'}>{capacity.noPeriods ? 'No periods in the timetable. ' : ''}{capacity.message}</Alert>
          </div>
          {generalWarnings.length > 0 && (
            <ul className={styles.warningList} aria-label="Warnings for the whole plan">
              {generalWarnings.map((w) => (
                <li key={w.key} className={styles.warningLine}>
                  <AlertTriangle size={14} aria-hidden="true" />
                  <span>{w.message}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {plan.requests.length > 0 && (
          <Card title="Date-change requests">
            <PlanRequestList schoolId={schoolId} items={plan.requests} showLink={false} label="Open date-change requests" />
          </Card>
        )}

        {plan.can.lock && <PlanLockPanel schoolId={schoolId} plan={plan} />}

        {plan.chapters.length === 0 ? (
          <EmptyState icon={Lock} title="This syllabus has no active chapters.">
            Add chapters in the syllabus editor, then come back to plan their dates.
          </EmptyState>
        ) : (
          <section className={styles.chapterBlock} aria-label="Chapters">
            <div className={styles.chapterHeader} aria-hidden="true">
              <span />
              <span>Chapter</span>
              <span>Periods</span>
              <span>Start</span>
              <span>End</span>
              <span>Status</span>
            </div>
            <ol className={styles.chapterList}>
              {draft.map((row, index) => {
                const chapter = byId.get(row.chapterId);
                if (!chapter) return null;
                const lockedForMe = chapter.locked && !plan.can.lock;
                return (
                  <PlanChapterRow
                    key={row.chapterId}
                    schoolId={schoolId}
                    chapter={chapter}
                    row={row}
                    index={index}
                    count={draft.length}
                    yearStart={plan.yearStart}
                    yearEnd={plan.yearEnd}
                    errors={shownErrors(row.chapterId)}
                    warnings={rowWarnings(row.chapterId)}
                    request={requestOf(plan, chapter)}
                    canEdit={plan.can.edit}
                    canReorder={plan.can.reorder}
                    canExclude={plan.can.exclude && !lockedForMe}
                    canRequest={plan.can.request}
                    lockedForMe={lockedForMe}
                    onChange={(patch) => patchRow(row.chapterId, patch)}
                    onMove={(d) => setDraft((rows) => moveRow(rows, index, index + d))}
                    onExclude={() => setExcludeId(row.chapterId)}
                    onInclude={() => patchRow(row.chapterId, { excluded: false })}
                    onRequest={() => setRequestId(row.chapterId)}
                    onWithdraw={(request) => setWithdraw({ kind: 'withdraw', request })}
                  />
                );
              })}
            </ol>
          </section>
        )}
        <p className={styles.small} aria-live="polite">
          {checking ? 'Checking the dates...' : checkFailed && dirty ? 'Could not check the dates just now.' : ''}
        </p>
      </div>

      {dirty && (
        <div className={styles.saveBar} role="region" aria-label="Unsaved changes">
          <p className={styles.saveText}>{plural(changes, 'unsaved change')}</p>
          {saveError && !confirm && (
            <p className={styles.saveError} role="alert">
              {saveError}
            </p>
          )}
          <div className={styles.saveButtons}>
            <Button variant="secondary" disabled={saving} onClick={discard}>
              Discard changes
            </Button>
            <Button loading={saving} onClick={onSave}>
              Save dates
            </Button>
          </div>
        </div>
      )}

      <PlanSpreadDrawer schoolId={schoolId} plan={plan} open={spreadOpen} unsaved={dirty} onClose={() => setSpreadOpen(false)} />
      {requestChapter && <PlanRequestDrawer schoolId={schoolId} plan={plan} chapter={requestChapter} startFrom={requestRow?.start || requestChapter.start || ''} endFrom={requestRow?.end || requestChapter.end || ''} onClose={() => setRequestId(null)} />}
      {excludeChapter && (
        <PlanExcludeModal
          chapterName={`${excludeChapter.number}. ${excludeChapter.name}`}
          divisionLabel={plan.divisionLabel}
          onClose={() => setExcludeId(null)}
          onConfirm={(reason) => {
            patchRow(excludeChapter.chapterId, { excluded: true, excludeReason: reason });
            setExcludeId(null);
          }}
        />
      )}
      {confirm && <PlanWarningsModal warnings={confirm} saving={saving} error={saveError} onClose={() => setConfirm(null)} onConfirm={() => void doSave(confirm.map((w) => w.key))} />}
      <PlanRequestDialogs schoolId={schoolId} dialog={withdraw} onClose={() => setWithdraw(null)} />
    </div>
  );
}
