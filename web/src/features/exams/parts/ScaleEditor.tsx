import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { GradingListDto, GradingSchemeDto } from '@/api/dto/exams';
import { useCreateGradingSchemeMutation, useDeleteGradingSchemeMutation, useMarkGradingReadyMutation, useSaveGradingSchemeMutation } from '@/api/endpoints/exams';
import { Alert, Badge, Button, Card, Checkbox, Modal, Select, TextArea, TextField, useToast } from '@/components/ui';
import { hasPassMark, hasRanges } from '@/domain/examGrading';
import { EXAM_TEXTS, GRADING_CHANGE_REASON_MAX, GRADING_CHANGE_REASON_MIN, GRADING_TYPE_LABELS, GRADING_TYPES, SETUP_STATUS_LABELS, type GradingType } from '@/domain/exams';
import { formatDateTime } from '@/lib/format';
import { focusFirstError, serverFields } from '@/features/students/forms';
import { digitsOnly, newRequestId, SETUP_TONE } from '../examsUi';
import { BandsEditor } from './BandsEditor';
import { CoverageBar } from './CoverageBar';
import { useLeaveGuard } from './LeaveGuard';
import {
  bandsOf,
  blankBands,
  draftOfScheme,
  liveProblems,
  newScaleDraft,
  passMarkOf,
  SCALE_FIELDS,
  saveInputOf,
  scaleProblems,
  shapeOf,
  type ScaleDraft,
} from './gradingDraft';
import styles from '../grading.module.css';
import page from '../exams.module.css';

interface Props {
  schoolId: string;
  yearId: string;
  /** Null: a new scale that is not saved yet (Start from scratch). */
  scheme: GradingSchemeDto | null;
  fresh: { name: string; type: GradingType };
  data: GradingListDto;
  onCreated: (id: string, allow: () => void) => void;
  onDeleted: (allow: () => void) => void;
  onClose: () => void;
}

