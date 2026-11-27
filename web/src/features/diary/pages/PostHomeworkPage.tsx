import { Lock } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { HomeworkAttachmentDto, HomeworkDetailDto, HomeworkInputDto, HomeworkOptionsDto, HomeworkPostResultDto, HomeworkType, HomeworkWarningDto } from '@/api/dto/diary';
import { useEditHomeworkMutation, useGetHomeworkOptionsQuery, useGetHomeworkQuery, useGetHomeworkWarningsQuery, usePostHomeworkMutation } from '@/api/endpoints/diary';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, EmptyState, PageHeader, Radio, RadioGroup, Select, Skeleton, Switch, TextArea, TextField, useToast } from '@/components/ui';
import { checkHomeworkAttachments, checkHomeworkText, INSTRUCTIONS_MAX, MSG, TITLE_MAX } from '@/domain/diary';
import { useDocumentTitle } from '@/lib/hooks';
import { id as newId } from '@/lib/ids';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields } from '../../students/forms';
import styles from '../postHomework.module.css';
import { HomeworkAttachmentsField } from '../parts/HomeworkAttachmentsField';
import { HomeworkPairPicker } from '../parts/HomeworkPairPicker';
import { fullDate } from '../parts/HomeworkUi';
import { addDays, commonSlots, dateRange, pairKey, sameFiles, taughtLabel } from '../parts/postHelpers';

/** Flow 14b-I, screen B2: post homework or classwork to one or more divisions, or edit what was posted. */
export function PostHomeworkPage() {
  const { schoolId } = useSchoolArea();
  const { homeworkId = '' } = useParams();
  const edit = homeworkId !== '';
  useDocumentTitle(edit ? 'Edit homework' : 'Post homework');
  const options = useGetHomeworkOptionsQuery({ schoolId });
  const detail = useGetHomeworkQuery({ schoolId, homeworkId }, { skip: !edit });
  const back = `/schools/${schoolId}/diary/homework`;
  const title = edit ? 'Edit homework' : 'Post homework';
  const header = <PageHeader title={title} subtitle="Write it once. Every family of the division sees it in the Diary." breadcrumb={[{ label: 'Homework', to: back }, { label: title }]} />;
  const backLink = (to: string) => (
    <ButtonLink to={to} variant="secondary" size="sm">
      Back
    </ButtonLink>
  );

  if (isApiError(options.error) && options.error.status === 403 && !options.data) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You cannot post homework." actions={backLink(back)}>
          {errorMessage(options.error)}
        </EmptyState>
      </div>
    );
  }
  if (!edit && options.data && !options.data.canPost) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title={options.data.postReason ?? 'You cannot post homework.'} actions={backLink(back)} />
      </div>
    );
  }
  if (edit && detail.data && !detail.data.can.edit) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title={detail.data.readOnlyReason ?? 'This homework cannot be edited.'} actions={backLink(`${back}/${homeworkId}`)} />
      </div>
    );
  }

  const opts = options.data;
  const ready = !!opts && (!edit || !!detail.data);
  return (
    <div className={styles.page}>
      {header}
      <QueryState
        loading={options.isLoading || (edit && detail.isLoading)}
        error={options.data ? detail.error : options.error}
        retry={() => void (options.data ? detail.refetch() : options.refetch())}
        lines={10}
      >
        {ready && opts ? <Composer key={edit ? homeworkId : 'new'} schoolId={schoolId} options={opts} detail={detail.data} /> : <Skeleton lines={10} />}
      </QueryState>
    </div>
  );
}

interface ComposerProps {
  schoolId: string;
  options: HomeworkOptionsDto;
  detail: HomeworkDetailDto | undefined;
}

