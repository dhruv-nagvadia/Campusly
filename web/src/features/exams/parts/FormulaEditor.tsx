import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { FormulaDto } from '@/api/dto/exams';
import { useDeleteTermFormulaMutation, useMarkFormulaReadyMutation, useSaveTermFormulaMutation } from '@/api/endpoints/exams';
import { Alert, Badge, Button, Card, Modal, Select, TextArea, TextField, useToast } from '@/components/ui';
import { EXAM_TEXTS, ROUND_TO_LABELS, ROUND_TO_VALUES, SETUP_STATUS_LABELS, type RoundTo } from '@/domain/exams';
import { focusFirstError, serverFields } from '@/features/students/forms';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { digitsOnly, gradingPath, SETUP_TONE } from '../examsUi';
import { FormulaCalculator } from './FormulaCalculator';
import { FormulaLines } from './FormulaLines';
import { useLeaveGuard } from './LeaveGuard';
import { draftOfFormula, formulaProblems, lineOfChoice, saveInputOf, shapeOf, weightText, type FormulaDraft } from './formulaDraft';
import styles from '../formula.module.css';
import page from '../exams.module.css';

const KNOWN = ['termTotal', 'roundTo', 'lines', 'reason'];

/** a5: the formula card of one group and term (or the year): total, rounding, lines, weights, counts, scale, buttons, and the calculator beside or below. */
export function FormulaEditor({ schoolId, yearId, formula, readOnlyOnPage }: { schoolId: string; yearId: string; formula: FormulaDto; readOnlyOnPage: string | null }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveTermFormulaMutation();
  const [markReady, { isLoading: readying }] = useMarkFormulaReadyMutation();
  const [remove, { isLoading: deleting }] = useDeleteTermFormulaMutation();
  const base = draftOfFormula(formula);
  const [edit, setEdit] = useState<FormulaDraft | null>(null);
  const draft = edit ?? base;
  const [started, setStarted] = useState(formula.id !== null);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [needReason, setNeedReason] = useState(false);
  const [deleteAsk, setDeleteAsk] = useState(false);
  const dirty = edit !== null && JSON.stringify(edit) !== JSON.stringify(base);
  const busy = saving || readying || deleting;
  const { modal } = useLeaveGuard(dirty, busy);
  const disabled = !formula.can.edit || busy;
  const reason = formula.can.edit ? null : (formula.readOnlyReason ?? readOnlyOnPage);
  const weights = weightText(draft);
  const shapeChanged = dirty && shapeOf(draft) !== shapeOf(base);
  const goesToDraft = formula.status === 'ready' && shapeChanged && !needReason;
  const errors = { ...serverErrors, ...(tried ? formulaProblems(draft, formula.limits, needReason) : {}) };
  const problemList = dirty ? [] : formula.problems.filter((p) => p.code !== 'WEIGHTS_NOT_100');

  const change = (patch: Partial<FormulaDraft>) => {
    setEdit({ ...draft, ...patch });
    setServerErrors({});
    setFormError(null);
  };

  const submit = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(formulaProblems(draft, formula.limits, needReason)).length > 0) {
      setServerErrors({});
      return focusFirstError();
    }
    try {
      await save({ schoolId, body: saveInputOf(formula, yearId, draft, needReason) }).unwrap();
      setEdit(null);
      setTried(false);
      setNeedReason(false);
      setServerErrors({});
      toast('Formula saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (errorCode(e) === 'REASON_REQUIRED' || fields?.reason) {
        setNeedReason(true);
        setServerErrors({ reason: fields?.reason ?? errorMessage(e) });
        return focusFirstError();
      }
      if (fields) {
        const mapped: Record<string, string> = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          if (KNOWN.includes(name) || /^lines\.\d+\./.test(name)) mapped[name] = msg;
          else rest.push(msg);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const ready = async () => {
    if (!formula.id) return;
    setFormError(null);
    try {
      await markReady({ schoolId, formulaId: formula.id }).unwrap();
      toast(EXAM_TEXTS.readyFormula);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const doDelete = async () => {
    if (!formula.id) return;
    try {
      await remove({ schoolId, formulaId: formula.id }).unwrap();
      setDeleteAsk(false);
      setEdit(null);
      setStarted(false);
      toast('Formula deleted.');
    } catch (e) {
      setDeleteAsk(false);
      setFormError(errorMessage(e));
    }
  };

  if (!started) {
    return (
      <Card>
        <div className={page.stack}>
          <p>{`No formula for ${formula.label} of ${formula.groupName} yet.`}</p>
          {reason && <Alert tone="info">{reason}</Alert>}
          <div className={page.row}>
            <Button disabled={!formula.can.edit} onClick={() => setStarted(true)}>
              Start a formula
            </Button>
            <Link className={page.link} to={`/schools/${schoolId}/exams?dialog=pack&group=${formula.groupId}&year=${yearId}`}>
              Use the board pack
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const readyBlock = !formula.id ? 'Save the formula first.' : !formula.can.ready ? (formula.readyReason ?? EXAM_TEXTS.readyNeedsPrincipal) : dirty ? 'Save your changes first.' : (formula.problems[0]?.message ?? null);
  const deleteBlock = formula.id && !formula.can.delete ? 'Only a Draft formula that is not in use can be deleted.' : null;
  const statusLine =
    formula.status === 'ready' && formula.readyBy && formula.readyAt ? `Ready, marked by ${formula.readyBy} on ${formatDate(formula.readyAt)}` : formula.status === 'none' ? 'Not saved yet' : SETUP_STATUS_LABELS[formula.status];

  return (
    <div className={styles.layout}>
      <Card
        title={`${formula.groupName}, ${formula.label}`}
        actions={
          <span className={page.tags}>
            <Badge tone={formula.status === 'none' ? 'neutral' : SETUP_TONE[formula.status]}>{formula.status === 'none' ? 'No formula' : SETUP_STATUS_LABELS[formula.status]}</Badge>
          </span>
        }
      >
        <div className={page.stack}>
          {reason && <Alert tone="info">{reason}</Alert>}
          {formError && <Alert tone="danger">{formError}</Alert>}
          {goesToDraft && <Alert tone="warning">This formula goes back to Draft. The Principal marks it Ready again.</Alert>}
          {needReason && <Alert tone="warning">Marks entry has started. A change needs a reason and is logged. The formula stays Ready.</Alert>}

          <div className={page.fields}>
            <TextField
              label="Term total"
              required
              inputMode="numeric"
              autoComplete="off"
              value={draft.termTotal}
              disabled={disabled}
              onChange={(e) => change({ termTotal: digitsOnly(e.target.value) })}
              error={errors.termTotal}
              helper={`Whole number, ${formula.limits.totalMin} to ${formula.limits.totalMax}.`}
            />
            <Select
              label="Show totals as"
              value={String(draft.roundTo)}
              disabled={disabled}
              onChange={(e) => change({ roundTo: Number(e.target.value) as RoundTo })}
              options={ROUND_TO_VALUES.map((v) => ({ value: String(v), label: ROUND_TO_LABELS[v] }))}
            />
          </div>

          <FormulaLines
            lines={draft.lines}
            errors={errors}
            choices={formula.choices}
            linesMax={formula.limits.linesMax}
            disabled={disabled}
            onChange={(lines) => change({ lines })}
            onAdd={(c) => change({ lines: [...draft.lines, lineOfChoice(c)] })}
          />
          {errors.lines && (
            <p role="alert" className={page.danger}>
              {errors.lines}
            </p>
          )}

          <p className={cn(styles.weight, weights.ok ? styles.weightGood : styles.weightBad)} aria-live="polite">
            <span>{weights.text}</span>
            {weights.diff && <Badge tone="danger">{weights.diff}</Badge>}
          </p>
          {problemList.length > 0 && (
            <ul className={page.list} aria-label="Problems">
              {problemList.map((p) => (
                <li key={`${p.code}-${p.message}`} className={page.danger}>
                  {p.message}
                </li>
              ))}
            </ul>
          )}

          {formula.examCounts.length > 0 && (
            <div className={page.tight}>
              <p className={page.legend}>Counts in term as</p>
              <ul className={page.list}>
                {formula.examCounts.map((c) => (
                  <li key={c.examId} className={page.listItem}>{`${c.examName}: ${c.text}`}</li>
                ))}
              </ul>
            </div>
          )}

          <p className={page.small}>
            {formula.scheme ? (
              <>
                {'Grades come from '}
                <Link className={page.link} to={gradingPath(schoolId, `year=${yearId}&scheme=${formula.scheme.id}`)}>
                  {formula.scheme.name}
                </Link>
                {` (${SETUP_STATUS_LABELS[formula.scheme.status]}).`}
              </>
            ) : (
              <>
                {'No grading scale for this group yet. '}
                <Link className={page.link} to={gradingPath(schoolId, `year=${yearId}`)}>
                  Open Grading scales
                </Link>
              </>
            )}
          </p>

          {needReason && (
            <TextArea
              label="Reason for the change"
              required
              value={draft.reason}
              maxLength={200}
              disabled={disabled}
              onChange={(e) => change({ reason: e.target.value })}
              error={errors.reason}
              helper={`${draft.reason.trim().length} of 200 characters. At least 10. The change is logged.`}
            />
          )}

          <div className={page.saveBar}>
            <p className={page.small}>{statusLine}</p>
            <div className={page.buttons}>
              {formula.id && (
                <Button variant="dangerSoft" disabled={!formula.can.delete || busy} onClick={() => setDeleteAsk(true)}>
                  Delete formula
                </Button>
              )}
              {formula.status !== 'ready' && (
                <Button variant="secondary" loading={readying} disabled={!!readyBlock || busy} onClick={() => void ready()}>
                  Mark Ready
                </Button>
              )}
              <Button loading={saving} disabled={!formula.can.edit || (!dirty && formula.id !== null) || readying || deleting} onClick={() => void submit()}>
                Save draft
              </Button>
            </div>
            {reason && <p className={page.small}>{reason}</p>}
            {formula.status !== 'ready' && readyBlock && <p className={page.small}>{readyBlock}</p>}
            {deleteBlock && <p className={page.small}>{deleteBlock}</p>}
            {dirty && <p className={page.small}>You have changes that are not saved.</p>}
          </div>
        </div>
      </Card>

      <FormulaCalculator schoolId={schoolId} yearId={yearId} formula={formula} draft={draft} disabledReason={formula.can.calc ? null : 'You can read this formula but not use the calculator.'} />

      <Modal
        open={deleteAsk}
        onClose={() => setDeleteAsk(false)}
        locked={deleting}
        title={`Delete the formula of ${formula.groupName}, ${formula.label}?`}
        description="The lines are removed. This cannot be undone."
        footer={
          <div className={page.footerButtons}>
            <Button variant="secondary" onClick={() => setDeleteAsk(false)} disabled={deleting}>
              Keep formula
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void doDelete()}>
              Delete formula
            </Button>
          </div>
        }
      />
      {modal}
    </div>
  );
}
