import { RotateCw } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import { CONSENT_OPTIONS, FORM_LIMITS, type ConsentAnswer, type PaperStudentDto } from '@/api/dto/communicationForms';
import { useGetFormResultsQuery, useGetPaperOptionsQuery, useRecordPaperConsentMutation } from '@/api/endpoints/communicationForms';
import { Alert, Button, Drawer, FileField, Radio, RadioGroup, Select, Skeleton, TextField, useToast, type FileInfo } from '@/components/ui';
import { consentLabel } from '@/domain/communicationForms';
import { formatDateTime, formatFileSize } from '@/lib/format';
import { id as newId } from '@/lib/ids';
import { focusFirstError, serverFields } from '../../students/forms';
import styles from '../paperConsent.module.css';
import { dateText, SLIP_EXTENSIONS } from './formText';

const FORM_ID = 'paper-consent-form';
const FIELDS = ['studentId', 'guardianId', 'answer', 'receivedOn', 'scanName'];

interface Props {
  schoolId: string;
  circularId: string;
  open: boolean;
  onClose: () => void;
}

/** Flow 14a-2, screen A14b: the drawer that records a signed paper consent for one child. */
export function PaperConsentDrawer({ schoolId, circularId, open, onClose }: Props) {
  // The body is rebuilt each time the drawer opens, so nothing typed before is left behind.
  return open ? <DrawerBody schoolId={schoolId} circularId={circularId} onClose={onClose} /> : null;
}

const slipProblem = (name: string): string | null => {
  const ext = name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '';
  if (!(SLIP_EXTENSIONS as readonly string[]).includes(ext)) return 'Only PDF, JPG or PNG files are allowed.';
  if (name.length > FORM_LIMITS.scanNameMax) return `Use a file name of at most ${FORM_LIMITS.scanNameMax} characters.`;
  return null;
};

