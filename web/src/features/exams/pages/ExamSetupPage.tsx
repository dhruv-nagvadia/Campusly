import { useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ExamDto, ExamLimitsDto, ExamOptionsDto, ExamProblemDto } from '@/api/dto/exams';
import { useCreateExamMutation, useGetExamListQuery, useGetExamQuery, useSaveExamPapersMutation, useUpdateExamMutation } from '@/api/endpoints/exams';
import { Alert, Badge, Button, ButtonLink, Card, PageHeader, useToast } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { focusFirstError, serverFields } from '@/features/students/forms';
import {
  COMPONENT_NAME_MAX,
  COMPONENTS_PER_PAPER_MAX,
  EXAM_MAX_MARKS_MAX,
  EXAM_MAX_MARKS_MIN,
  EXAM_NAME_MAX,
  EXAM_REOPEN_REASON_MAX,
  EXAM_REOPEN_REASON_MIN,
  EXAM_STATUS_LABELS,
  EXAM_TYPE_LABELS,
} from '@/domain/exams';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { DeleteExamDialog, RemoveClassDialog, ReopenDialog } from '../parts/ExamSetupDialogs';
import { ExamForm } from '../parts/ExamForm';
import { ExamQueryState } from '../parts/ExamQueryState';
import { useLeaveGuard } from '../parts/LeaveGuard';
import { PapersEditor } from '../parts/PapersEditor';
import {
  emptyForm,
  FORM_FIELDS,
  formOfExam,
  formProblems,
  hasPaperProblem,
  inputOf,
  paperOfRow,
  paperProblems,
  papersInput,
  type FormDraft,
  type PaperDraft,
  type PaperLine,
  type PaperProblems,
} from '../parts/examDraft';
import { examsPath, examSetupPath, formulaPath, newRequestId, plural, STATUS_TONE } from '../examsUi';
import setup from '../examSetup.module.css';
import page from '../exams.module.css';

const DEFAULT_LIMITS: ExamLimitsDto = {
  nameMax: EXAM_NAME_MAX,
  maxMarksMin: EXAM_MAX_MARKS_MIN,
  maxMarksMax: EXAM_MAX_MARKS_MAX,
  componentNameMax: COMPONENT_NAME_MAX,
  componentsPerPaperMax: COMPONENTS_PER_PAPER_MAX,
  reopenReasonMin: EXAM_REOPEN_REASON_MIN,
  reopenReasonMax: EXAM_REOPEN_REASON_MAX,
};

/** What the editor needs, whether the exam exists or is being added. */
interface Source {
  exam: ExamDto | null;
  yearId: string;
  yearName: string;
  options: ExamOptionsDto;
  limits: ExamLimitsDto;
  can: { edit: boolean; editPapers: boolean; delete: boolean; reopen: boolean };
  readOnlyReason: string | null;
  preset: { termId?: string; groupId?: string };
}

/** Flow 15a-1, screen a2: one exam (or a new one) with its papers and components. `/exams/new` and `/exams/:examId` use this page. */
export function ExamSetupPage() {
  const { examId } = useParams();
  return examId ? <ExistingExam examId={examId} /> : <NewExam />;
}

function ExistingExam({ examId }: { examId: string }) {
  const { schoolId } = useSchoolArea();
  const { data, isLoading, error, refetch } = useGetExamQuery({ schoolId, examId });
  useDocumentTitle(data?.name ?? 'Exam setup');
  return (
    <div className={page.page}>
      {!data && <PageHeader title="Exam setup" subtitle="Papers, components and maximum marks of one exam." breadcrumb={[{ label: 'Exams', to: examsPath(schoolId) }, { label: 'Exam setup' }]} />}
      <ExamQueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <ExamEditor
            key={data.id}
            schoolId={schoolId}
            source={{ exam: data, yearId: data.yearId, yearName: '', options: data.options, limits: data.limits, can: data.can, readOnlyReason: data.readOnlyReason, preset: {} }}
          />
        )}
      </ExamQueryState>
    </div>
  );
}

