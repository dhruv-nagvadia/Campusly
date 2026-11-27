import { Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useNavigate } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { DropWarningDto, SyllabusDetailDto } from '@/api/dto/syllabus';
import { useChangeSyllabusMutation, useDeleteSyllabusMutation, usePublishSyllabusMutation, useSaveSyllabusStructureMutation } from '@/api/endpoints/syllabus';
import { Alert, Badge, Button, ButtonLink, Modal, PageHeader, Tabs, TextField, useToast } from '@/components/ui';
import { focusFirstError, serverFields, type FormErrors } from '@/features/students/forms';
import { id } from '@/lib/ids';
import { countsOf, diffOps, dropNotes, mapChapter, problemsOf, suggestPeriods, toInput, keyedFields, toTree, type ETree } from '../tree';
import { importPath, plannerPath, plural, sourceText, STATE_LABEL, STATE_TONE, subjectTitle } from '../syllabusUi';
import { ChangeLog } from './ChangeLog';
import { ChangeReasonModal } from './ChangeReasonModal';
import { PublishChecklist } from './PublishChecklist';
import { SyllabusSheetButtons, SyllabusSheetPrint } from './ReportSyllabusSheet';
import { DroppedChapters, SyllabusTree } from './SyllabusTree';
import styles from '../syllabusTree.module.css';

type Notice = { tone: 'success' | 'info' | 'warning'; text: string; extra: string[] };

const dropWarnings = (e: unknown): DropWarningDto[] | null => {
  const list = isApiError(e) ? e.data.details?.chapters : undefined;
  if (!Array.isArray(list)) return null;
  const out: DropWarningDto[] = [];
  for (const w of list) {
    if (typeof w === 'object' && w !== null && 'chapterId' in w && 'chapterName' in w && 'divisions' in w) out.push({ chapterId: String(w.chapterId), chapterName: String(w.chapterName), divisions: Number(w.divisions) });
  }
  return out;
};

