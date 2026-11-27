import { History, Pencil, Printer, Undo2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MarkSheetDto, MarkSheetSaveInputDto, MarkSheetSaveResultDto } from '@/api/dto/marks';
import { useExportMarksReportMutation, useSaveMarkSheetMutation } from '@/api/endpoints/marks';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, ButtonLink, EmptyState, PageHeader, useToast } from '@/components/ui';
import { MARKS_ERRORS, MARKS_TEXTS, type MarkCode } from '@/domain/marks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { resultsRemarksPath } from '../../results/resultsUi';
import { marksClassViewPath, marksProgressPath, myMarksPath } from '../../marksUi';
import { newRequestId } from '../marksGridUi';
import { useLeaveGuard } from '../../parts/LeaveGuard';
import { buildGridModel, type Draft } from './markGridModel';
import { MarkCodeHelper } from './MarkCodeHelper';
import { MarkGrid, type MarkGridHandle } from './MarkGrid';
import { MarkSheetBar } from './MarkSheetBar';
import { MarkSheetPrint } from './MarkSheetPrint';
import { MarksBehalfDialog } from './MarksBehalfDialog';
import { MarksChangeDialog, MarksChangesList } from './MarksChange';
import { MarksHistoryDrawer } from './MarksHistoryDrawer';
import { MarksImportDialog } from './MarksImportDialog';
import { MarksSendBackDialog } from './MarksSendBackDialog';
import { SaveNotices } from './SaveNotices';
import page from '../marks.module.css';
import styles from '../marksSheet.module.css';

type Mode = 'draft' | 'submit';
interface Notice {
  tone: 'danger' | 'warning' | 'info';
  text: string;
  retry?: () => void;
}

/** The first cell with no value in reading order, among the students who have not left. */
function firstEmptyKey(sheet: MarkSheetDto): string | null {
  for (const st of sheet.students) {
    if (st.left) continue;
    for (const [i, cell] of st.cells.entries()) if (cell.value === null) return `${st.studentId}:${sheet.components[i]?.id ?? cell.componentId}`;
  }
  return null;
}

/** Codes of an answer that turn the grid read only with the typed marks kept on screen. */
const BLOCKING = new Set(['EXAM_LOCKED', 'NOT_OPEN', 'YEAR_CLOSED', 'NOT_ALLOTTED']);

