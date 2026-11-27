import { CalendarOff, ClipboardList, FileSpreadsheet, SearchX, Settings, ShieldX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ApproveAllResultDto, LessonPlanDetailDto, LessonPlanReviewDto, LessonPlanReviewState, LessonPlanRowDto } from '@/api/dto/lessonPlans';
import { baseApi } from '@/api/baseApi';
import { useGetLessonPlanReviewQuery } from '@/api/endpoints/lessonPlans';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader, Select, Tabs } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { DATE_RE, progressPath } from '../progressUi';
import { lessonPlanPath, REVIEW_TABS, WEEK_STATE_LABEL } from '../lessonPlanUi';
import { settingsPath } from '../syllabusUi';
import { ApproveAllBar, skippedLines } from '../parts/ApproveAllBar';
import { ComplianceDialog } from '../parts/ComplianceDialog';
import { DecisionDialog, type DecisionTarget } from '../parts/LessonPlanDecisionModals';
import { LessonPlanDrawer } from '../parts/LessonPlanDrawer';
import { LessonPlanRows } from '../parts/LessonPlanRows';
import { LessonPlanSheet } from '../parts/LessonPlanSheet';
import { LessonPlanTiles } from '../parts/LessonPlanTiles';
import { LessonPlanWeekBar } from '../parts/LessonPlanWeekBar';
import { STALE_TEXT, useLessonPlanDecision, type DecisionOutcome } from '../parts/lessonPlanReviewUi';
import styles from '../lessonPlanReview.module.css';

const YEAR_TONE = { upcoming: 'info', current: 'accent', closed: 'neutral' } as const;
const YEAR_LABEL = { upcoming: 'Upcoming', current: 'Current', closed: 'Closed' } as const;

const asTab = (v: string | null): LessonPlanReviewState | null => REVIEW_TABS.find((t) => t === v) ?? null;

const EMPTY_TAB: Record<LessonPlanReviewState, { title: string; text: string }> = {
  submitted: { title: 'Nothing is waiting for review.', text: 'Plans teachers send for this week appear here.' },
  approved: { title: 'No plan is approved yet.', text: 'Plans you approve appear here.' },
  returned: { title: 'No plan is returned.', text: 'A plan you return with a remark stays here until the teacher sends it again.' },
  not_submitted: { title: 'Every teacher has sent the plan.', text: 'Teachers who miss the due time appear here.' },
  on_leave: { title: 'No teacher is on leave this week.', text: 'A teacher on approved leave for the whole week needs no plan.' },
  waiting: { title: 'Nobody is waiting.', text: 'Teachers who still have time to send the plan appear here.' },
};

type Patch = Partial<Record<'week' | 'tab' | 'classId' | 'teacherId' | 'plan', string>>;

interface DialogError {
  text: string;
  stale: boolean;
  field: string | null;
}