/** a4: the editor of one scale: name, type, bands with the coverage bar, pass mark, groups, the reason (in use), Save, Mark Ready, Delete. */
export function ScaleEditor({ schoolId, yearId, scheme, fresh, data, onCreated, onDeleted, onClose }: Props) {
  const toast = useToast();
  const [create, { isLoading: creating }] = useCreateGradingSchemeMutation();
  const [save, { isLoading: updating }] = useSaveGradingSchemeMutation();
  const [markReady, { isLoading: readying }] = useMarkGradingReadyMutation();
  const [remove, { isLoading: deleting }] = useDeleteGradingSchemeMutation();
  const requestId = useState(newRequestId)[0];
  const base = scheme ? draftOfScheme(scheme) : newScaleDraft(fresh.name, fresh.type);
  const [edit, setEdit] = useState<ScaleDraft | null>(null);
  const draft = edit ?? base;
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [typeAsk, setTypeAsk] = useState<GradingType | null>(null);
  const [deleteAsk, setDeleteAsk] = useState(false);
  const { limits } = data;

  const dirty = edit !== null && JSON.stringify(edit) !== JSON.stringify(base);
  const busy = creating || updating || readying || deleting;
  const { allow, modal } = useLeaveGuard(dirty || !scheme, busy);
  const canEdit = scheme ? scheme.can.edit : data.can.create;
  const disabled = !canEdit || busy;
  const reason = canEdit ? null : (scheme?.readOnlyReason ?? data.readOnlyReason ?? EXAM_TEXTS.principalOnlyGrading);
  const inUse = !!scheme?.inUse;
  const shapeChanged = !!scheme && dirty && shapeOf(draft) !== shapeOf(base);
  const goesToDraft = !!scheme && scheme.status === 'ready' && !inUse && shapeChanged;

  const live = liveProblems(draft);
  const clientErrors = tried ? scaleProblems(draft, limits, inUse, GRADING_CHANGE_REASON_MIN, GRADING_CHANGE_REASON_MAX) : {};
  const errors = { ...serverErrors, ...clientErrors };
  const problemList = dirty || !scheme ? live.problems : scheme.problems;

  const change = (patch: Partial<ScaleDraft>) => {
    setEdit({ ...draft, ...patch });
    setServerErrors({});
    setFormError(null);
  };

  const attachedTo = (g: GradingListDto['groups'][number]) => (draft.type === 'co_scholastic' ? g.coSchemeName : g.schemeName);
  const attachedId = (g: GradingListDto['groups'][number]) => (draft.type === 'co_scholastic' ? g.coSchemeId : g.schemeId);

  const submit = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(scaleProblems(draft, limits, inUse, GRADING_CHANGE_REASON_MIN, GRADING_CHANGE_REASON_MAX)).length > 0) {
      setServerErrors({});
      return focusFirstError();
    }
    if (live.overlap) {
      setServerErrors({ bands: `Bands ${live.overlap.a} and ${live.overlap.b} overlap.` });
      return;
    }
    try {
      if (!scheme) {
        const res = await create({ schoolId, body: { ...saveInputOf(draft, false), yearId, clientRequestId: requestId } }).unwrap();
        toast('Scale saved.');
        onCreated(res.id, allow);
        return;
      }
      await save({ schoolId, schemeId: scheme.id, body: saveInputOf(draft, inUse) }).unwrap();
      setEdit(null);
      setTried(false);
      setServerErrors({});
      toast('Scale saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: Record<string, string> = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          if (SCALE_FIELDS.includes(name) || /^bands\.\d+\./.test(name)) mapped[name] = msg;
          else rest.push(msg);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const ready = async () => {
    if (!scheme) return;
    setFormError(null);
    try {
      await markReady({ schoolId, schemeId: scheme.id }).unwrap();
      toast(EXAM_TEXTS.readyScheme);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const doDelete = async () => {
    if (!scheme) return;
    try {
      await remove({ schoolId, schemeId: scheme.id }).unwrap();
      setDeleteAsk(false);
      toast('Scale deleted.');
      onDeleted(allow);
    } catch (e) {
      setDeleteAsk(false);
      setFormError(errorMessage(e));
    }
  };

  const changeType = (type: GradingType) => {
    const hasBands = draft.bands.some((b) => b.label || b.from || b.to);
    if (hasBands) return setTypeAsk(type);
    applyType(type);
  };
  const applyType = (type: GradingType) => {
    change({ type, bands: blankBands(type), passMark: hasPassMark(type) ? (draft.passMark || '33') : '' });
    setTypeAsk(null);
  };

  const readyBlock = !scheme
    ? 'Save the scale first.'
    : !scheme.can.ready
      ? EXAM_TEXTS.readyNeedsPrincipal
      : dirty
        ? 'Save your changes first.'
        : (scheme.problems[0]?.message ?? null);
  const deleteBlock = !scheme ? null : scheme.can.delete ? null : scheme.groups.length > 0 ? EXAM_TEXTS.gradingAttached : 'Only a Draft scale that no group uses can be deleted.';
  const passMark = passMarkOf(draft);

  return (
    <Card
      title={scheme ? scheme.name : 'New scale'}
      actions={
        <span className={page.tags}>
          {scheme && (
            <span title={scheme.status === 'ready' && scheme.readyBy && scheme.readyAt ? `Marked Ready by ${scheme.readyBy}, ${formatDateTime(scheme.readyAt)}` : undefined}>
              <Badge tone={SETUP_TONE[scheme.status]}>{SETUP_STATUS_LABELS[scheme.status]}</Badge>
            </span>
          )}
          {inUse && <Badge tone="info">In use</Badge>}
          {scheme && <span className={page.small}>{`Version ${scheme.version}`}</span>}
        </span>
      }
    >
      <div className={page.stack}>
        <div className={page.row}>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Back to the scales
          </Button>
        </div>
        {reason && <Alert tone="info">{reason}</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}
        {inUse && scheme && <Alert tone="warning">{`${scheme.inUseText ?? 'Marks entry has started. A change needs a reason and is logged.'} The scale stays Ready.`}</Alert>}
        {goesToDraft && <Alert tone="warning">This scale goes back to Draft. The Principal marks it Ready again.</Alert>}

        <div className={page.fields}>
          <TextField label="Name" required value={draft.name} maxLength={limits.nameMax} disabled={disabled} autoComplete="off" onChange={(e) => change({ name: e.target.value })} error={errors.name} />
          <Select
            label="Type"
            required
            value={draft.type}
            disabled={disabled}
            onChange={(e) => changeType(e.target.value as GradingType)}
            options={GRADING_TYPES.map((t) => ({ value: t, label: GRADING_TYPE_LABELS[t] }))}
            helper={scheme ? 'Changing the type replaces the bands.' : undefined}
          />
        </div>

        {hasRanges(draft.type) && (
          <div className={page.tight}>
            <p className={page.legend}>Coverage</p>
            <CoverageBar bands={bandsOf(draft)} passMark={passMark} />
          </div>
        )}

        <BandsEditor draft={draft} errors={errors} disabled={disabled} labelMax={limits.labelMax} descriptionMax={limits.descriptionMax} onChange={(bands) => change({ bands })} />

        {problemList.length > 0 && (
          <ul className={styles.problems} aria-label="Problems with the bands">
            {problemList.map((p) => (
              <li key={`${p.code}-${p.message}`}>{p.message}</li>
            ))}
          </ul>
        )}

        {hasPassMark(draft.type) ? (
          <TextField
            label="Pass mark"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.passMark}
            disabled={disabled}
            onChange={(e) => change({ passMark: digitsOnly(e.target.value) })}
            error={errors.passMark}
            helper="Whole percent, 0 to 100. A band lying wholly below it is marked Below pass."
          />
        ) : (
          <p className={page.muted}>This scale never fails a student.</p>
        )}

        <fieldset className={page.group}>
          <legend className={page.legend}>Applies to</legend>
          <ul className={page.ticks}>
            {data.groups.map((g) => {
              const now = attachedTo(g);
              const mine = scheme && attachedId(g) === scheme.id;
              return (
                <li key={g.id}>
                  <Checkbox
                    label={g.name}
                    checked={draft.groupIds.includes(g.id)}
                    disabled={disabled || g.noFormalExams}
                    helper={g.noFormalExams ? EXAM_TEXTS.noExamsForClass(g.name) : now && !mine ? `Now ${now}` : undefined}
                    onChange={(e) => change({ groupIds: e.target.checked ? [...draft.groupIds, g.id] : draft.groupIds.filter((x) => x !== g.id) })}
                  />
                </li>
              );
            })}
          </ul>
          {errors.groupIds && (
            <p role="alert" className={page.danger}>
              {errors.groupIds}
            </p>
          )}
          <p className={page.small}>A group has one marks scale and one co-scholastic scale. Attaching moves the group from the scale it has now.</p>
        </fieldset>

        {inUse && (
          <TextArea
            label="Reason for the change"
            required
            value={draft.reason}
            maxLength={GRADING_CHANGE_REASON_MAX}
            disabled={disabled}
            onChange={(e) => change({ reason: e.target.value })}
            error={errors.reason}
            helper={`${draft.reason.trim().length} of ${GRADING_CHANGE_REASON_MAX} characters. At least ${GRADING_CHANGE_REASON_MIN}. The change is logged.`}
          />
        )}

        <div className={page.saveBar}>
          <div className={page.buttons}>
            {scheme && (
              <Button variant="dangerSoft" disabled={!scheme.can.delete || busy} onClick={() => setDeleteAsk(true)}>
                Delete
              </Button>
            )}
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            {scheme && scheme.status === 'draft' && (
              <Button variant="secondary" loading={readying} disabled={!!readyBlock || busy} onClick={() => void ready()}>
                Mark Ready
              </Button>
            )}
            <Button loading={creating || updating} disabled={!canEdit || (!!scheme && !dirty) || readying || deleting} onClick={() => void submit()}>
              Save
            </Button>
          </div>
          {reason && <p className={page.small}>{reason}</p>}
          {scheme && scheme.status === 'draft' && readyBlock && <p className={page.small}>{readyBlock}</p>}
          {deleteBlock && <p className={page.small}>{deleteBlock}</p>}
          {dirty && <p className={page.small}>You have changes that are not saved.</p>}
        </div>
      </div>

      <Modal
        open={typeAsk !== null}
        onClose={() => setTypeAsk(null)}
        title="Change the type?"
        description="Changing the type replaces the bands. The grades you typed are removed."
        footer={
          <div className={page.footerButtons}>
            <Button variant="secondary" onClick={() => setTypeAsk(null)}>
              Keep the type
            </Button>
            <Button variant="danger" onClick={() => typeAsk && applyType(typeAsk)}>
              Replace the bands
            </Button>
          </div>
        }
      />
      <Modal
        open={deleteAsk}
        onClose={() => setDeleteAsk(false)}
        locked={deleting}
        title={`Delete ${scheme?.name ?? 'this scale'}?`}
        description="The scale and its bands are removed. This cannot be undone."
        footer={
          <div className={page.footerButtons}>
            <Button variant="secondary" onClick={() => setDeleteAsk(false)} disabled={deleting}>
              Keep scale
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void doDelete()}>
              Delete scale
            </Button>
          </div>
        }
      />
      {modal}
    </Card>
  );
}
