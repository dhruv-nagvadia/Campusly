import { Copy, Save, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { LessonPlanSaveResultDto, MyLessonPlanDto } from '@/api/dto/lessonPlans';
import { lessonPlansApi, useSaveMyLessonPlanMutation } from '@/api/endpoints/lessonPlans';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import { focusFirstError, serverFields } from '@/features/students/forms';
import { id as newId } from '@/lib/ids';
import { formatDateTime } from '@/lib/format';
import {
  copiedDrafts,
  draftOfLine,
  draftsOf,
  fieldErrors,
  isDirty,
  lengthProblems,
  pickChapter,
  submitProblems,
  toSaveInput,
  type BlockDraft,
  type BlockErrors,
} from './lessonPlanDraft';
import { LessonPlanBlock } from './LessonPlanBlock';
import styles from '../lessonPlan.module.css';

/** Refusals that mean the page was stale or the week closed: the plan is read again so it is never out of date. */
const REREAD = ['LINES_INCOMPLETE', 'WEEK_CLOSED', 'WEEK_NOT_OPEN', 'PLAN_APPROVED', 'NOT_REQUIRED', 'ON_LEAVE', 'NO_TEACHING_WEEK', 'YEAR_CLOSED', 'YEAR_NOT_CURRENT', 'NOT_ALLOTTED'];

interface Props {
  schoolId: string;
  data: MyLessonPlanDto;
  onSaved: (result: LessonPlanSaveResultDto) => void;
  onReload: () => void;
}

/** The blocks, the action row and the guards of c11. Everything typed lives here until it is saved; the server's answer replaces it. */
export function LessonPlanForm({ schoolId, data, onSaved, onReload }: Props) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveMyLessonPlanMutation();
  const [loadCopy, { isFetching: copying }] = lessonPlansApi.endpoints.getMyLessonPlan.useLazyQuery();
  const [edits, setEdits] = useState<Record<string, BlockDraft>>({});
  const [errors, setErrors] = useState<BlockErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [pressed, setPressed] = useState<boolean | null>(null);
  const request = useRef<{ sig: string; id: string } | null>(null);

  const { lines, can, limits, state, plan } = data;
  const drafts = draftsOf(lines, edits);
  const dirty = isDirty(lines, drafts);
  const locked = !can.edit;
  const busy = saving || copying;

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saving && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (key: string, patch: Partial<BlockDraft>) => {
    const line = lines.find((l) => l.key === key);
    if (!line) return;
    setEdits((e) => ({ ...e, [key]: { ...(e[key] ?? draftOfLine(line)), ...patch } }));
    setErrors((e) => {
      const next = { ...e };
      for (const f of Object.keys(patch)) delete next[`${key}|${f}`];
      if (patch.noClass !== undefined) for (const f of ['chapterId', 'topic', 'method', 'noClassReason']) delete next[`${key}|${f}`];
      return next;
    });
    setFormError(null);
  };
  const pick = (key: string, chapterId: string) => {
    const line = lines.find((l) => l.key === key);
    const current = drafts[key];
    if (!line || !current) return;
    const next = pickChapter(line, current, chapterId);
    change(key, { chapterId: next.chapterId, topic: next.topic });
  };

  const send = async (submit: boolean) => {
    if (busy) return;
    setFormError(null);
    setPressed(submit);
    const found = submit ? submitProblems(lines, drafts, limits.textMax) : lengthProblems(lines, drafts, limits.textMax);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstError();
      return;
    }
    // The same key is sent again only when nothing changed since a failed try (a dropped connection), so a retry is saved once.
    const probe = toSaveInput(data.week, lines, drafts, submit, '');
    const sig = JSON.stringify(probe);
    if (request.current?.sig !== sig) request.current = { sig, id: newId('req') };
    try {
      const result = await save({ schoolId, body: { ...probe, clientRequestId: request.current.id } }).unwrap();
      request.current = null;
      toast(result.message);
      setEdits({});
      setErrors({});
      setCopyNote(null);
      onSaved(result);
    } catch (e) {
      if (isApiError(e)) request.current = null;
      const fields = serverFields(e);
      if (fields) {
        const mapped = fieldErrors(fields, lines);
        setErrors(mapped.errors);
        if (mapped.rest.length > 0 || Object.keys(mapped.errors).length === 0) setFormError(mapped.rest[0] ?? errorMessage(e));
        focusFirstError();
        return;
      }
      setFormError(errorMessage(e));
      if (REREAD.includes(errorCode(e) ?? '')) onReload();
    }
  };

  const copyLast = async () => {
    if (busy || !data.copy.fromWeek) return;
    setFormError(null);
    try {
      const copy = await loadCopy({ schoolId, week: data.week, copyFrom: data.copy.fromWeek }).unwrap();
      setEdits((e) => ({ ...e, ...copiedDrafts(copy.lines, lines) }));
      setErrors({});
      setCopyNote(copy.copiedFrom ?? `Copied from the week of ${data.copy.fromLabel ?? 'last week'}.`);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const submitLabel = state === 'submitted' ? 'Save changes' : 'Submit to coordinator';
  const submitOff = locked || !can.submit || (state === 'submitted' && !dirty);
  const notes: string[] = [];
  if (locked) notes.push(data.readOnlyReason ?? 'You cannot change this plan.');
  else {
    if (!can.submit) notes.push(data.readOnlyReason ?? 'This plan cannot be sent now.');
    else if (state === 'submitted' && !dirty) notes.push('Change something to save a new version.');
    if (!can.saveDraft) notes.push('A plan that is already sent cannot be saved as a draft.');
  }
  if (!can.copyLast && data.copy.reason) notes.push(data.copy.reason);

  return (
    <div className={styles.form}>
      {formError && <Alert tone="danger">{formError}</Alert>}
      {copyNote && <Alert tone="info">{copyNote} Chapters and topics are the current ones. Nothing is saved yet.</Alert>}
      {locked && data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      <div className={styles.blocks}>
        {lines.map((line) => (
          <LessonPlanBlock
            key={line.key}
            line={line}
            draft={drafts[line.key] ?? draftOfLine(line)}
            errors={errors}
            limits={limits}
            locked={locked}
            onChange={(patch) => change(line.key, patch)}
            onPickChapter={(id) => pick(line.key, id)}
          />
        ))}
      </div>

      <div className={styles.actions}>
        <Button variant="secondary" className={styles.copyBtn} iconLeft={<Copy size={16} aria-hidden="true" />} disabled={locked || !can.copyLast || busy} loading={copying} onClick={() => void copyLast()}>
          Copy last week
        </Button>
        <Button variant="secondary" className={styles.draftBtn} iconLeft={<Save size={16} aria-hidden="true" />} disabled={locked || !can.saveDraft || busy} loading={saving && pressed === false} onClick={() => void send(false)}>
          Save draft
        </Button>
        <Button className={styles.submitBtn} iconLeft={<Send size={16} aria-hidden="true" />} disabled={submitOff || busy} loading={saving && pressed === true} onClick={() => void send(true)}>
          {submitLabel}
        </Button>
      </div>
      <div className={styles.notes}>
        {plan && <p className={styles.small}>Last saved {formatDateTime(plan.updatedAt)}.</p>}
        {notes.map((n) => (
          <p key={n} className={styles.small}>
            {n}
          </p>
        ))}
      </div>

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your plan has changes that are not saved. Leave without saving?"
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
  );
}