/** Flow 14c-3, screen c12: the plans teachers send, by week; Approve, Return and Reopen with the syllabus progress beside each plan, Approve all and the compliance file. */
export function LessonPlanReviewPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Lesson plans');
  const dispatch = useAppDispatch();
  const schoolName = useAppSelector(selectActiveWorkspace)?.school?.name ?? 'Your school';
  const [params, setParams] = useSearchParams();
  const weekParam = params.get('week') ?? '';
  const week = DATE_RE.test(weekParam) ? weekParam : '';
  const classId = params.get('classId') ?? '';
  const teacherId = params.get('teacherId') ?? '';
  const planId = params.get('plan') ?? '';
  const tabParam = asTab(params.get('tab'));

  const { data, isLoading, isFetching, error, refetch } = useGetLessonPlanReviewQuery(
    { schoolId, ...(week ? { week } : {}), ...(classId ? { classId } : {}), ...(teacherId ? { teacherId } : {}) },
    { skip: schoolId === '' },
  );

  const decisions = useLessonPlanDecision(schoolId);
  const [listError, setListError] = useState<{ text: string; planId: string } | null>(null);
  const [approveResult, setApproveResult] = useState<ApproveAllResultDto | null>(null);
  const [dialog, setDialog] = useState<DecisionTarget | null>(null);
  const [draft, setDraft] = useState('');
  const [dialogError, setDialogError] = useState<DialogError | null>(null);
  const [drawerNotice, setDrawerNotice] = useState<{ tone: 'warning' | 'danger'; text: string } | null>(null);
  const [complianceOpen, setComplianceOpen] = useState(false);
  const [printing, setPrinting] = useState<LessonPlanDetailDto | null>(null);

  const go = (patch: Patch, push = false) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: !push },
    );

  // The A4 sheet is drawn, then the print dialog opens; the drawer is out of the way while it prints.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done, { once: true });
    const t = window.setTimeout(() => window.print(), 0);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  const refresh = () => void dispatch(baseApi.util.invalidateTags(['LessonPlans']));
  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED') && !data;
  const weekError = !data && isApiError(error) ? (error.data.fields?.week ?? null) : null;

  const goWeek = (next: string) => {
    setApproveResult(null);
    setListError(null);
    go({ week: next, tab: '', plan: '' });
  };

  const openPlan = (id: string) => {
    setDrawerNotice(null);
    go({ plan: id }, true);
  };
  const closePlan = () => {
    setDrawerNotice(null);
    go({ plan: '' });
  };

  /** A refused decision: the text for the list or the drawer, and a re-read when the plan moved on. */
  const failed = (out: Extract<DecisionOutcome, { ok: false }>, id: string, where: 'list' | 'drawer') => {
    if (out.stale) refresh();
    if (where === 'list') setListError({ text: out.text, planId: id });
    else setDrawerNotice({ tone: out.stale ? 'warning' : 'danger', text: out.text });
  };

  const approve = async (id: string, version: number | null, where: 'list' | 'drawer') => {
    if (version === null) return;
    setListError(null);
    setDrawerNotice(null);
    const out = await decisions.run(id, { decision: 'approve', version });
    if (!out.ok) failed(out, id, where);
  };

  const openDialog = (target: DecisionTarget) => {
    setDialogError(null);
    setDialog((prev) => {
      if (!prev || prev.planId !== target.planId || prev.mode !== target.mode) setDraft('');
      return target;
    });
  };

  const submitDialog = async (remark: string) => {
    if (!dialog) return;
    setDialogError(null);
    const out = await decisions.run(dialog.planId, { decision: dialog.mode, version: dialog.version, remark });
    if (out.ok) {
      setDialog(null);
      setDraft('');
      setListError(null);
      setDrawerNotice(null);
      return;
    }
    if (out.stale) refresh();
    setDialogError({ text: out.text, stale: out.stale, field: out.field });
  };

  // The teacher sent a newer version while the remark was being written: the text stays, and the plan is opened to be read first.
  const readNewVersion = () => {
    if (!dialog) return;
    const id = dialog.planId;
    setDialog(null);
    setDialogError(null);
    setDrawerNotice({ tone: 'warning', text: STALE_TEXT });
    go({ plan: id }, true);
  };

  const returnRow = (r: LessonPlanRowDto, d: LessonPlanReviewDto) => {
    if (r.planId === null || r.version === null) return;
    openDialog({ mode: 'return', planId: r.planId, version: r.version, teacherName: r.teacherName, weekLabel: d.weekLabel });
  };

  const header = (
    <PageHeader
      title="Lesson plans"
      subtitle="Review the plans teachers send."
      breadcrumb={[{ label: 'Syllabus progress', to: progressPath(schoolId) }, { label: 'Lesson plans' }]}
      actions={
        data && (
          <div className={styles.headerActions}>
            {data.can.export && data.requiredFor !== 'none' && (
              <Button variant="secondary" iconLeft={<FileSpreadsheet size={16} aria-hidden="true" />} onClick={() => setComplianceOpen(true)}>
                Compliance file
              </Button>
            )}
            <ButtonLink variant="secondary" to={settingsPath(schoolId)} iconLeft={<Settings size={16} aria-hidden="true" />}>
              Syllabus settings
            </ButtonLink>
            {data.mine !== null && data.requiredFor !== 'none' && (
              <ButtonLink to={lessonPlanPath(schoolId, data.week)} iconLeft={<ClipboardList size={16} aria-hidden="true" />}>
                My lesson plan
              </ButtonLink>
            )}
          </div>
        )
      }
    />
  );

  const body = (() => {
    if (denied) {
      return (
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error)}
        </EmptyState>
      );
    }
    if (!data && weekError) {
      return (
        <Alert tone="danger" title="We could not use that week" action={<Button size="sm" variant="secondary" onClick={() => go({ week: '', tab: '', plan: '' })}>Show the current week</Button>}>
          {weekError}
        </Alert>
      );
    }
    return (
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {error && (
              <Alert tone="danger" title="We could not refresh this" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
                {errorMessage(error)}
              </Alert>
            )}
            <div className={styles.yearLine}>
              <Badge tone={YEAR_TONE[data.yearStatus]}>{YEAR_LABEL[data.yearStatus]}</Badge>
              <span className={styles.muted}>{`Academic year ${data.yearLabel}`}</span>
              {data.scopeLine && <span className={styles.muted}>{data.scopeLine}</span>}
            </div>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {data.requiredFor === 'none' ? (
              <Card>
                <EmptyState
                  icon={CalendarOff}
                  title="Your school does not ask for lesson plans."
                  actions={
                    <ButtonLink variant="secondary" size="sm" to={settingsPath(schoolId)}>
                      Open syllabus settings
                    </ButtonLink>
                  }
                >
                  The Principal can turn lesson plans on in the syllabus settings.
                </EmptyState>
              </Card>
            ) : (
              <Review
                data={data}
                busy={isFetching}
                classId={classId}
                teacherId={teacherId}
                tab={tabParam}
                schoolId={schoolId}
                decisions={decisions}
                listError={listError}
                approveResult={approveResult}
                onResult={setApproveResult}
                onWeek={goWeek}
                onTab={(t) => go({ tab: t })}
                onFilter={(patch) => go(patch)}
                onOpen={(r) => r.planId && openPlan(r.planId)}
                onApprove={(r) => void approve(r.planId ?? '', r.version, 'list')}
                onReturn={(r) => returnRow(r, data)}
                onOpenError={() => listError && openPlan(listError.planId)}
                onStale={refresh}
              />
            )}
          </>
        )}
      </QueryState>
    );
  })();

  return (
    <div className={styles.page}>
      <div className={`${styles.screenPart} no-print`}>
        {header}
        {body}
      </div>
      {planId !== '' && !printing && (
        <LessonPlanDrawer
          schoolId={schoolId}
          planId={planId}
          onClose={closePlan}
          locked={dialog !== null}
          busy={decisions.busy}
          notice={drawerNotice}
          onApprove={(d) => void approve(d.id, d.plan.version, 'drawer')}
          onReturn={(d) => d.plan.version !== null && openDialog({ mode: 'return', planId: d.id, version: d.plan.version, teacherName: d.teacher.name, weekLabel: d.weekLabel, limits: d.limits })}
          onReopen={(d) => d.plan.version !== null && openDialog({ mode: 'reopen', planId: d.id, version: d.plan.version, teacherName: d.teacher.name, weekLabel: d.weekLabel, limits: d.limits })}
          onPrint={setPrinting}
        />
      )}
      {dialog && (
        <DecisionDialog
          target={dialog}
          draft={draft}
          onDraft={setDraft}
          saving={decisions.busy !== null}
          error={dialogError && dialogError.field === null ? dialogError.text : null}
          fieldError={dialogError?.field ?? null}
          stale={dialogError?.stale ?? false}
          onSubmit={(r) => void submitDialog(r)}
          onClose={() => {
            setDialog(null);
            setDialogError(null);
          }}
          onRead={readNewVersion}
        />
      )}
      {complianceOpen && data && <ComplianceDialog schoolId={schoolId} weeks={data.weeks} week={data.week} classId={classId} teacherId={teacherId} onClose={() => setComplianceOpen(false)} />}
      {printing && <LessonPlanSheet detail={printing} schoolName={schoolName} />}
    </div>
  );
}