function NewExam() {
  const { schoolId } = useSchoolArea();
  const [params] = useSearchParams();
  useDocumentTitle('Add exam');
  const { data, isLoading, error, refetch } = useGetExamListQuery({ schoolId, yearId: params.get('year') ?? undefined });
  return (
    <div className={page.page}>
      {!data && <PageHeader title="Add exam" subtitle="Name the exam, choose its classes and dates, then set its papers." breadcrumb={[{ label: 'Exams', to: examsPath(schoolId) }, { label: 'Add exam' }]} />}
      <ExamQueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <ExamEditor
            schoolId={schoolId}
            source={{
              exam: null,
              yearId: data.year.id,
              yearName: data.year.name,
              options: data.options,
              limits: DEFAULT_LIMITS,
              can: { edit: data.can.add, editPapers: false, delete: false, reopen: false },
              readOnlyReason: data.can.add ? null : (data.readOnlyReason ?? 'Only the exam cell can change exams.'),
              preset: { termId: params.get('term') ?? undefined, groupId: params.get('group') ?? undefined },
            }}
          />
        )}
      </ExamQueryState>
    </div>
  );
}

const mapPaperField = (fields: Record<string, string>, keys: string[]): { byKey: Record<string, PaperProblems>; rest: string[] } => {
  const byKey: Record<string, PaperProblems> = {};
  const rest: string[] = [];
  for (const [name, msg] of Object.entries(fields)) {
    const m = /^rows\.(\d+)\.(\w+)/.exec(name);
    const key = m ? keys[Number(m[1])] : undefined;
    if (!m || !key) {
      rest.push(msg);
      continue;
    }
    const cur = byKey[key] ?? { names: {}, maxes: {} };
    if (m[2] === 'max') cur.max = msg;
    else cur.sum = msg;
    byKey[key] = cur;
  }
  return { byKey, rest };
};

