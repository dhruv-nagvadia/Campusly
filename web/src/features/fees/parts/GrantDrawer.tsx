import { useEffect, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ConcessionInput, ConcessionQuoteDto, ConcessionStudentDto } from '@/api/dto/fees';
import { useGetConcessionFormQuery, useGrantConcessionMutation, useQuoteConcessionMutation, useSearchConcessionStudentsQuery } from '@/api/endpoints/fees';
import { Alert, Button, Checkbox, Drawer, FileField, Radio, RadioGroup, Select, Skeleton, TextArea, TextField, useToast } from '@/components/ui';
import { APPROVER_LABELS } from '@/domain/approvals';
import { needsScheme, REASON_MIN, toPaise, type HandType, type FundSource } from '@/domain/fees';
import { formatFileSize, formatPaise } from '@/lib/format';
import { concessionSchema } from '@/lib/validationFees';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  /** A student chosen on the fee plan: the picker is skipped. */
  student?: { id: string; name: string };
  onClose: () => void;
}

const MAX_FILE = 5 * 1024 * 1024;
const FILE_OK = /\.(pdf|jpe?g|png)$/i;

/** Screen 17: give a special-case concession (staff ward, merit, hardship) with a reason, a source of funds and a document. */
export function GrantDrawer({ schoolId, student: preset, onClose }: Props) {
  const toast = useToast();
  const form = useGetConcessionFormQuery(schoolId);
  const [grant, { isLoading }] = useGrantConcessionMutation();
  const [quote] = useQuoteConcessionMutation();
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(preset ?? null);
  const [q, setQ] = useState('');
  const [type, setType] = useState<HandType | ''>('');
  const [mode, setMode] = useState<'percent' | 'fixed'>('percent');
  const [percent, setPercent] = useState('');
  const [amount, setAmount] = useState('');
  const [headIds, setHeadIds] = useState<string[] | null>(null);
  const [source, setSource] = useState<FundSource | ''>('');
  const [scheme, setScheme] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [live, setLive] = useState<ConcessionQuoteDto | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const heads = headIds ?? form.data?.defaultHeadIds ?? [];
  const search = useSearchConcessionStudentsQuery({ schoolId, q }, { skip: !!preset || !!picked });

  const build = (): ConcessionInput | null => {
    if (!picked || !type || !source) return null;
    const n = Number(mode === 'percent' ? percent : amount);
    return {
      studentId: picked.id,
      type,
      mode,
      ...(mode === 'percent' ? { percent: n } : { amount: toPaise(n) }),
      headIds: heads,
      source,
      ...(scheme.trim() ? { scheme: scheme.trim() } : {}),
      ...(reference.trim() ? { reference: reference.trim() } : {}),
      reason: reason.trim(),
      docs: file ? [file] : [],
    };
  };

  // The live line: value for this year, and who must approve (from the matrix)
  useEffect(() => {
    setLive(null);
    setLiveError(null);
    const body = build();
    if (!body || heads.length === 0 || !(mode === 'percent' ? Number(percent) > 0 && Number(percent) <= 100 : Number(amount) > 0)) return;
    const t = setTimeout(() => {
      void quote({ schoolId, body })
        .unwrap()
        .then(setLive)
        .catch((e: unknown) => setLiveError(errorMessage(e)));
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked?.id, type, mode, percent, amount, heads.join(','), source]);

  const onFile = (f: File | null) => {
    if (!f) return setFile(null);
    if (!FILE_OK.test(f.name)) return setFileError('Attach a PDF, JPG or PNG file.');
    if (f.size > MAX_FILE) return setFileError('The file can be up to 5 MB.');
    setFileError(undefined);
    setFile({ name: f.name, size: f.size });
  };

  const submit = async () => {
    setFormError(null);
    const next: FormErrors = {};
    const body = build();
    if (!picked) next.studentId = 'Pick a student';
    if (!type) next.type = 'Required';
    if (!source) next.source = 'Required';
    if (body) {
      const parsed = concessionSchema.safeParse(body);
      if (!parsed.success) Object.assign(next, zodErrors(parsed.error.issues));
    } else if (!reason.trim()) next.reason = 'Required';
    if (!next.reason && reason.trim().length < REASON_MIN) next.reason = `Write at least ${REASON_MIN} characters.`;
    if (Object.keys(next).length > 0 || !body) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const r = await grant({ schoolId, body }).unwrap();
      toast(`Sent to the ${APPROVER_LABELS[r.role]} (${r.requestNo})`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      size="lg"
      title="Grant a concession"
      subtitle="Nothing changes on the student's dues until it is approved."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Send for approval
          </Button>
        </div>
      }
    >
      {form.isLoading ? (
        <Skeleton lines={8} />
      ) : form.error || !form.data ? (
        <Alert tone="danger">{errorMessage(form.error)}</Alert>
      ) : (
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          {form.data.types.length === 0 && <Alert tone="warning">No concession that needs approval is switched on. A Trustee can switch one on in Rules.</Alert>}

          {picked ? (
            <div className={styles.stackTight}>
              <TextField label="Student" value={picked.name} readOnly disabled />
              {!preset && (
                <div>
                  <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>
                    Choose another student
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className={styles.stackTight}>
              <TextField label="Student" required value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or admission number" error={errors.studentId} />
              <StudentList loading={search.isFetching} students={search.data ?? []} query={q} onPick={(s) => setPicked({ id: s.id, name: `${s.name} · ${s.className}` })} />
            </div>
          )}

          <Select label="Concession" required value={type} onChange={(e) => setType(e.target.value as HandType)} error={errors.type} placeholder="Pick a concession" options={form.data.types.map((t) => ({ value: t, label: t }))} />

          <RadioGroup legend="Value" inline error={errors.percent ?? errors.amount}>
            <Radio name="mode" label="Percent of tuition" checked={mode === 'percent'} onChange={() => setMode('percent')} />
            <Radio name="mode" label="Fixed amount" checked={mode === 'fixed'} onChange={() => setMode('fixed')} />
          </RadioGroup>
          {mode === 'percent' ? (
            <TextField label="Percent" required inputMode="decimal" suffixNode={<span style={{ paddingRight: 'var(--space-12)' }}>%</span>} value={percent} onChange={(e) => setPercent(e.target.value.replace(/[^\d.]/g, ''))} error={errors.percent} helper="More than 0, up to 100" />
          ) : (
            <TextField label="Amount" required inputMode="numeric" prefixNode="₹" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} error={errors.amount} helper="Whole rupees, for the whole year" />
          )}

          <fieldset className={styles.checkRow} style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className={styles.sectionTitle}>Fee heads it applies to</legend>
            {form.data.heads.map((h) => (
              <Checkbox key={h.id} label={h.name} checked={heads.includes(h.id)} onChange={(e) => setHeadIds(e.target.checked ? [...heads, h.id] : heads.filter((x) => x !== h.id))} />
            ))}
            {errors.headIds && <p role="alert" style={{ margin: 0, color: 'var(--color-danger-text)', fontSize: 'var(--font-size-sm)' }}>{errors.headIds}</p>}
          </fieldset>

          <Select label="Funded from" required value={source} onChange={(e) => setSource(e.target.value as FundSource)} error={errors.source} placeholder="Pick a source of funds" options={form.data.sources.map((s) => ({ value: s, label: s }))} />
          {source && needsScheme(source) && (
            <div className={styles.pair}>
              <TextField label="Scheme name" required value={scheme} onChange={(e) => setScheme(e.target.value)} error={errors.scheme} />
              <TextField label="Reference" value={reference} onChange={(e) => setReference(e.target.value)} error={errors.reference} />
            </div>
          )}
          <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} helper={`At least ${REASON_MIN} characters`} />
          <FileField label="Supporting document" file={file} onFile={onFile} accept=".pdf,.jpg,.jpeg,.png" error={fileError ?? errors.docs} helper={`Mark sheet, staff ID or income proof. PDF, JPG or PNG up to ${formatFileSize(MAX_FILE)}.`} />

          {liveError && <Alert tone="warning">{liveError}</Alert>}
          {live && (
            <Alert tone="info">
              <span className={styles.stackTight}>
                <strong>{`Value for this year: ${formatPaise(live.value)}`}</strong>
                <span>{`Needs the ${APPROVER_LABELS[live.role]}${live.needsOtp ? ', with an OTP' : ''}`}</span>
              </span>
            </Alert>
          )}
          <p className={styles.small}>Nothing changes on the student's dues until it is approved.</p>
        </div>
      )}
    </Drawer>
  );
}

function StudentList({ students, loading, query, onPick }: { students: ConcessionStudentDto[]; loading: boolean; query: string; onPick: (s: ConcessionStudentDto) => void }) {
  if (query.trim().length < 2) return <p className={styles.small}>Type at least 2 letters of the name or admission number.</p>;
  if (loading && students.length === 0) return <Skeleton lines={2} />;
  if (students.length === 0) return <p className={styles.small}>No active student matches.</p>;
  return (
    <ul className={styles.pickList} aria-label="Matching students">
      {students.map((s) => (
        <li key={s.id}>
          <button type="button" className={styles.pickItem} disabled={!!s.disabled} onClick={() => onPick(s)}>
            <span className={styles.cellName}>
              <strong>{s.name}</strong>
              <span className={styles.small}>{`${s.admissionNo} · ${s.className}${s.disabled ? ` · ${s.disabled}` : ''}`}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