function DrawerBody({ schoolId, circularId, onClose }: Omit<Props, 'open'>) {
  const toast = useToast();
  const results = useGetFormResultsQuery({ schoolId, circularId });
  const [record, { isLoading: saving }] = useRecordPaperConsentMutation();

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<PaperStudentDto | null>(null);
  const [guardianId, setGuardianId] = useState('');
  const [answer, setAnswer] = useState<ConsentAnswer | ''>('');
  const [receivedOn, setReceivedOn] = useState('');
  const [file, setFile] = useState<FileInfo | null>(null);
  const [step, setStep] = useState<'form' | 'replace'>('form');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const requestId = useRef(newId('req'));

  // The search box types freely; the children are asked for 300 ms after the last key.
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search, q]);

  const options = useGetPaperOptionsQuery({ schoolId, circularId, ...(q ? { q } : {}) });
  const clear = (key: string) => setErrors((e) => ({ ...e, [key]: '' }));

  const pick = (s: PaperStudentDto) => {
    setChosen(s);
    setGuardianId(s.guardians.length === 1 ? (s.guardians[0]?.id ?? '') : '');
    setStep('form');
    clear('studentId');
    clear('guardianId');
  };

  const validate = (): Record<string, string> => {
    const out: Record<string, string> = {};
    if (!chosen) out.studentId = 'Choose the child';
    if (!guardianId) out.guardianId = 'Choose the guardian who signed';
    if (!answer) out.answer = 'Choose the answer';
    if (!receivedOn) out.receivedOn = 'Pick the date on the slip';
    else if (options.data && (receivedOn < options.data.receivedMin || receivedOn > options.data.receivedMax))
      out.receivedOn = `The date must be between ${dateText(options.data.receivedMin)} and ${dateText(options.data.receivedMax)}.`;
    if (!file) out.scanName = 'Choose the signed slip';
    return out;
  };

  const submit = async (replaceExisting: boolean) => {
    if (saving || !chosen || !answer || !file) return;
    setFormError(null);
    try {
      const r = await record({
        schoolId,
        circularId,
        body: { studentId: chosen.studentId, guardianId, answer, receivedOn, scanName: file.name, ...(replaceExisting ? { replaceExisting: true } : {}), clientRequestId: requestId.current },
      }).unwrap();
      toast(r.message);
      onClose();
    } catch (err) {
      // A refusal from the server makes the next try a new request; a dropped connection keeps the id, so a retry cannot record twice.
      if (isApiError(err)) requestId.current = newId('req');
      const code = errorCode(err);
      const fields = serverFields(err);
      if (code === 'ANSWER_EXISTS') {
        setStep('replace');
      } else if (code === 'FILE_INVALID') {
        setStep('form');
        setErrors({ scanName: errorMessage(err) });
        focusFirstError();
      } else if (fields && Object.keys(fields).some((k) => FIELDS.includes(k))) {
        setStep('form');
        setErrors({ ...fields });
        focusFirstError();
      } else {
        setFormError(errorMessage(err));
      }
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstError();
      return;
    }
    void submit(false);
  };

  const onFile = (f: File | null) => {
    if (!f) {
      setFile(null);
      return;
    }
    const problem = slipProblem(f.name);
    if (problem) {
      setFile(null);
      setErrors((e) => ({ ...e, scanName: problem }));
      return;
    }
    setFile({ name: f.name, size: f.size });
    clear('scanName');
  };

  const paperUntil = options.data?.paperUntil;
  const guardian = chosen?.guardians.find((g) => g.id === guardianId);
  const current = chosen?.current ?? null;
  const subtitle = results.data ? `${results.data.number} · ${results.data.title}` : undefined;

  return (
    <Drawer
      open
      onClose={onClose}
      locked={saving}
      title="Record paper consent"
      {...(subtitle ? { subtitle } : {})}
      footer={
        <div className={styles.footerButtons}>
          {step === 'form' ? (
            <>
              <Button variant="secondary" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" form={FORM_ID} loading={saving}>
                Record paper consent
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setStep('form')} disabled={saving}>
                Go back
              </Button>
              <Button loading={saving} onClick={() => void submit(true)}>
                Record the slip anyway
              </Button>
            </>
          )}
        </div>
      }
    >
      {step === 'replace' && chosen ? (
        <div className={styles.form}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Alert tone="warning" title="An answer already stands">
            {current
              ? `${chosen.label} already has an answer: ${consentLabel(current.answer)}, given ${current.source === 'app' ? 'in the app' : 'by the office'} on ${formatDateTime(current.at)}. Record the slip anyway?`
              : `${chosen.label} already has an answer. Record the slip anyway?`}
          </Alert>
          <p className={styles.body}>The slip becomes the answer that stands. The earlier answer stays in the history.</p>
          <ul className={styles.summary} aria-label="The slip">
            <li>{`Child: ${chosen.label}`}</li>
            {guardian && <li>{`Guardian who signed: ${guardian.name} (${guardian.relation})`}</li>}
            <li>{`Answer: ${answer ? consentLabel(answer) : ''}`}</li>
            <li>{`Date on the slip: ${dateText(receivedOn)}`}</li>
            <li>{`Signed slip: ${file?.name ?? ''}${file?.size !== undefined ? ` (${formatFileSize(file.size)})` : ''}`}</li>
          </ul>
        </div>
      ) : (
        <form id={FORM_ID} className={styles.form} onSubmit={onSubmit} noValidate>
          {formError && <Alert tone="danger">{formError}</Alert>}

          <div className={styles.group}>
            <TextField label="Find a child" type="search" disabled={saving} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or roll number" autoComplete="off" />
            {options.isLoading ? (
              <Skeleton lines={4} />
            ) : options.error && !options.data ? (
              <Alert tone="danger" title="We could not load the children" action={<Button size="sm" variant="secondary" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={() => void options.refetch()}>Try again</Button>}>
                {errorMessage(options.error)}
              </Alert>
            ) : options.data && options.data.students.length === 0 ? (
              <p className={styles.body}>No child matches. Try part of the name or the roll number.</p>
            ) : (
              options.data && (
                <RadioGroup legend="Child" {...(errors.studentId ? { error: errors.studentId } : {})}>
                  <div className={styles.children} aria-live="polite" aria-busy={options.isFetching || undefined}>
                    {options.data.students.map((s) => (
                      <Radio
                        key={s.studentId}
                        name="paper-child"
                        label={s.label}
                        helper={s.current ? `Answered ${s.current.source === 'app' ? 'in the app' : 'by the office'} on ${formatDateTime(s.current.at)}: ${consentLabel(s.current.answer)}` : 'No answer yet'}
                        checked={chosen?.studentId === s.studentId}
                        onChange={() => pick(s)}
                      />
                    ))}
                  </div>
                </RadioGroup>
              )
            )}
            {options.data?.more && <p className={styles.small}>More children match. Type more of the name or the roll number.</p>}
            {chosen && !options.data?.students.some((s) => s.studentId === chosen.studentId) && <p className={styles.small}>{`Chosen: ${chosen.label}`}</p>}
          </div>

          <Select
            label="Guardian who signed"
            required
            value={guardianId}
            disabled={!chosen || saving}
            placeholder={chosen ? 'Choose the guardian' : 'Choose the child first'}
            options={(chosen?.guardians ?? []).map((g) => ({ value: g.id, label: `${g.name} (${g.relation})` }))}
            onChange={(e) => {
              setGuardianId(e.target.value);
              clear('guardianId');
            }}
            error={errors.guardianId || undefined}
            helper={chosen ? undefined : 'Choose the child first.'}
          />

          <RadioGroup legend="Answer" {...(errors.answer ? { error: errors.answer } : {})}>
            {CONSENT_OPTIONS.map((o) => (
              <Radio
                key={o.value}
                name="paper-answer"
                label={o.label}
                checked={answer === o.value}
                disabled={saving}
                onChange={() => {
                  setAnswer(o.value);
                  clear('answer');
                }}
              />
            ))}
          </RadioGroup>

          <TextField
            label="Date on the slip"
            required
            type="date"
            value={receivedOn}
            disabled={saving}
            {...(options.data ? { min: options.data.receivedMin, max: options.data.receivedMax } : {})}
            onChange={(e) => {
              setReceivedOn(e.target.value);
              clear('receivedOn');
            }}
            error={errors.receivedOn || undefined}
            helper={options.data ? `Between ${dateText(options.data.receivedMin)} and ${dateText(options.data.receivedMax)}.` : undefined}
          />

          <FileField
            label="Signed slip"
            required
            file={file}
            onFile={onFile}
            accept=".pdf,.jpg,.jpeg,.png"
            disabled={saving}
            error={errors.scanName || undefined}
            helper="PDF, JPG or PNG. The scan is kept by name in this demo."
          />

          <p className={styles.small}>
            The record is marked Recorded by office and keeps your name.{paperUntil ? ` You can record slips until ${dateText(paperUntil)}.` : ''}
          </p>
        </form>
      )}
    </Drawer>
  );
}