function Composer({ schoolId, options, detail }: ComposerProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const [post, { isLoading: posting }] = usePostHomeworkMutation();
  const [save, { isLoading: saving }] = useEditHomeworkMutation();
  const busy = posting || saving;
  const edit = !!detail;
  const { today, limits } = options;

  const [run, setRun] = useState(0);
  const [type, setType] = useState<HomeworkType>(detail?.type ?? 'homework');
  const [ticked, setTicked] = useState<string[]>(options.pairs.length === 1 && options.pairs[0] ? [pairKey(options.pairs[0])] : []);
  const [title, setTitle] = useState(detail?.title ?? '');
  const [instructions, setInstructions] = useState(detail?.instructions ?? '');
  const [dueDate, setDueDate] = useState(detail?.dueDate ?? addDays(today, 1));
  const [taughtOn, setTaughtOn] = useState(today);
  const [slot, setSlot] = useState('');
  const [online, setOnline] = useState(detail?.online ?? false);
  const [files, setFiles] = useState<HomeworkAttachmentDto[]>(detail?.attachments ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<HomeworkPostResultDto | null>(null);
  const requestId = useRef(newId('req'));

  const chosen = options.pairs.filter((p) => ticked.includes(pairKey(p)));
  const students = chosen.reduce((n, p) => n + p.studentCount, 0);
  const editPair = detail ? options.pairs.find((p) => p.divisionId === detail.divisionId && p.subjectId === detail.subjectId) : undefined;

  // Online submission: offered when every ticked pair allows it (or, on an edit, when the class allows it); never on classwork.
  const offered = type === 'homework';
  const classAllows = edit ? (editPair?.onlineAllowed ?? detail.online) : chosen.length > 0 && chosen.every((p) => p.onlineAllowed);
  const onlineReason = !offered
    ? null
    : edit && !detail.can.changeOnline
      ? 'Online submission cannot be changed after a child has submitted.'
      : edit
        ? classAllows
          ? null
          : `Online submission is not offered for ${detail.divisionLabel}.`
        : chosen.length === 0
          ? 'Choose a division and subject first.'
          : classAllows
            ? null
            : `Online submission is not offered for ${chosen.filter((p) => !p.onlineAllowed).map((p) => p.divisionLabel).join(', ')}.`;
  const onlineOn = offered && online && onlineReason === null;

  // Periods of the taught-on day (classwork): the day's own options come from the server when it is not today.
  const slotQuery = useGetHomeworkOptionsQuery({ schoolId, date: taughtOn }, { skip: edit || type !== 'classwork' || taughtOn === today });
  const slotSource = taughtOn === today ? options.slots : (slotQuery.data?.slots ?? []);
  const slots = commonSlots(slotSource, chosen);
  const slotReason = chosen.length === 0 ? 'Choose a division and subject first.' : slots.length === 0 ? 'No period of this subject is on the timetable that day.' : null;
  const taughtDays = dateRange(options.taughtOnFrom, today);

  const warnArgs = edit
    ? { schoolId, divisionIds: detail ? [detail.divisionId] : [], type: 'homework' as const, dueDate }
    : { schoolId, divisionIds: chosen.map((p) => p.divisionId), type, ...(type === 'homework' && dueDate ? { dueDate } : {}) };
  const skipWarnings = edit ? detail.type !== 'homework' || dueDate === detail.dueDate || !dueDate : chosen.length === 0 || (type === 'homework' && !dueDate);
  const warnings = useGetHomeworkWarningsQuery(warnArgs, { skip: skipWarnings });
  const notices: HomeworkWarningDto[] = skipWarnings ? [] : (warnings.data?.warnings ?? []);

  const clear = (key: string) => setErrors((e) => ({ ...e, [key]: '' }));
  const filesProblem = checkHomeworkAttachments(files, { maxAttachments: limits.attachments, maxFileMb: limits.fileMb, maxVoiceSec: limits.voiceSec, allowedTypes: limits.allowedTypes });

  const validate = (): Record<string, string> => {
    const out: Record<string, string> = checkHomeworkText(type, title, instructions);
    if (!edit && chosen.length === 0) out.targets = MSG.targets;
    if (type === 'homework') {
      if (!dueDate) out.dueDate = MSG.dueDate;
      else if (dueDate < today && !(edit && dueDate === detail.dueDate)) out.dueDate = MSG.duePast;
    } else if (!edit && !taughtDays.includes(taughtOn)) out.taughtOn = MSG.taughtOn;
    if (filesProblem) out.attachments = filesProblem.message;
    return out;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstError();
      return;
    }
    try {
      if (detail) {
        const r = await save({
          schoolId,
          homeworkId: detail.id,
          body: { title: title.trim(), ...(instructions.trim() ? { instructions: instructions.trim() } : {}), ...(detail.type === 'homework' ? { dueDate } : {}), onlineSubmission: onlineOn, attachments: files },
        }).unwrap();
        toast(r.dueDateChanged ? 'Saved. Families are told the due date changed.' : r.message || 'Changes saved');
        navigate(`/schools/${schoolId}/diary/homework/${detail.id}`);
        return;
      }
      const input: HomeworkInputDto = {
        type,
        targets: chosen.map((p) => ({ divisionId: p.divisionId, subjectId: p.subjectId })),
        title: title.trim(),
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
        ...(type === 'homework' ? { dueDate } : { taughtOn, ...(slot && chosen.length > 0 ? { slot } : {}) }),
        onlineSubmission: onlineOn,
        attachments: files,
        clientRequestId: requestId.current,
      };
      const r = await post({ schoolId, body: input }).unwrap();
      setResult(r);
    } catch (err) {
      // A refusal gets a new request id for the next try; a dropped connection keeps the id so a retry cannot post twice.
      if (isApiError(err)) requestId.current = newId('req');
      const fields = serverFields(err);
      const code = errorCode(err);
      if (fields) {
        setErrors({ ...fields });
        const known = ['title', 'instructions', 'dueDate', 'taughtOn', 'slot', 'targets', 'attachments', 'onlineSubmission'];
        if (!Object.keys(fields).some((k) => known.includes(k))) setFormError(errorMessage(err));
        focusFirstError();
      } else if (code === 'DUE_PAST') setErrors({ dueDate: errorMessage(err) });
      else if (code === 'FILE_INVALID' || code === 'ATTACHMENT_LIMIT') setErrors({ attachments: errorMessage(err) });
      else if (code === 'NOT_ALLOCATED' || code === 'NO_STUDENTS') setErrors({ targets: errorMessage(err) });
      else if (code === 'SUBMISSIONS_EXIST') setErrors({ onlineSubmission: errorMessage(err) });
      else setFormError(errorMessage(err));
    }
  };

  const again = () => {
    setResult(null);
    setTitle('');
    setInstructions('');
    setFiles([]);
    setOnline(false);
    setSlot('');
    setErrors({});
    requestId.current = newId('req');
    setRun((n) => n + 1);
  };

  if (result) {
    const first = result.items[0];
    return (
      <div className={styles.form}>
        <Alert tone="success" title={result.message}>
          {result.items.length > 1 ? `Posted to ${result.items.map((i) => i.divisionLabel).join(', ')}.` : undefined}
        </Alert>
        {result.warnings.length > 0 && (
          <Alert tone="warning" title="Noticed while posting">
            <ul className={styles.list}>
              {result.warnings.map((w) => (
                <li key={`${w.code}-${w.divisionId ?? ''}`}>{w.message}</li>
              ))}
            </ul>
          </Alert>
        )}
        <div className={styles.resultButtons}>
          {first && <ButtonLink to={`/schools/${schoolId}/diary/homework/${first.id}`}>View</ButtonLink>}
          <Button variant="secondary" onClick={again}>
            Post another
          </Button>
          <ButtonLink to={`/schools/${schoolId}/diary/homework`} variant="secondary">
            Back to homework
          </ButtonLink>
        </div>
      </div>
    );
  }

  const noun = type === 'classwork' ? 'classwork' : 'homework';
  const submitLabel = edit ? 'Save changes' : type === 'classwork' ? 'Post classwork' : 'Post homework';
  const cancelTo = detail ? `/schools/${schoolId}/diary/homework/${detail.id}` : `/schools/${schoolId}/diary/homework`;
  const dueMoved = edit && detail.type === 'homework' && dueDate !== detail.dueDate;
  const unchanged = edit && title.trim() === detail.title && instructions.trim() === detail.instructions.trim() && dueDate === (detail.dueDate ?? dueDate) && onlineOn === detail.online && sameFiles(files, detail.attachments);

  return (
    <form key={run} className={styles.layout} onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className={styles.form}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {options.postReason && !edit && <Alert tone="info">{options.postReason}</Alert>}

        {edit ? (
          <div className={styles.plain}>
            <span className={styles.body}>{`${detail.type === 'classwork' ? 'Classwork' : 'Homework'} · ${detail.divisionLabel} · ${detail.subjectName}`}</span>
            <span className={styles.small}>{detail.type === 'classwork' && detail.taughtOn ? `Taught on ${fullDate(detail.taughtOn)}. Type, division, subject and the day taught cannot change.` : 'Type, division and subject cannot change.'}</span>
          </div>
        ) : (
          <>
            <RadioGroup legend="Type" inline>
              <Radio name="type" label="Homework" checked={type === 'homework'} onChange={() => setType('homework')} />
              <Radio name="type" label="Classwork" checked={type === 'classwork'} onChange={() => setType('classwork')} />
            </RadioGroup>
            <HomeworkPairPicker
              pairs={options.pairs}
              ticked={ticked}
              onChange={(keys) => {
                setTicked(keys);
                clear('targets');
                setSlot('');
              }}
              error={errors.targets || undefined}
              disabled={busy}
            />
          </>
        )}

        <TextField
          label="Title"
          required
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            clear('title');
          }}
          error={errors.title || undefined}
          helper={`${title.trim().length} of ${limits.titleMax || TITLE_MAX}`}
          autoComplete="off"
          disabled={busy}
        />
        <TextArea
          label="Instructions"
          rows={6}
          value={instructions}
          onChange={(e) => {
            setInstructions(e.target.value);
            clear('instructions');
          }}
          error={errors.instructions || undefined}
          helper={`${instructions.trim().length} of ${limits.instructionsMax || INSTRUCTIONS_MAX}. Optional.`}
          disabled={busy}
        />

        <div className={styles.fields}>
          {type === 'homework' ? (
            <TextField
              label="Due date"
              required
              type="date"
              value={dueDate}
              min={edit ? undefined : today}
              onChange={(e) => {
                setDueDate(e.target.value);
                clear('dueDate');
              }}
              error={errors.dueDate || undefined}
              helper={dueMoved ? 'Changing the due date tells the families.' : undefined}
              disabled={busy}
            />
          ) : (
            !edit && (
              <>
                <Select
                  label="Taught on"
                  required
                  value={taughtOn}
                  onChange={(e) => {
                    setTaughtOn(e.target.value);
                    setSlot('');
                    clear('taughtOn');
                  }}
                  options={taughtDays.map((d) => ({ value: d, label: taughtLabel(d, today) })).reverse()}
                  error={errors.taughtOn || undefined}
                  helper="Today, or up to 2 school days back."
                  disabled={busy}
                />
                <Select
                  label="Period (optional)"
                  value={slot}
                  onChange={(e) => {
                    setSlot(e.target.value);
                    clear('slot');
                  }}
                  options={[{ value: '', label: 'No period' }, ...slots.map((s) => ({ value: s.slot, label: s.label }))]}
                  error={errors.slot || undefined}
                  helper={slotReason ?? 'Naming the period tells parents exactly when the child missed it.'}
                  disabled={busy || slotReason !== null}
                />
              </>
            )
          )}
        </div>

        {offered && (
          <div className={styles.group}>
            <Switch
              label="Students submit online"
              checked={onlineOn}
              onChange={(e) => {
                setOnline(e.target.checked);
                clear('onlineSubmission');
              }}
              disabled={busy || onlineReason !== null}
              helper={onlineReason ?? 'Parents send a photo or a PDF in the Diary. Off means the work is done in the notebook.'}
            />
            {errors.onlineSubmission && (
              <p role="alert" className={styles.fieldError}>
                {errors.onlineSubmission}
              </p>
            )}
          </div>
        )}

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Attachments</legend>
          <HomeworkAttachmentsField
            files={files}
            onChange={(next) => {
              setFiles(next);
              clear('attachments');
            }}
            limits={limits}
            disabled={busy}
            error={errors.attachments || undefined}
          />
        </fieldset>

        <div className={styles.actions}>
          <ButtonLink to={cancelTo} variant="secondary">
            Cancel
          </ButtonLink>
          <Button type="submit" loading={busy} disabled={unchanged} title={unchanged ? 'Change something to save.' : undefined}>
            {submitLabel}
          </Button>
        </div>
      </div>

      <div className={styles.sticky}>
        <div className={styles.side}>
          {notices.length > 0 && (
            <Alert tone="warning" title="Before you post">
              <ul className={styles.list}>
                {notices.map((w) => (
                  <li key={`${w.code}-${w.divisionId ?? ''}`}>{w.message}</li>
                ))}
              </ul>
              <p className={styles.small}>These do not stop you from posting.</p>
            </Alert>
          )}
          {!edit && (
            <div className={styles.count} aria-live="polite">
              {chosen.length === 0 ? (
                <p className={styles.body}>Tick a division and subject to see who gets it.</p>
              ) : (
                <>
                  <p className={styles.countMain}>{`This goes to ${students} ${students === 1 ? 'student' : 'students'} and their parents`}</p>
                  <ul className={styles.list} aria-label="Divisions">
                    {chosen.map((p) => (
                      <li key={pairKey(p)} className={styles.small}>{`${p.divisionLabel} · ${p.subjectName}: ${p.studentCount} ${p.studentCount === 1 ? 'student' : 'students'}`}</li>
                    ))}
                  </ul>
                </>
              )}
              <p className={styles.small}>{`Families are told in the app as soon as you post the ${noun}.`}</p>
            </div>
          )}
          {edit && <p className={styles.small}>Parents see Edited with the time. The earlier text stays in the history.</p>}
        </div>
      </div>
    </form>
  );
}