/** Flow 14c-1, screen c2: header, totals, the tree (Draft: edit and save; Published: reasoned changes), the Publish checklist and the change log. */
export function EditorView({ schoolId, detail }: { schoolId: string; detail: SyllabusDetailDto }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [saveStructure, { isLoading: saving }] = useSaveSyllabusStructureMutation();
  const [publish, { isLoading: publishing }] = usePublishSyllabusMutation();
  const [remove, { isLoading: deleting }] = useDeleteSyllabusMutation();
  const [change, { isLoading: changing }] = useChangeSyllabusMutation();

  const draft = detail.status === 'draft';
  const base = useMemo(() => toTree(detail.units), [detail]);
  const termIds = useMemo(() => new Set(detail.terms.map((t) => t.id)), [detail.terms]);
  const [edit, setEdit] = useState<ETree | null>(null);
  const [editing, setEditing] = useState(false);
  // After a save the edited tree stays on screen until the refetch brings the saved one (no flash of the old values).
  const [savedFrom, setSavedFrom] = useState<SyllabusDetailDto | null>(null);
  const tree = edit ?? base;
  const dirty = edit !== null && savedFrom === null && JSON.stringify(edit) !== JSON.stringify(base);
  useEffect(() => {
    if (savedFrom && detail !== savedFrom) {
      setEdit(null);
      setSavedFrom(null);
    }
  }, [detail, savedFrom]);
  const editable = draft ? detail.can.editDraft : editing && detail.can.change;

  const [tab, setTab] = useState('structure');
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reveal, setReveal] = useState<{ key: string; n: number } | null>(null);
  const [expandAll, setExpandAll] = useState({ open: true, n: 0 });
  const [dialog, setDialog] = useState<'publish' | 'delete' | 'reason' | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [serverWarnings, setServerWarnings] = useState<DropWarningDto[] | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [yearly, setYearly] = useState('');
  const [suggested, setSuggested] = useState<string | null>(null);
  const requestId = useRef(id('syl'));

  const problems = useMemo(() => problemsOf(tree, termIds, !draft), [tree, termIds, draft]);
  const errors: FormErrors = { ...serverErrors, ...(tried ? problems.fields : {}) };
  const planned = useMemo(() => (draft || !edit ? [] : diffOps(base, edit)), [draft, base, edit]);
  const counts = draft || editing ? countsOf(tree) : { ...detail.totals };

  const leaving = useRef(false);
  const blocker = useBlocker(() => dirty && !leaving.current);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const edited = (next: ETree) => {
    setEdit(next);
    setSavedFrom(null);
    setServerErrors({});
    setFormError(null);
    setSuggested(null);
  };
  const discard = () => {
    setEdit(null);
    setSavedFrom(null);
    setEditing(false);
    setTried(false);
    setServerErrors({});
    setFormError(null);
    setSuggested(null);
  };

  /* ---------- Draft: save, publish, delete ---------- */

  const saveDraft = async () => {
    setTried(true);
    setFormError(null);
    if (problems.limit) return setFormError(problems.limit);
    if (Object.keys(problems.fields).length > 0) return focusFirstError();
    try {
      const done = await saveStructure({ schoolId, syllabusId: detail.id, body: { units: toInput(tree), clientRequestId: requestId.current } }).unwrap();
      requestId.current = id('syl');
      toast(done.message);
      setSavedFrom(detail);
      setTried(false);
      setServerErrors({});
    } catch (e) {
      requestId.current = id('syl');
      if (errorCode(e) === 'SYLLABUS_PUBLISHED') return setStale(true);
      const fields = serverFields(e);
      if (fields) {
        const keyed = keyedFields(tree, fields);
        setServerErrors(keyed);
        setFormError(Object.keys(keyed).length === 0 ? errorMessage(e) : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const doPublish = async () => {
    setDialogError(null);
    try {
      const done = await publish({ schoolId, syllabusId: detail.id }).unwrap();
      toast(done.message);
      setDialog(null);
      setNotice({ tone: 'success', text: done.message, extra: done.divisionsNoTeacher.length > 0 ? [`${done.divisionsNoTeacher.join(', ')} ${done.divisionsNoTeacher.length === 1 ? 'has' : 'have'} no teacher allotted. The syllabus is published anyway.`] : [] });
    } catch (e) {
      setDialogError(errorMessage(e));
    }
  };

  const doDelete = async () => {
    setDialogError(null);
    try {
      const done = await remove({ schoolId, syllabusId: detail.id }).unwrap();
      toast(done.message);
      leaving.current = true;
      navigate(plannerPath(schoolId));
    } catch (e) {
      setDialogError(errorMessage(e));
    }
  };

  /* ---------- Published: reasoned changes ---------- */

  const startChanges = () => {
    setTried(true);
    setNotice(null);
    if (problems.limit) return setFormError(problems.limit);
    if (Object.keys(problems.fields).length > 0) return focusFirstError();
    if (planned.length === 0) return setNotice({ tone: 'info', text: 'You have not changed anything yet.', extra: [] });
    setServerWarnings(null);
    setReasonError(null);
    setDialogError(null);
    setDialog('reason');
  };

  const submitChanges = async (reason: string, confirm: boolean) => {
    setDialogError(null);
    setReasonError(null);
    try {
      const done = await change({ schoolId, syllabusId: detail.id, body: { reason, ops: planned.map((p) => p.op), ...(confirm ? { confirm: true } : {}), clientRequestId: requestId.current } }).unwrap();
      requestId.current = id('syl');
      toast(done.message);
      setDialog(null);
      setSavedFrom(detail);
      setEditing(false);
      setTried(false);
      setNotice({ tone: done.orderChangedDivisions.length > 0 ? 'warning' : 'success', text: done.message, extra: done.orderChangedDivisions.length > 0 ? [`The order changed in ${done.orderChangedDivisions.join(', ')}. Please check the planned dates.`] : [] });
    } catch (e) {
      requestId.current = id('syl');
      const code = errorCode(e);
      if (code === 'CONFIRM_REQUIRED') {
        setServerWarnings(dropWarnings(e) ?? []);
        return;
      }
      if (code === 'SYLLABUS_NOT_PUBLISHED') {
        setDialog(null);
        return setStale(true);
      }
      const fields = serverFields(e);
      if (fields?.reason) return setReasonError(fields.reason);
      if (fields) {
        const keyed = keyedFields(tree, fields);
        if (Object.keys(keyed).length > 0) {
          setServerErrors(keyed);
          setDialog(null);
          setTried(true);
          return focusFirstError();
        }
      }
      setDialogError(errorMessage(e));
    }
  };

  /* ---------- small page helpers ---------- */

  const publishBlock = !detail.can.publish ? detail.readOnlyReason : dirty ? 'Save your changes first.' : detail.publishProblems.length > 0 ? 'Fix the points in the Publish checklist first.' : null;
  const title = subjectTitle(detail);
  const planner = plannerPath(schoolId);
  const reason = detail.readOnlyReason;

  const suggest = () => {
    const n = Number(yearly.trim());
    if (!/^\d+$/.test(yearly.trim()) || n < 1) return setSuggested('Enter the yearly periods as a whole number.');
    const result = suggestPeriods(tree, n);
    if (result.filled === 0) return setSuggested('Every chapter already has periods.');
    edited(result.tree);
    setSuggested(`${plural(result.filled, 'chapter')} filled. Check the numbers, then save the draft.`);
  };

  const actions = draft ? (
    <div className={styles.headerActions}>
      {detail.can.editDraft ? (
        <ButtonLink variant="secondary" to={importPath(schoolId, detail.classId, detail.subjectId, detail.stream)} iconLeft={<Upload size={16} aria-hidden="true" />}>
          Import into this draft
        </ButtonLink>
      ) : (
        <Button variant="secondary" disabled iconLeft={<Upload size={16} aria-hidden="true" />}>
          Import into this draft
        </Button>
      )}
      <Button variant="dangerSoft" disabled={!detail.can.delete} onClick={() => (setDialogError(null), setDialog('delete'))}>
        Delete draft
      </Button>
      <Button disabled={publishBlock !== null} onClick={() => (setDialogError(null), setDialog('publish'))}>
        Publish
      </Button>
    </div>
  ) : editing ? (
    <div className={styles.headerActions}>
      <Button variant="secondary" onClick={discard} disabled={changing}>
        Cancel editing
      </Button>
      <Button onClick={startChanges} disabled={!detail.can.change}>
        Save changes
      </Button>
    </div>
  ) : (
    <div className={styles.headerActions}>
      <Button disabled={!detail.can.change} onClick={() => (setEditing(true), setNotice(null), setTab('structure'))}>
        Edit published syllabus
      </Button>
    </div>
  );

  const source = sourceText(detail.source, detail.sourceName);

  return (
    <>
    <div className={`${styles.page} no-print`}>
      <PageHeader
        title={`${title}, ${detail.classLabel}`}
        breadcrumb={[{ label: 'Syllabus planner', to: planner }, { label: `${detail.classLabel} ${title}` }]}
        subtitle={
          <span className={styles.subtitleLine}>
            <Badge tone={STATE_TONE[detail.status]}>{STATE_LABEL[detail.status]}</Badge>
            <span>{`Academic year ${detail.yearLabel}`}</span>
            {!draft && <span>{`Version ${detail.version}`}</span>}
            {source && <span>{source}</span>}
          </span>
        }
        actions={
          <>
            {actions}
            <div className={styles.headerActions}>
              <SyllabusSheetButtons schoolId={schoolId} detail={detail} />
            </div>
          </>
        }
      />
      {reason && <Alert tone="info">{reason}</Alert>}
      {!reason && draft && <Alert tone="info">Teachers do not see this until you publish.</Alert>}
      {!reason && !draft && !editing && <Alert tone="info">Teachers see this syllabus. Every change needs a reason and is written to the change log.</Alert>}
      {editing && (
        <Alert tone="warning" title="You are editing a published syllabus.">
          Nothing is saved until you press Save changes.
        </Alert>
      )}
      {!draft && detail.divisionsNoTeacher.length > 0 && <p className={styles.muted}>{`No teacher allotted yet: ${detail.divisionsNoTeacher.join(', ')}.`}</p>}
      {stale && (
        <Alert tone="warning" title="This syllabus changed meanwhile.">
          Reload to see the latest version. Your edits on this page are not saved.
          <div>
            <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
              Reload
            </Button>
          </div>
        </Alert>
      )}
      {notice && (
        <Alert tone={notice.tone}>
          {notice.text}
          {notice.extra.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </Alert>
      )}
      {formError && <Alert tone="danger">{formError}</Alert>}
      {publishBlock && draft && <p className={styles.reason}>{publishBlock}</p>}

      <ul className={styles.totals} aria-label="Totals">
        {[
          ['Units', counts.units],
          ['Chapters', counts.chapters],
          ['Topics', counts.topics],
          ['Outcomes', counts.outcomes],
          ['Planned periods', counts.periods],
        ].map(([label, value]) => (
          <li key={label} className={styles.total}>
            <span className={styles.totalLabel}>{label}</span>
            <span className={styles.totalValue}>{(value as number).toLocaleString('en-IN')}</span>
          </li>
        ))}
      </ul>

      <Tabs
        label="Syllabus"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'structure', label: 'Structure' },
          { id: 'log', label: 'Change log', count: detail.changes.length },
        ]}
      />

      {tab === 'log' ? (
        <ChangeLog changes={detail.changes} />
      ) : (
        <div className={styles.stack}>
          {draft && <PublishChecklist problems={detail.publishProblems} dirty={dirty} tree={base} onReveal={(key) => setReveal({ key, n: (reveal?.n ?? 0) + 1 })} />}
          <div className={styles.toolbar}>
            {draft && detail.can.editDraft && (
              <div className={styles.toolbarGroup}>
                <Button onClick={() => void saveDraft()} loading={saving} disabled={!dirty}>
                  Save draft
                </Button>
                <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
                  Discard changes
                </Button>
              </div>
            )}
            <div className={styles.toolbarGroup}>
              <Button variant="secondary" onClick={() => setExpandAll((s) => ({ open: true, n: s.n + 1 }))}>
                Expand all
              </Button>
              <Button variant="secondary" onClick={() => setExpandAll((s) => ({ open: false, n: s.n + 1 }))}>
                Collapse all
              </Button>
            </div>
            {draft && editable && (
              <div className={styles.suggest}>
                <TextField className={styles.suggestField} label="Yearly periods for this subject" inputMode="numeric" value={yearly} onChange={(e) => setYearly(e.target.value.replace(/[^\d]/g, ''))} autoComplete="off" />
                <Button variant="secondary" onClick={suggest}>
                  Suggest periods
                </Button>
              </div>
            )}
          </div>
          {dirty && draft && <p className={styles.small}>You have changes that are not saved.</p>}
          {suggested && <p className={styles.small}>{suggested}</p>}
          <SyllabusTree
            tree={tree}
            base={base}
            onChange={edited}
            editable={editable}
            draft={draft}
            errors={errors}
            terms={detail.terms}
            limits={detail.limits}
            reveal={reveal}
            expandAll={expandAll}
          />
          {!draft && <DroppedChapters tree={tree} base={base} editable={editable} onUndo={(key) => edited(mapChapter(tree, key, (c) => ({ ...c, status: 'active' })))} />}
        </div>
      )}

      <Modal
        open={dialog === 'publish'}
        onClose={() => setDialog(null)}
        locked={publishing}
        title={`Publish the syllabus of ${detail.classLabel} ${title}?`}
        description={`Every division of ${detail.classLabel} gets this syllabus. The teachers of ${detail.subjectName} are told to set planned dates.`}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={publishing}>
              Not yet
            </Button>
            <Button loading={publishing} onClick={() => void doPublish()}>
              Publish
            </Button>
          </div>
        }
      >
        {dialogError && <Alert tone="danger">{dialogError}</Alert>}
      </Modal>

      <Modal
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        locked={deleting}
        title={`Delete the Draft syllabus of ${detail.classLabel} ${title}?`}
        description={`Its ${plural(detail.totals.chapters, 'chapter')} are removed. This cannot be undone.`}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={deleting}>
              Keep the draft
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void doDelete()}>
              Delete draft
            </Button>
          </div>
        }
      >
        {dialogError && <Alert tone="danger">{dialogError}</Alert>}
      </Modal>

      {dialog === 'reason' && (
        <ChangeReasonModal
          changes={planned}
          drops={edit ? dropNotes(base, edit) : []}
          serverWarnings={serverWarnings}
          saving={changing}
          error={dialogError}
          reasonServerError={reasonError}
          onSubmit={(r, confirm) => void submitChanges(r, confirm)}
          onClose={() => setDialog(null)}
        />
      )}

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to this syllabus are not saved."
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => blocker.reset?.()}>
              Stay here
            </Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Leave and discard
            </Button>
          </div>
        }
      />
    </div>
    <SyllabusSheetPrint detail={detail} />
    </>
  );
}