interface ReviewProps {
  data: LessonPlanReviewDto;
  busy: boolean;
  schoolId: string;
  classId: string;
  teacherId: string;
  tab: LessonPlanReviewState | null;
  decisions: ReturnType<typeof useLessonPlanDecision>;
  listError: { text: string; planId: string } | null;
  approveResult: ApproveAllResultDto | null;
  onResult: (r: ApproveAllResultDto) => void;
  onWeek: (week: string) => void;
  onTab: (tab: LessonPlanReviewState) => void;
  onFilter: (patch: Patch) => void;
  onOpen: (r: LessonPlanRowDto) => void;
  onApprove: (r: LessonPlanRowDto) => void;
  onReturn: (r: LessonPlanRowDto) => void;
  onOpenError: () => void;
  onStale: () => void;
}

/** The week, its figures, the filters, the tabs and the rows of the chosen tab. */
function Review({ data, busy, schoolId, classId, teacherId, tab: tabParam, decisions, listError, approveResult, onResult, onWeek, onTab, onFilter, onOpen, onApprove, onReturn, onOpenError, onStale }: ReviewProps) {
  const defaultTab: LessonPlanReviewState = data.counts.submitted > 0 ? 'submitted' : data.counts.not_submitted > 0 ? 'not_submitted' : 'approved';
  const tab = tabParam ?? defaultTab;
  const rows = data.rows.filter((r) => r.state === tab);
  const filtered = classId !== '' || teacherId !== '';
  const nobody = data.tiles.required === 0 && REVIEW_TABS.every((t) => data.counts[t] === 0) && !filtered;
  const skipped = approveResult ? skippedLines(approveResult) : [];

  return (
    <>
      <LessonPlanWeekBar schoolId={schoolId} data={data} classId={classId} teacherId={teacherId} onWeek={onWeek} />
      {nobody ? (
        <Card>
          <EmptyState icon={CalendarOff} title="No teacher is asked for a plan this week.">
            A week with no school, such as a vacation week, needs no lesson plans.
          </EmptyState>
        </Card>
      ) : (
        <>
          <LessonPlanTiles tiles={data.tiles} tab={tab} onTab={onTab} />
          <Card padded={false}>
            <div className={styles.filters} role="search" aria-label="Filter the lesson plans">
              <Select label="Class" value={classId} onChange={(e) => onFilter({ classId: e.target.value, plan: '' })} options={[{ value: '', label: 'All classes' }, ...data.filters.classes.map((c) => ({ value: c.id, label: c.label }))]} />
              <Select label="Teacher" value={teacherId} onChange={(e) => onFilter({ teacherId: e.target.value, plan: '' })} options={[{ value: '', label: 'All teachers' }, ...data.filters.teachers.map((t) => ({ value: t.id, label: t.label }))]} />
              {filtered && (
                <div>
                  <Button variant="secondary" onClick={() => onFilter({ classId: '', teacherId: '' })}>
                    Clear filters
                  </Button>
                </div>
              )}
            </div>
          </Card>
          <Tabs
            label="Lesson plan state"
            value={tab}
            onChange={(t) => {
              const next = asTab(t);
              if (next) onTab(next);
            }}
            items={REVIEW_TABS.map((t) => ({ id: t, label: WEEK_STATE_LABEL[t], count: data.counts[t], hidden: t === 'waiting' && data.counts.waiting === 0 && tab !== 'waiting' }))}
          />
          <div role="tabpanel" className={styles.stack}>
            {tab === 'submitted' && data.can.approveAll && data.approvable.count > 0 && (
              <ApproveAllBar schoolId={schoolId} week={data.week} weekLabel={data.weekLabel} approvable={data.approvable} onStale={onStale} onResult={onResult} />
            )}
            {approveResult && skipped.length > 0 && (
              <Alert tone="warning" title={approveResult.message}>
                <ul className={styles.skipList}>
                  {skipped.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </Alert>
            )}
            {listError && (
              <Alert tone="danger" action={<Button size="sm" variant="secondary" onClick={onOpenError}>Open the plan</Button>}>
                {listError.text}
              </Alert>
            )}
            <div className={busy ? styles.busy : undefined} aria-busy={busy || undefined}>
              {rows.length === 0 ? (
                <Card>
                  {filtered ? (
                    <EmptyState icon={SearchX} title="No teacher matches these filters.">
                      <Button variant="secondary" size="sm" onClick={() => onFilter({ classId: '', teacherId: '' })}>
                        Clear filters
                      </Button>
                    </EmptyState>
                  ) : (
                    <EmptyState icon={ClipboardList} title={EMPTY_TAB[tab].title}>
                      {EMPTY_TAB[tab].text}
                    </EmptyState>
                  )}
                </Card>
              ) : (
                <LessonPlanRows rows={rows} busy={decisions.busy} onOpen={onOpen} onApprove={onApprove} onReturn={onReturn} />
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