function ExamEditor({ schoolId, source }: { schoolId: string; source: Source }) {
  const { exam, options, limits, can, yearId } = source;
  const toast = useToast();
  const navigate = useNavigate();
  const [createExam, { isLoading: creating }] = useCreateExamMutation();
  const [updateExam, { isLoading: updating }] = useUpdateExamMutation();
  const [savePapers, { isLoading: savingPapers }] = useSaveExamPapersMutation();
  const requestId = useRef(newRequestId());

  const baseForm = exam ? formOfExam(exam) : emptyForm(source.preset);
  const [formEdit, setFormEdit] = useState<Partial<FormDraft> | null>(null);
  const draft: FormDraft = { ...baseForm, ...formEdit };
  const [formTried, setFormTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<ExamProblemDto[]>([]);
  const [removeAsk, setRemoveAsk] = useState<{ classId: string; label: string; papers: number } | null>(null);
  const [dialog, setDialog] = useState<'delete' | 'reopen' | null>(null);

  const [paperEdits, setPaperEdits] = useState<Record<string, PaperDraft>>({});
  const [papersTried, setPapersTried] = useState(false);
  const [paperServer, setPaperServer] = useState<Record<string, PaperProblems>>({});
  const [papersError, setPapersError] = useState<string | null>(null);

  const classPapers = exam?.classPapers ?? [];
  const lines: PaperLine[] = classPapers.flatMap((cp) => cp.rows).map((row) => ({ row, draft: paperEdits[row.key] ?? paperOfRow(row) }));
  const formDirty = formEdit !== null && JSON.stringify(draft) !== JSON.stringify(baseForm);
  const papersDirty = Object.entries(paperEdits).some(([key, d]) => {
    const row = lines.find((l) => l.row.key === key)?.row;
    return !!row && JSON.stringify(d) !== JSON.stringify(paperOfRow(row));
  });
  const saving = creating || updating;
  const { allow, modal: leaveModal } = useLeaveGuard(formDirty || papersDirty, saving || savingPapers);

  const locked = !!exam?.setupLocked;
  const formDisabled = !can.edit || saving;
  const reason = can.edit ? null : source.readOnlyReason;
  const paperReason = can.editPapers ? null : (source.readOnlyReason ?? exam?.lockText ?? null);

  const errors: Record<string, string> = { ...serverErrors, ...(formTried ? formProblems(draft, limits) : {}) };
  const clientPaperProblems: Record<string, PaperProblems> = {};
  if (papersTried) for (const l of lines) if (l.draft.include) clientPaperProblems[l.row.key] = paperProblems(l.draft, limits);
  const problems: Record<string, PaperProblems> = { ...paperServer };
  for (const [k, v] of Object.entries(clientPaperProblems)) problems[k] = { ...v, ...(paperServer[k] ?? {}) };

  const change = (patch: Partial<FormDraft>) => {
    setFormEdit({ ...draft, ...patch });
    setServerErrors({});
    setFormError(null);
    setWarnings([]);
  };

  const toggleClass = (classId: string, on: boolean) => {
    if (on) return change({ classIds: [...draft.classIds, classId].sort() });
    const cp = classPapers.find((c) => c.classId === classId);
    const papers = cp ? cp.rows.filter((r) => (paperEdits[r.key] ?? paperOfRow(r)).include).length : 0;
    if (cp && papers > 0) return setRemoveAsk({ classId, label: cp.classLabel, papers });
    change({ classIds: draft.classIds.filter((c) => c !== classId) });
  };

  const saveExam = async () => {
    setFormTried(true);
    setFormError(null);
    setWarnings([]);
    if (Object.keys(formProblems(draft, limits)).length > 0) {
      setServerErrors({});
      return focusFirstError();
    }
    try {
      if (!exam) {
        const res = await createExam({ schoolId, body: inputOf(draft, requestId.current) }).unwrap();
        toast('Exam saved.');
        allow();
        navigate(examSetupPath(schoolId, res.id), { replace: true });
        return;
      }
      const res = await updateExam({ schoolId, examId: exam.id, body: inputOf(draft) }).unwrap();
      setFormEdit(null);
      setFormTried(false);
      setServerErrors({});
      setWarnings(res.warnings);
      toast('Exam saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: Record<string, string> = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          if (FORM_FIELDS.includes(name)) mapped[name] = msg;
          else rest.push(msg);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const changePaper = (key: string, d: PaperDraft) => {
    setPaperEdits((prev) => ({ ...prev, [key]: d }));
    setPaperServer((prev) => {
      if (!(key in prev)) return prev;
      const { [key]: _gone, ...rest } = prev;
      return rest;
    });
    setPapersError(null);
    setWarnings([]);
  };

  const savePaperRows = async () => {
    if (!exam) return;
    setPapersTried(true);
    setPapersError(null);
    setWarnings([]);
    const bad = lines.filter((l) => l.draft.include).some((l) => hasPaperProblem(paperProblems(l.draft, limits)));
    if (bad) {
      setPaperServer({});
      return focusFirstError();
    }
    const { body, keys } = papersInput(lines);
    try {
      const res = await savePapers({ schoolId, examId: exam.id, body }).unwrap();
      setPaperEdits({});
      setPapersTried(false);
      setPaperServer({});
      setWarnings(res.warnings);
      toast('Papers saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const { byKey, rest } = mapPaperField(fields, keys);
        setPaperServer(byKey);
        setPapersError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setPapersError(errorMessage(e));
    }
  };

  const included = lines.filter((l) => l.draft.include);
  const withComponents = included.filter((l) => l.draft.components.length > 0).length;
  const title = exam ? exam.name : 'Add exam';
  const formulaTo = exam ? formulaPath(schoolId, `year=${yearId}&group=${exam.groupId}&term=${exam.termId}`) : '';

  return (
    <div className={page.page}>
      <PageHeader
        title={title}
        breadcrumb={[{ label: 'Exams', to: examsPath(schoolId, `year=${yearId}`) }, { label: exam ? exam.name : 'Add exam' }]}
        subtitle={
          exam ? (
            <span className={page.tags}>
              <Badge tone={STATUS_TONE[exam.status]}>{EXAM_STATUS_LABELS[exam.status]}</Badge>
              {exam.reopen && (
                <span title={`Reopened by ${exam.reopen.by} on ${formatDate(exam.reopen.at)}: ${exam.reopen.reason}`}>
                  <Badge tone="warning">Reopened</Badge>
                </span>
              )}
              <Badge tone="neutral">{EXAM_TYPE_LABELS[exam.type]}</Badge>
              <span>{`${exam.termName}, ${exam.classText}`}</span>
            </span>
          ) : (
            `Name the exam, choose its classes and dates${source.yearName ? ` for ${source.yearName}` : ''}, then set its papers.`
          )
        }
      />

      {reason && <Alert tone="info">{reason}</Alert>}
      {locked && exam && (
        <Alert
          tone="warning"
          action={
            can.reopen ? (
              <Button size="sm" variant="secondary" onClick={() => setDialog('reopen')}>
                Reopen setup
              </Button>
            ) : undefined
          }
        >
          {exam.lockText ?? 'Marks entry has started. Ask the Principal to reopen the setup.'}
        </Alert>
      )}
      {exam?.reopen && <Alert tone="info">{`Reopened by ${exam.reopen.by} on ${formatDate(exam.reopen.at)}: ${exam.reopen.reason}.`}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}
      {warnings.length > 0 && (
        <Alert tone="warning" title="Saved, with a note">
          <ul className={page.list}>
            {warnings.map((w) => (
              <li key={`${w.code}-${w.message}`} className={page.listItem}>
                {w.message}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <div className={setup.top}>
        <div className={page.stack}>
          <ExamForm draft={draft} errors={errors} options={options} disabled={formDisabled} structLocked={locked} lockText={exam?.lockText ?? null} onChange={change} onToggleClass={toggleClass} />
          <div className={page.saveBar}>
            <div className={page.buttons}>
              {!exam && (
                <ButtonLink variant="secondary" to={examsPath(schoolId, `year=${yearId}`)}>
                  Cancel
                </ButtonLink>
              )}
              {exam && (
                <Button variant="dangerSoft" disabled={!can.delete || saving} onClick={() => setDialog('delete')}>
                  Delete exam
                </Button>
              )}
              <Button loading={saving} disabled={!can.edit || (!!exam && !formDirty)} onClick={() => void saveExam()}>
                Save
              </Button>
            </div>
            {reason && <p className={page.small}>{reason}</p>}
            {exam && !can.delete && exam.deleteReason && <p className={page.small}>{exam.deleteReason}</p>}
            {(formDirty || papersDirty) && <p className={page.small}>You have changes that are not saved.</p>}
          </div>
        </div>

        {exam && (
          <Card title="Counts in term as">
            <div className={page.stack}>
              <p>{exam.countsInTerm}</p>
              {exam.formulaText.length > 0 && (
                <ul className={setup.linesList}>
                  {exam.formulaText.map((t) => (
                    <li key={t} className={page.listItem}>
                      {t}
                    </li>
                  ))}
                </ul>
              )}
              {exam.formulaText.length === 0 && <p className={page.muted}>Not in the term formula</p>}
              <Link className={page.link} to={formulaTo}>
                Open Term formula
              </Link>
            </div>
          </Card>
        )}
      </div>

      {exam ? (
        <Card title="Papers">
          <div className={page.stack}>
            <p className={page.muted}>One paper for every subject that is examined with marks. Split a paper into components when marks are entered in parts, for example Theory 80 and Practical 20.</p>
            {papersError && <Alert tone="danger">{papersError}</Alert>}
            <PapersEditor
              classPapers={classPapers}
              drafts={paperEdits}
              defaultMax={exam.defaultMax}
              limits={limits}
              disabled={!can.editPapers || savingPapers}
              reason={paperReason}
              problems={problems}
              onChange={changePaper}
            />
            <div className={page.saveBar}>
              <div className={page.buttons}>
                <Button loading={savingPapers} disabled={!can.editPapers || !papersDirty} onClick={() => void savePaperRows()}>
                  Save papers
                </Button>
              </div>
              <p className={page.small}>{`${plural(included.length, 'paper')}, ${withComponents} with components.`}</p>
              {paperReason && <p className={page.small}>{paperReason}</p>}
            </div>
          </div>
        </Card>
      ) : (
        <p className={page.muted}>The papers appear after the exam is saved: one for every subject that is examined with marks.</p>
      )}

      {removeAsk && (
        <RemoveClassDialog
          label={removeAsk.label}
          papers={removeAsk.papers}
          onCancel={() => setRemoveAsk(null)}
          onConfirm={() => {
            change({ classIds: draft.classIds.filter((c) => c !== removeAsk.classId) });
            setRemoveAsk(null);
          }}
        />
      )}
      {dialog === 'delete' && exam && (
        <DeleteExamDialog
          schoolId={schoolId}
          examId={exam.id}
          name={exam.name}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            toast('Exam deleted.');
            allow();
            navigate(examsPath(schoolId, `year=${yearId}`), { replace: true });
          }}
        />
      )}
      {dialog === 'reopen' && exam && <ReopenDialog schoolId={schoolId} examId={exam.id} name={exam.name} limits={limits} onClose={() => setDialog(null)} />}
      {leaveModal}
    </div>
  );
}