/** Screen b4 with its dialogs b5 (import), b6 (send back, on behalf) and b15 (history): the grid, the live totals, partial save, submit and correction. */
export function MarkSheetView({ schoolId, data, refetch }: { schoolId: string; data: MarkSheetDto; refetch: () => Promise<MarkSheetDto | undefined> }) {
  const toast = useToast();
  const workspace = useAppSelector(selectActiveWorkspace);
  const schoolName = workspace?.school?.name ?? '';
  const [params, setParams] = useSearchParams();
  const panel = params.get('panel');
  const [save, { isLoading: saving }] = useSaveMarkSheetMutation();
  const [exportReport] = useExportMarksReportMutation();

  const [draft, setDraft] = useState<Draft>({});
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [override, setOverride] = useState<MarkSheetDto | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [result, setResult] = useState<MarkSheetSaveResultDto | null>(null);
  const [pasteNote, setPasteNote] = useState<string | null>(null);
  const [behalfFor, setBehalfFor] = useState<Mode | null>(null);
  const [sendBack, setSendBack] = useState(false);
  const lastFocused = useRef<string | null>(null);
  const gridRef = useRef<MarkGridHandle>(null);
  const retryId = useRef<string | null>(null);
  const behalfReason = useRef<string | null>(null);

  const sheet = override && (override.revision > data.revision || (override.revision === data.revision && override.version > data.version)) ? override : data;
  const model = useMemo(() => buildGridModel(sheet, draft), [sheet, draft]);
  const cells = useMemo(() => new Map(model.rows.flatMap((r) => r.cells).map((c) => [c.key, c])), [model]);
  const changeCount = useMemo(() => model.rows.flatMap((r) => r.cells).filter((c) => c.changed).length, [model]);
  const guard = useLeaveGuard(changeCount > 0, saving);

  const editable = sheet.can.edit && blocked === null;
  const submitted = sheet.status === 'submitted';
  const sheetLabel = `${sheet.divisionLabel} ${sheet.subjectName}${sheet.part !== 'whole' ? ` (${sheet.partLabel})` : ''}`;
  const subtitle = `${sheet.examName}, ${sheet.termName}`;

  /* ----- where "back" goes: the teacher to My marks entry, the exam cell to the board, the class teacher to the class view ----- */
  const isOwner = sheet.can.edit && !sheet.can.enterOnBehalf;
  const isCell = sheet.can.enterOnBehalf || sheet.can.sendBack || (sheet.can.history && !sheet.can.edit);
  const back = isOwner
    ? { label: 'Marks entry', to: myMarksPath(schoolId, `exam=${sheet.examId}`) }
    : isCell
      ? { label: 'Marks entry', to: marksProgressPath(schoolId, `exam=${sheet.examId}&class=${sheet.classId}`) }
      : !sheet.can.history
        ? { label: `${sheet.divisionLabel} marks`, to: marksClassViewPath(schoolId, sheet.divisionId, `exam=${sheet.examId}`) }
        : { label: 'Marks entry', to: myMarksPath(schoolId) };

  /* ----- typing ----- */

  const touch = (key: string) => setTouched((t) => (t.has(key) ? t : new Set(t).add(key)));
  const clearFor = (key: string) => {
    retryId.current = null;
    setNotes((n) => (key in n ? Object.fromEntries(Object.entries(n).filter(([k]) => k !== key)) : n));
    setServerErrors((n) => (key in n ? Object.fromEntries(Object.entries(n).filter(([k]) => k !== key)) : n));
  };
  const onChange = (key: string, text: string) => {
    setDraft((d) => ({ ...d, [key]: text }));
    clearFor(key);
    setPasteNote(null);
  };
  const onBlurCell = (key: string) => {
    touch(key);
    const c = cells.get(key);
    // Half marks on: 35.3 becomes 35.5 as the person leaves the cell, with a quiet note.
    if (c?.rounded) {
      const { typed, stored } = c.rounded;
      setDraft((d) => ({ ...d, [key]: stored }));
      setNotes((n) => ({ ...n, [key]: MARKS_TEXTS.rounded(typed, stored) }));
    }
  };
  const onInsertCode = (code: MarkCode) => {
    const key = lastFocused.current;
    if (!key || !editable) return;
    onChange(key, code);
    touch(key);
    gridRef.current?.focus(key);
  };
  const onPaste = (startKey: string, text: string) => {
    const lines = text.replace(/\r/g, '').split('\n');
    while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') lines.pop();
    const grid = model.rows.filter((r) => r.active);
    const start = grid.findIndex((r) => r.cells.some((c) => c.key === startKey));
    const startCol = grid[start]?.cells.findIndex((c) => c.key === startKey) ?? 0;
    if (start < 0) return;
    const next: Draft = {};
    let values = 0;
    let leftOut = 0;
    lines.forEach((line, i) => {
      line.split('\t').forEach((raw, j) => {
        if (j + startCol >= sheet.components.length) return;
        values += 1;
        const target = grid[start + i]?.cells[startCol + j];
        if (target) next[target.key] = raw.trim().toUpperCase().slice(0, 6);
        else leftOut += 1;
      });
    });
    setDraft((d) => ({ ...d, ...next }));
    retryId.current = null;
    setTouched((t) => new Set([...t, ...Object.keys(next)]));
    setPasteNote(leftOut > 0 ? `Pasted ${values} values. ${leftOut} were left out because the sheet has no more students.` : `Pasted ${values} values.`);
  };

  /* ----- saving ----- */

  const run = async (mode: Mode, reason?: string): Promise<void> => {
    setNotice(null);
    setResult(null);
    setPasteNote(null);
    setShowAll(true);
    const first = model.invalid[0];
    if (first) {
      setNotice({ tone: 'danger', text: model.invalid.length === 1 ? 'One mark is not valid. Fix it and save again.' : `${model.invalid.length} marks are not valid. Fix them and save again.` });
      gridRef.current?.focus(first.key);
      return;
    }
    if (mode === 'submit' && !submitted && model.emptyStudents > 0) {
      setNotice({ tone: 'warning', text: MARKS_TEXTS.studentsWithoutMarks(model.emptyStudents) });
      if (model.firstEmptyKey) gridRef.current?.focus(model.firstEmptyKey);
      return;
    }
    if (mode === 'draft' && model.changed.length === 0) {
      toast(MARKS_TEXTS.nothingChanged);
      return;
    }
    if (sheet.can.enterOnBehalf && !sheet.behalf && !reason && !behalfReason.current) {
      setBehalfFor(mode);
      return;
    }
    const sent = model.changed;
    const body: MarkSheetSaveInputDto = {
      cells: sent,
      submit: mode === 'submit' && !submitted ? true : undefined,
      onBehalfReason: sheet.behalf ? undefined : (reason ?? behalfReason.current ?? undefined),
      baseRevision: sheet.revision,
      clientRequestId: retryId.current ?? newRequestId(),
      clientSavedAt: Date.now(),
    };
    try {
      const res = await save({ schoolId, sheetId: sheet.id, body }).unwrap();
      retryId.current = null;
      behalfReason.current = null;
      setOverride(res.sheet);
      setDraft({});
      setTouched(new Set());
      setShowAll(false);
      setServerErrors({});
      setNotes(Object.fromEntries(res.rounded.map((r) => [`${r.studentId}:${r.componentId}`, MARKS_TEXTS.rounded(r.typed, String(r.stored))])));
      setResult(res);
      toast(res.message || (res.correction ? MARKS_TEXTS.correctionSaved : res.submitted ? MARKS_TEXTS.submitted : res.changed === 0 ? MARKS_TEXTS.nothingChanged : MARKS_TEXTS.draftSaved));
    } catch (e) {
      if (!isApiError(e)) {
        retryId.current = body.clientRequestId;
        setNotice({ tone: 'danger', text: errorMessage(e), retry: () => void run(mode, reason) });
        return;
      }
      const { code, fields } = e.data;
      if (code === 'INVALID_VALUE' && fields) {
        const next: Record<string, string> = {};
        for (const [name, message] of Object.entries(fields)) {
          const n = /^cells\.(\d+)\./.exec(name)?.[1];
          const c = n !== undefined ? sent[Number(n)] : undefined;
          if (c) next[`${c.studentId}:${c.componentId}`] = message;
        }
        setServerErrors(next);
        setNotice({ tone: 'danger', text: e.data.message });
        const firstKey = Object.keys(next)[0];
        if (firstKey) gridRef.current?.focus(firstKey);
      } else if (code === 'STUDENTS_WITHOUT_MARKS') {
        // The typed marks were kept as a draft (MD5): show them and go to the first empty cell.
        try {
          const fresh = await refetch();
          if (fresh) {
            setOverride(fresh);
            const emptyKey = firstEmptyKey(fresh);
            if (emptyKey) window.setTimeout(() => gridRef.current?.focus(emptyKey), 0);
          }
          setDraft({});
          setTouched(new Set());
        } catch {
          // The marks stay on screen and the next save sends them again.
        }
        setNotice({ tone: 'warning', text: e.data.message });
      } else if (code === 'ON_BEHALF_REASON_REQUIRED') {
        setBehalfFor(mode);
      } else if (BLOCKING.has(code)) {
        setBlocked(e.data.message);
        setNotice({ tone: 'danger', text: e.data.message });
      } else {
        setNotice({ tone: 'danger', text: e.data.message });
      }
    }
  };

  const print = async () => {
    try {
      await exportReport({ schoolId, body: { kind: 'sheet', examId: sheet.examId, classId: sheet.classId, sheetId: sheet.id, format: 'print', clientRequestId: newRequestId() } }).unwrap();
    } catch (e) {
      toast(errorMessage(e));
      return;
    }
    window.print();
  };

  const setPanel = (p: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (p) next.set('panel', p);
        else next.delete('panel');
        return next;
      },
      { replace: true },
    );

  /* ----- banner: one at a time, by priority ----- */

  const banner = ((): { tone: 'info' | 'warning'; text: string } | null => {
    if (sheet.status === 'locked') return { tone: 'info', text: sheet.readOnlyReason ?? MARKS_TEXTS.lockedSheet };
    if (!sheet.open) return { tone: 'warning', text: MARKS_TEXTS.notOpen };
    if (sheet.valuesHidden) return { tone: 'info', text: sheet.readOnlyReason ?? MARKS_TEXTS.classTeacherDraftHidden };
    if (sheet.readOnlyReason && !sheet.can.edit) return { tone: sheet.readOnlyReason === MARKS_TEXTS.closedYear ? 'warning' : 'info', text: sheet.readOnlyReason };
    if (sheet.noTeacher && sheet.can.enterOnBehalf) return { tone: 'info', text: 'No teacher is allocated. You can enter the marks on their behalf.' };
    if (submitted && sheet.can.edit) return { tone: 'info', text: MARKS_TEXTS.submittedEditHint };
    return null;
  })();

  const noStudents = sheet.students.length === 0;
  const changeVisible = sheet.can.requestChange === true || (sheet.status === 'locked' && !!sheet.can.requestChangeReason);
  const approvalsTo = workspace?.kind === 'school' && workspace.roleKey !== 'teacher' ? '/school/approvals' : null;
  const importBlockedReason = !sheet.can.import ? (sheet.can.importReason ?? 'You cannot import into this sheet.') : changeCount > 0 ? 'Save your changes before importing.' : blocked;
  const sendBackVisible = sheet.can.sendBack || (sheet.status === 'locked' && !!sheet.can.sendBackReason);

  return (
    <>
      <div className={page.screenPart}>
        <PageHeader
          title={sheetLabel}
          subtitle={subtitle}
          breadcrumb={[{ label: back.label, to: back.to }, { label: sheetLabel }]}
          actions={
            <div className={page.headActions}>
              {sheet.can.import || sheet.can.importReason ? (
                <Button
                  variant="secondary"
                  iconLeft={<Upload size={16} aria-hidden="true" />}
                  disabled={importBlockedReason !== null}
                  title={importBlockedReason ?? undefined}
                  onClick={() => setPanel('import')}
                >
                  Import
                </Button>
              ) : null}
              {sheet.can.history && (
                <Button variant="secondary" iconLeft={<History size={16} aria-hidden="true" />} onClick={() => setPanel('history')}>
                  History
                </Button>
              )}
              {sheet.can.print && (
                <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} disabled={noStudents} onClick={() => void print()}>
                  Print
                </Button>
              )}
              {changeVisible && (
                <Button
                  variant="secondary"
                  iconLeft={<Pencil size={16} aria-hidden="true" />}
                  disabled={!sheet.can.requestChange}
                  title={sheet.can.requestChange ? undefined : (sheet.can.requestChangeReason ?? undefined)}
                  onClick={() => setPanel('change')}
                >
                  Request a change
                </Button>
              )}
              {sendBackVisible && (
                <Button variant="secondary" iconLeft={<Undo2 size={16} aria-hidden="true" />} disabled={!sheet.can.sendBack} title={sheet.can.sendBack ? undefined : (sheet.can.sendBackReason ?? undefined)} onClick={() => setSendBack(true)}>
                  Send back
                </Button>
              )}
            </div>
          }
        />
        <MarkSheetBar sheet={sheet} />

        {banner && (
          <Alert
            tone={banner.tone}
            action={
              sheet.status === 'locked' ? (
                <ButtonLink to={resultsRemarksPath(schoolId, `exam=${sheet.examId}&division=${sheet.divisionId}&subject=${sheet.subjectId}`)} variant="secondary" size="sm">
                  Subject remarks
                </ButtonLink>
              ) : undefined
            }
          >
            {banner.text}
          </Alert>
        )}
        {notice && (
          <Alert
            tone={notice.tone}
            action={
              notice.retry ? (
                <Button variant="secondary" size="sm" loading={saving} onClick={notice.retry}>
                  Try again
                </Button>
              ) : undefined
            }
          >
            {notice.text}
          </Alert>
        )}
        {pasteNote && <Alert tone="info">{pasteNote}</Alert>}
        {result && <SaveNotices result={result} />}

        {noStudents ? (
          <EmptyState title={MARKS_TEXTS.noStudents} />
        ) : (
          <>
            {editable && <MarkCodeHelper disabled={saving} onInsert={onInsertCode} />}
            <div className={saving ? page.busy : undefined} aria-busy={saving || undefined}>
              <MarkGrid
                sheet={sheet}
                model={model}
                editable={editable && !saving}
                touched={touched}
                showAllErrors={showAll}
                serverErrors={serverErrors}
                notes={notes}
                onChange={onChange}
                onBlurCell={onBlurCell}
                onFocusCell={(k) => {
                  lastFocused.current = k;
                }}
                onPaste={onPaste}
                handleRef={gridRef}
              />
            </div>
            {editable && <p className={styles.hint}>Use the arrow keys to move between cells. Enter moves down.</p>}
            {!sheet.valuesHidden && <p className={styles.entered}>{MARKS_TEXTS.footer(model.entered, model.students)}</p>}
            {sheet.changes && <MarksChangesList changes={sheet.changes} approvalsTo={approvalsTo} />}

            {editable ? (
              <div className={styles.actionBar}>
                <div className={styles.actionRow}>
                  <p className={styles.unsaved} aria-live="polite">
                    {changeCount > 0 ? `${changeCount} ${changeCount === 1 ? 'change' : 'changes'} not saved` : ''}
                  </p>
                  <div className={styles.actionButtons}>
                    {submitted ? (
                      <Button loading={saving} disabled={changeCount === 0} title={changeCount === 0 ? 'Change a mark first.' : undefined} onClick={() => void run('draft')}>
                        Save correction
                      </Button>
                    ) : (
                      <>
                        <Button variant="secondary" loading={saving} disabled={changeCount === 0} title={changeCount === 0 ? 'Nothing to save yet.' : undefined} onClick={() => void run('draft')}>
                          Save draft
                        </Button>
                        <Button loading={saving} onClick={() => void run('submit')}>
                          Submit
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className={styles.small}>{blocked ?? sheet.readOnlyReason ?? MARKS_ERRORS.READ_ONLY.message}</p>
            )}
          </>
        )}
      </div>

      <MarkSheetPrint sheet={sheet} schoolName={schoolName} />

      {panel === 'import' && sheet.can.import && changeCount === 0 && (
        <MarksImportDialog
          schoolId={schoolId}
          sheetId={sheet.id}
          sheetLabel={sheetLabel}
          ownerName={sheet.owner?.name ?? null}
          behalfNeeded={sheet.can.enterOnBehalf && !sheet.behalf}
          onClose={() => setPanel(null)}
          onDone={(res) => {
            setOverride(res.sheet);
            setPanel(null);
            toast(res.message || MARKS_TEXTS.importRead(res.marksImported, res.fileName));
          }}
        />
      )}
      {panel === 'change' && sheet.can.requestChange && (
        <MarksChangeDialog
          schoolId={schoolId}
          sheet={sheet}
          studentId={params.get('student')}
          recheckId={params.get('recheck')}
          onClose={() => setPanel(null)}
          onDone={() => {
            setPanel(null);
            void refetch()
              .then((fresh) => fresh && setOverride(fresh))
              .catch(() => undefined);
          }}
        />
      )}
      {panel === 'history' && sheet.can.history && <MarksHistoryDrawer schoolId={schoolId} sheetId={sheet.id} onClose={() => setPanel(null)} />}
      {sendBack && (
        <MarksSendBackDialog
          schoolId={schoolId}
          sheetId={sheet.id}
          sheetLabel={sheetLabel}
          teacherName={sheet.owner?.name ?? null}
          onClose={() => setSendBack(false)}
          onDone={() => {
            setSendBack(false);
            void refetch()
              .then((fresh) => fresh && setOverride(fresh))
              .catch(() => undefined);
          }}
        />
      )}
      {behalfFor && (
        <MarksBehalfDialog
          sheetLabel={sheetLabel}
          ownerName={sheet.owner?.name ?? null}
          onClose={() => setBehalfFor(null)}
          onConfirm={(reason) => {
            const mode = behalfFor;
            behalfReason.current = reason;
            setBehalfFor(null);
            void run(mode, reason);
          }}
        />
      )}
      {guard.modal}
    </>
  );
}
