import { Lock, SearchX } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { NoteCategory } from '@/api/dto/diary';
import type {
  NoteCreateResultDto,
  NoteDetailDto,
  NoteInputDto,
  NoteLanguage,
  NoteOptionsDto,
  NoteVoiceDto,
} from '@/api/dto/diaryNotes';
import {
  useEditNoteMutation,
  useGetNoteOptionsQuery,
  useGetNoteQuery,
  useWriteNotesMutation,
} from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  Modal,
  PageHeader,
  Radio,
  RadioGroup,
  Select,
  Skeleton,
  TextArea,
  useToast,
} from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { id as newId } from '@/lib/ids';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields } from '../../students/forms';
import { NoteRollPicker } from '../parts/NoteRollPicker';
import { NoteTemplateChips } from '../parts/NoteTemplateChips';
import { NoteVoiceField } from '../parts/NoteVoiceField';
import {
  checkNoteText,
  detectLanguage,
  LANG_ATTR,
  LANGUAGE_LABEL,
  plural,
} from '../parts/noteHelpers';
import styles from '../parts/note.module.css';

const LANGUAGES: NoteLanguage[] = ['en', 'gu', 'hi'];

/** Flow 14b-II, screen B9: write a note to the parents of one or more children, or edit a note that is waiting for a check or was returned. */
export function WriteNotePage() {
  const { schoolId } = useSchoolArea();
  const { noteId = '' } = useParams();
  const edit = noteId !== '';
  useDocumentTitle(edit ? 'Edit note' : 'Write a note');
  const options = useGetNoteOptionsQuery({ schoolId });
  const note = useGetNoteQuery({ schoolId, noteId }, { skip: !edit });
  const back = `/schools/${schoolId}/diary/notes`;
  const title = edit ? 'Edit note' : 'Write a note';
  const header = (
    <PageHeader
      title={title}
      subtitle="A private note to the parents of one child."
      breadcrumb={[{ label: 'Notes to parents', to: back }, { label: title }]}
    />
  );
  const backLink = (to: string, label = 'Back to notes') => (
    <ButtonLink to={to} variant="secondary" size="sm">
      {label}
    </ButtonLink>
  );

  if (isApiError(options.error) && options.error.status === 403 && !options.data) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You cannot write notes." actions={backLink(back)}>
          {errorMessage(options.error)}
        </EmptyState>
      </div>
    );
  }
  if (edit && isApiError(note.error) && note.error.status === 404 && !note.data) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={SearchX} title="This note was not found." actions={backLink(back)} />
      </div>
    );
  }
  if (!edit && options.data && !options.data.canWrite) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState
          icon={Lock}
          title={options.data.writeReason ?? 'You cannot write notes.'}
          actions={backLink(back)}
        />
      </div>
    );
  }
  if (edit && note.data && !note.data.can.edit) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState
          icon={Lock}
          title={
            note.data.actionReason ??
            note.data.readOnlyReason ??
            'A note that was sent cannot be edited.'
          }
          actions={backLink(`${back}/${noteId}`, 'Back to the note')}
        />
      </div>
    );
  }

  const ready = !!options.data && (!edit || !!note.data);
  return (
    <div className={styles.page}>
      {header}
      <QueryState
        loading={options.isLoading || (edit && note.isLoading)}
        error={options.data ? note.error : options.error}
        retry={() => void (options.data ? note.refetch() : options.refetch())}
        lines={10}
      >
        {ready && options.data ? (
          <Composer
            key={edit ? noteId : 'new'}
            schoolId={schoolId}
            base={options.data}
            note={note.data}
          />
        ) : (
          <Skeleton lines={10} />
        )}
      </QueryState>
    </div>
  );
}

interface ComposerProps {
  schoolId: string;
  base: NoteOptionsDto;
  note: NoteDetailDto | undefined;
}

function Composer({ schoolId, base, note }: ComposerProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const [write, { isLoading: writing }] = useWriteNotesMutation();
  const [save, { isLoading: saving }] = useEditNoteMutation();
  const busy = writing || saving;
  const edit = !!note;
  const notesHome = `/schools/${schoolId}/diary/notes`;

  const startDivision = note
    ? (base.divisions.find((d) => d.label === note.divisionLabel)?.divisionId ?? '')
    : base.divisions.length === 1
      ? (base.divisions[0]?.divisionId ?? '')
      : '';
  const [divisionId, setDivisionId] = useState(startDivision);
  const [ticked, setTicked] = useState<string[]>([]);
  const [category, setCategory] = useState<NoteCategory | ''>(note?.category ?? '');
  const [text, setText] = useState(note?.text ?? '');
  const [language, setLanguage] = useState<NoteLanguage>(note?.language ?? 'en');
  const [languageChosen, setLanguageChosen] = useState(
    note ? note.language !== detectLanguage(note.text) : false,
  );
  const [voice, setVoice] = useState<NoteVoiceDto | null>(note?.voice ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<NoteCreateResultDto | null>(null);
  const requestId = useRef(newId('req'));
  // Set when the work is saved or sent, so leaving the page afterwards is not stopped by the guard.
  const done = useRef(false);

  const rolled = useGetNoteOptionsQuery({ schoolId, divisionId }, { skip: divisionId === '' });
  const view = rolled.currentData ?? base;
  const rollLoading = divisionId !== '' && !rolled.currentData && !rolled.error;
  const students = rolled.currentData?.students ?? [];
  const { limits, maxStudents } = view;
  const chosenCategory = view.categories.find((c) => c.category === category);
  const division = view.divisions.find((d) => d.divisionId === divisionId);
  const effectiveLanguage: NoteLanguage = languageChosen
    ? language
    : text.trim()
      ? detectLanguage(text)
      : language;

  const initial = useRef({
    text: note?.text ?? '',
    category: note?.category ?? '',
    voice: note?.voice ?? null,
  });
  const dirty = edit
    ? text !== initial.current.text ||
      category !== initial.current.category ||
      voice?.durationSec !== initial.current.voice?.durationSec
    : text.trim() !== '' || ticked.length > 0 || voice !== null || category !== '';
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !done.current && !busy && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!done.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const clear = (key: string) => setErrors((e) => ({ ...e, [key]: '' }));

  const validate = (): Record<string, string> => {
    const out: Record<string, string> = {};
    if (!edit) {
      if (divisionId === '') out.divisionId = 'Choose a division';
      if (ticked.length === 0) out.studentIds = 'Select at least one student';
      else if (ticked.length > maxStudents)
        out.studentIds = `You can choose up to ${maxStudents} students in one note.`;
    }
    if (category === '') out.category = 'Choose a category';
    const problem = checkNoteText(text, voice !== null, limits.textMax);
    if (problem) out.text = problem;
    return out;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0 || category === '') {
      focusFirstError();
      return;
    }
    const body = {
      category,
      ...(text.trim() ? { text: text.trim() } : {}),
      language: effectiveLanguage,
      ...(voice ? { voice } : {}),
    };
    try {
      if (note) {
        const r = await save({ schoolId, noteId: note.id, body }).unwrap();
        done.current = true;
        toast(r.message || 'Changes saved');
        navigate(`${notesHome}/${note.id}`);
        return;
      }
      const input: NoteInputDto = {
        divisionId,
        studentIds: ticked,
        ...body,
        clientRequestId: requestId.current,
      };
      const r = await write({ schoolId, body: input }).unwrap();
      done.current = true;
      setResult(r);
    } catch (err) {
      // A refusal gets a new request id for the next try; a dropped connection keeps the id so a retry cannot send twice.
      if (isApiError(err)) requestId.current = newId('req');
      const fields = serverFields(err);
      const code = errorCode(err);
      const known = ['text', 'studentIds', 'category', 'divisionId', 'language', 'voice'];
      if (fields) {
        setErrors({ ...fields });
        if (!Object.keys(fields).some((k) => known.includes(k))) setFormError(errorMessage(err));
        focusFirstError();
      } else if (
        code === 'OWN_CHILD' ||
        code === 'TOO_MANY_STUDENTS' ||
        code === 'STUDENT_NOT_IN_DIVISION'
      )
        setErrors({ studentIds: errorMessage(err) });
      else setFormError(errorMessage(err));
    }
  };

  const again = () => {
    done.current = false;
    setResult(null);
    setTicked([]);
    setCategory('');
    setText('');
    setLanguage('en');
    setLanguageChosen(false);
    setVoice(null);
    setErrors({});
    setFormError(null);
    requestId.current = newId('req');
  };

  const leaveDialog = (
    <Modal
      open={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      title="Leave without saving?"
      description={
        edit
          ? 'Your changes to this note are not saved.'
          : 'This note has not been sent. What you wrote will be lost.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => blocker.reset?.()}>
            Stay here
          </Button>
          <Button variant="danger" onClick={() => blocker.proceed?.()}>
            Leave and discard
          </Button>
        </>
      }
    />
  );

  if (result) {
    const only = result.notes.length === 1 ? result.notes[0] : undefined;
    const parts = [
      result.sent > 0 ? `${plural(result.sent, 'note', 'notes')} sent to parents` : '',
      result.awaitingApproval > 0
        ? `${plural(result.awaitingApproval, 'note', 'notes')} waiting for a check`
        : '',
    ].filter(Boolean);
    return (
      <div className={styles.form}>
        <Alert tone="success" title={result.message}>
          {parts.join(', ')}
        </Alert>
        <div className={styles.resultButtons}>
          {only ? (
            <ButtonLink to={`${notesHome}/${only.id}`}>View note</ButtonLink>
          ) : (
            <ButtonLink to={notesHome}>Back to notes</ButtonLink>
          )}
          <Button variant="secondary" onClick={again}>
            Write another
          </Button>
          {only && (
            <ButtonLink to={notesHome} variant="secondary">
              Back to notes
            </ButtonLink>
          )}
        </div>
      </div>
    );
  }

  const needsCheck = chosenCategory?.needsApproval === true;
  const submitLabel = edit ? 'Save changes' : needsCheck ? 'Send for approval' : 'Send to parents';
  const unchanged =
    edit &&
    note &&
    category === note.category &&
    text.trim() === note.text.trim() &&
    effectiveLanguage === note.language &&
    voice?.durationSec === note.voice?.durationSec;
  const templates = category === '' ? [] : view.templates.filter((t) => t.category === category);
  const chosenNames = students.filter((s) => ticked.includes(s.studentId));
  const cancelTo = note ? `${notesHome}/${note.id}` : notesHome;

  return (
    <>
      <form className={styles.layout} onSubmit={(e) => void onSubmit(e)} noValidate>
        <div className={styles.form}>
          {formError && <Alert tone="danger">{formError}</Alert>}

          {edit ? (
            <div className={styles.plain}>
              <span className={styles.body}>{`${note.studentName} · ${note.divisionLabel}`}</span>
              <span className={styles.small}>
                The student cannot change. Write a new note for another child.
              </span>
            </div>
          ) : (
            <>
              <Select
                label="Division"
                required
                value={divisionId}
                placeholder="Choose a division"
                onChange={(e) => {
                  setDivisionId(e.target.value);
                  setTicked([]);
                  clear('divisionId');
                  clear('studentIds');
                }}
                options={view.divisions.map((d) => ({ value: d.divisionId, label: d.label }))}
                error={errors.divisionId || undefined}
                disabled={busy}
              />
              {divisionId !== '' && rollLoading && <Skeleton lines={4} />}
              {divisionId !== '' && rolled.error && !rolled.currentData && (
                <Alert
                  tone="danger"
                  title="We could not load the students"
                  action={
                    <Button size="sm" variant="secondary" onClick={() => void rolled.refetch()}>
                      Try again
                    </Button>
                  }
                >
                  {errorMessage(rolled.error)}
                </Alert>
              )}
              {divisionId !== '' && rolled.currentData && (
                <NoteRollPicker
                  students={students}
                  ticked={ticked}
                  max={maxStudents}
                  onChange={(ids) => {
                    setTicked(ids);
                    clear('studentIds');
                  }}
                  error={errors.studentIds || undefined}
                  disabled={busy}
                />
              )}
              <p className={styles.small}>Only the selected child&apos;s parents will see it.</p>
            </>
          )}

          {edit && note.status === 'awaiting' && (
            <Alert tone="info">
              Saving sends the note for a check again. The open check is withdrawn and gets a new
              number.
            </Alert>
          )}
          {edit && note.status === 'returned' && (
            <Alert tone="warning" title="This note was returned">
              {`${note.returnedReason ? `Returned: ${note.returnedReason}. ` : ''}Saving keeps your changes. Open the note and use Send again to send it for a check.`}
            </Alert>
          )}

          <RadioGroup legend="Category" error={errors.category || undefined} inline>
            {view.categories.map((c) => (
              <Radio
                key={c.category}
                name="category"
                label={
                  <>
                    {c.label}
                    {c.needsApproval && (
                      <>
                        {' '}
                        <Badge tone="warning">Needs a check</Badge>
                      </>
                    )}
                  </>
                }
                checked={category === c.category}
                disabled={busy}
                onChange={() => {
                  setCategory(c.category);
                  clear('category');
                }}
              />
            ))}
          </RadioGroup>
          {chosenCategory?.banner && <Alert tone="info">{chosenCategory.banner}</Alert>}
          {chosenCategory?.approvalBanner && (
            <Alert tone="warning" title="This note is checked before the parent sees it">
              {chosenCategory.approvalBanner}
              {division?.approverText ? ` Checked by ${division.approverText}.` : ''}
            </Alert>
          )}

          <div className={styles.group}>
            <h3 className={styles.sectionTitle}>Templates</h3>
            {category === '' ? (
              <p className={styles.small}>Choose a category to see templates.</p>
            ) : (
              <NoteTemplateChips
                templates={templates}
                disabled={busy}
                onPick={(t) => {
                  setText((prev) =>
                    prev.trim() === '' ? t.text : `${prev.replace(/\s+$/, '')} ${t.text}`,
                  );
                  clear('text');
                }}
              />
            )}
          </div>

          <TextArea
            label="Note"
            required={voice === null}
            rows={6}
            value={text}
            lang={LANG_ATTR[effectiveLanguage]}
            onChange={(e) => {
              setText(e.target.value);
              clear('text');
            }}
            error={errors.text || undefined}
            helper={`${text.trim().length} of ${limits.textMax}. Write {n} where the child's first name should go. Each family gets its own child's first name.`}
            disabled={busy}
          />
          <Select
            label="Language"
            value={effectiveLanguage}
            onChange={(e) => {
              const v = LANGUAGES.find((l) => l === e.target.value);
              if (!v) return;
              setLanguage(v);
              setLanguageChosen(true);
              clear('language');
            }}
            options={LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_LABEL[l] }))}
            error={errors.language || undefined}
            helper="The parent sees the note in the same script."
            disabled={busy}
          />
          <NoteVoiceField
            voice={voice}
            onChange={(v) => {
              setVoice(v);
              clear('voice');
              clear('text');
            }}
            maxSec={limits.voiceSec}
            disabled={busy}
            error={errors.voice || undefined}
          />

          <div className={styles.actions}>
            <ButtonLink to={cancelTo} variant="secondary">
              Cancel
            </ButtonLink>
            <Button
              type="submit"
              loading={busy}
              disabled={unchanged === true}
              title={unchanged ? 'Change something to save.' : undefined}
            >
              {submitLabel}
            </Button>
          </div>
          {unchanged && <p className={styles.small}>Change something to save.</p>}
        </div>

        <div className={styles.sticky}>
          <div className={styles.side}>
            {!edit && (
              <div className={styles.count} aria-live="polite">
                {ticked.length === 0 ? (
                  <p className={styles.body}>Tick the students to see who gets it.</p>
                ) : (
                  <>
                    <p
                      className={styles.countMain}
                    >{`This goes to the parents of ${plural(ticked.length, 'student', 'students')}`}</p>
                    <ul className={styles.list} aria-label="Students">
                      {chosenNames.map((s) => (
                        <li key={s.studentId} className={styles.small}>
                          {s.name}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className={styles.small}>
                  {needsCheck
                    ? 'Each note waits for a check. The parent sees it only after it is approved.'
                    : 'Parents are told in the app as soon as you send the note.'}
                </p>
              </div>
            )}
            {edit && (
              <p className={styles.small}>The earlier text stays in the history of the note.</p>
            )}
          </div>
        </div>
      </form>
      {leaveDialog}
    </>
  );
}
