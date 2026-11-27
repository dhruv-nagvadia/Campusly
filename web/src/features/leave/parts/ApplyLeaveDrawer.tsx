import { useEffect, useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { LeaveApplyInput, LeaveCheckDto, LeaveCheckInput, LeaveStaffOptionDto, MyLeaveDto } from '@/api/dto/leave';
import { useApplyLeaveMutation, useCheckLeaveMutation, useFindLeaveStaffQuery } from '@/api/endpoints/leave';
import { Alert, Button, Checkbox, Drawer, FileField, Radio, RadioGroup, Select, Skeleton, TextArea, TextField, useToast } from '@/components/ui';
import { type HalfDay, daysText, dateText, REASON_MAX, REASON_MIN, type Split } from '@/domain/leave';
import { formatFileSize } from '@/lib/format';
import { LEAVE_FILE_RE, LEAVE_FILES_MAX, applySchema, reasonError } from '@/lib/validationLeave';
import { serverFields, zodErrors } from '../../students/forms';
import styles from '../myLeave.module.css';

interface Props {
  open: boolean;
  schoolId: string;
  /** My leave: the types the person may use, who they are and what they may do. */
  my: MyLeaveDto;
  onClose: () => void;
  /** Called with the new application's id after the server accepted it. */
  onApplied: (id: string) => void;
}

/** Flow 13a, screen 2: ask for leave with the days, the balance and who decides shown before sending. */
export function ApplyLeaveDrawer(props: Props) {
  if (!props.open) return null;
  return <ApplyForm {...props} />;
}

interface FormState {
  forOther: boolean;
  staff: LeaveStaffOptionDto | null;
  onBehalfReason: string;
  typeCode: string;
  from: string;
  to: string;
  half: HalfDay;
  expectedDelivery: string;
  livingChildren: string;
  files: { name: string; size: number }[];
  docLater: boolean;
  contact: string;
  reason: string;
  split: Split | null;
}

type Errors = Record<string, string>;

const MAX_FILE = 5 * 1024 * 1024;
const ON_BEHALF_MIN = 10;
const ON_BEHALF_MAX = 200;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MOBILE_RE = /^[6-9]\d{9}$/;
const SHOWN_FIELDS = ['staffId', 'onBehalfReason', 'typeCode', 'from', 'to', 'half', 'expectedDelivery', 'livingChildren', 'attachments', 'reason', 'contact'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Thu 22 Oct" */
function dayLabel(iso: string): string {
  const wd = WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()] ?? '';
  return `${wd} ${dateText(iso).slice(0, -5)}`;
}

const partsLine = (split: Split, code: string): string => `${split.balanceDays} ${code} and ${split.withoutPayDays} without pay`;

function ApplyForm({ schoolId, my, onClose, onApplied }: Props) {
  const toast = useToast();
  const [run, { isLoading: submitting }] = useApplyLeaveMutation();
  const [check, { isLoading: checking }] = useCheckLeaveMutation();
  const staffless = !my.staff;
  const [f, setF] = useState<FormState>({
    forOther: staffless,
    staff: null,
    onBehalfReason: '',
    typeCode: '',
    from: '',
    to: '',
    half: 'none',
    expectedDelivery: '',
    livingChildren: '0',
    files: [],
    docLater: false,
    contact: '',
    reason: '',
    split: null,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [result, setResult] = useState<LeaveCheckDto | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);

  // staff picker (on behalf)
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const people = useFindLeaveStaffQuery({ schoolId, q }, { skip: !f.forOther });

  const tile = my.tiles.find((t) => t.code === f.typeCode);
  const maternity = tile?.kind === 'Maternity';

  const set = <K extends keyof FormState>(key: K, value: FormState[K], clear: string[] = [key as string]) => {
    setF((s) => ({ ...s, [key]: value }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of clear) delete next[k];
      return next;
    });
  };
  /** A change that alters the days: the split offer no longer fits. */
  const setDays = <K extends keyof FormState>(key: K, value: FormState[K], extra: Partial<FormState> = {}) => {
    setF((s) => ({ ...s, [key]: value, split: null, ...extra }));
    setErrors((e) => ({ ...e, from: '', to: '', half: '', typeCode: '' }));
  };

  /* ---------- the live check ---------- */

  const body: LeaveCheckInput | null = (() => {
    if (!f.typeCode || !DATE_RE.test(f.from) || (!maternity && (!DATE_RE.test(f.to) || f.to < f.from))) return null;
    if (f.forOther && !f.staff) return null;
    if (maternity && !DATE_RE.test(f.expectedDelivery)) return null;
    const children = Number(f.livingChildren);
    return {
      ...(f.forOther && f.staff ? { staffId: f.staff.staffId } : {}),
      typeCode: f.typeCode,
      from: f.from,
      to: maternity ? f.from : f.to,
      half: f.from === f.to && !maternity ? f.half : 'none',
      ...(maternity ? { expectedDelivery: f.expectedDelivery, livingChildren: Number.isInteger(children) && children >= 0 && children <= 10 ? children : 0 } : {}),
      attachments: f.files,
      ...(f.docLater ? { docLater: true } : {}),
      ...(f.split ? { split: f.split } : {}),
    };
  })();
  const key = body ? JSON.stringify(body) : '';

  useEffect(() => {
    if (!key) {
      setResult(null);
      setCheckError(null);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      setCheckError(null);
      check({ schoolId, body: JSON.parse(key) as LeaveCheckInput })
        .unwrap()
        .then((r) => live && setResult(r))
        .catch((e: unknown) => live && setCheckError(errorMessage(e)));
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key, again, schoolId, check]);

  const shown = key ? result : null;
  const problems = shown?.problems ?? [];
  const byField: Errors = {};
  const loose: string[] = [];
  for (const p of problems) {
    if (p.code === 'BALANCE_SHORT' && shown?.split) continue;
    if (p.field && SHOWN_FIELDS.includes(p.field)) byField[p.field] ??= p.message;
    else loose.push(p.message);
  }
  const fieldError = (name: string): string | undefined => errors[name] || byField[name] || undefined;

  /* ---------- files ---------- */

  const addFile = (file: File | null) => {
    if (!file) return;
    if (!LEAVE_FILE_RE.test(file.name)) return setFileError('Use PDF, JPG or PNG files.');
    if (file.size > MAX_FILE) return setFileError('Each file can be up to 5 MB.');
    if (f.files.length >= LEAVE_FILES_MAX) return setFileError(`Attach up to ${LEAVE_FILES_MAX} files.`);
    setFileError(undefined);
    setF((s) => ({ ...s, files: [...s.files, { name: file.name, size: file.size }], split: s.split }));
    setErrors((e) => ({ ...e, attachments: '' }));
  };
  const removeFile = (i: number) => {
    setFileError(undefined);
    setF((s) => ({ ...s, files: s.files.filter((_, n) => n !== i) }));
  };

  /* ---------- submit ---------- */

  const validate = (): Errors => {
    const e: Errors = {};
    if (f.forOther) {
      if (!f.staff) e.staffId = 'Choose a staff member';
      const n = f.onBehalfReason.trim().length;
      if (n < ON_BEHALF_MIN) e.onBehalfReason = `Write at least ${ON_BEHALF_MIN} characters.`;
      else if (n > ON_BEHALF_MAX) e.onBehalfReason = `Write at most ${ON_BEHALF_MAX} characters.`;
    }
    if (!f.typeCode) e.typeCode = 'Choose a leave type';
    if (!DATE_RE.test(f.from)) e.from = 'Check the dates';
    if (!maternity && (!DATE_RE.test(f.to) || (DATE_RE.test(f.from) && f.to < f.from))) e.to = 'Check the dates';
    if (maternity) {
      if (!DATE_RE.test(f.expectedDelivery)) e.expectedDelivery = 'Enter the expected delivery date';
      const c = Number(f.livingChildren);
      if (f.livingChildren.trim() === '' || !Number.isInteger(c) || c < 0 || c > 10) e.livingChildren = 'Enter 0 to 10';
    }
    const re = reasonError(f.reason);
    if (re) e.reason = re;
    if (f.contact.trim() && !MOBILE_RE.test(f.contact.trim())) e.contact = 'Enter a 10-digit mobile number.';
    return e;
  };

  const submit = async () => {
    setFormError(null);
    const e = validate();
    if (Object.keys(e).length > 0 || !body) {
      setErrors(e);
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    const payload: LeaveApplyInput = {
      ...body,
      reason: f.reason.trim(),
      ...(f.contact.trim() ? { contact: f.contact.trim() } : {}),
      ...(f.forOther ? { onBehalfReason: f.onBehalfReason.trim() } : {}),
    };
    const parsed = applySchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    try {
      const r = await run({ schoolId, body: payload }).unwrap();
      const goes = shown?.goesTo ? shown.goesTo.replace(/^Goes to /, '') : r.chain.filter((s) => s.state !== 'Skipped').map((s) => s.names.join(' or ')).join(', then ');
      toast(`${f.forOther && f.staff ? `Leave applied for ${f.staff.name}.` : 'Leave applied.'} ${r.no} goes to ${goes}.`);
      onApplied(r.id);
    } catch (err) {
      const code = errorCode(err);
      const fields = serverFields(err);
      if (code === 'BALANCE_SHORT' || code === 'BALANCE_CHANGED') {
        setFormError('The balance changed. Check the days again.');
        setAgain((n) => n + 1);
      } else if (fields) {
        setErrors(fields);
        const rest = Object.entries(fields).filter(([k]) => !SHOWN_FIELDS.includes(k));
        if (rest.length > 0) setFormError(rest.map(([, m]) => m).join(' '));
        setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      } else setFormError(errorMessage(err));
    }
  };

  /* ---------- pieces ---------- */

  const typeOptions = my.tiles.map((t) => {
    const off = !f.forOther && !t.eligible;
    return { value: t.code, label: off ? `${t.name} (${t.code}) - not available` : `${t.name} (${t.code})`, disabled: off };
  });
  const unavailable = f.forOther
    ? []
    : [...new Set(my.tiles.filter((t) => !t.eligible && t.reason).map((t) => (t.reason?.startsWith(t.name) ? t.reason : `${t.name}: ${t.reason}`)))];

  const staffOptions = [...(f.staff && !(people.data ?? []).some((p) => p.staffId === f.staff?.staffId) ? [f.staff] : []), ...(people.data ?? [])];

  const docLabel = tile?.kind === 'Sick' ? 'Medical certificate' : tile?.kind === 'Maternity' || tile?.kind === 'Paternity' ? 'Birth proof or medical certificate' : 'Document';
  const needsDoc = !!shown?.documentNeeded;
  const showDocs = needsDoc || f.files.length > 0 || tile?.kind === 'Sick' || tile?.kind === 'Maternity' || tile?.kind === 'Paternity';
  const docsLabel = needsDoc ? docLabel : `${docLabel} (optional)`;
  const docError = fieldError('attachments') ?? fileError;
  const taken = shown?.balance ? shown.balance.left - shown.balance.after : 0;
  const blocked = !!shown && !shown.ok && !(shown.split && shown.problems.every((p) => p.code === 'BALANCE_SHORT'));
  const splitCode = f.typeCode;

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      locked={submitting}
      title="Apply for leave"
      subtitle={f.forOther && f.staff ? `For ${f.staff.name}` : my.school.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button loading={submitting} disabled={checking || (!!shown && !shown.ok)} onClick={() => void submit()}>
            Send for approval
          </Button>
        </>
      }
    >
      <form
        noValidate
        className={styles.formStack}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}

        {my.can.onBehalf && (
          <>
            {my.staff ? (
              <RadioGroup legend="Who is this leave for?" inline>
                <Radio name="who" label="Me" checked={!f.forOther} onChange={() => setF((s) => ({ ...s, forOther: false, staff: null, typeCode: '', split: null }))} />
                <Radio name="who" label="Someone else" checked={f.forOther} onChange={() => setF((s) => ({ ...s, forOther: true, staff: null, typeCode: '', split: null }))} />
              </RadioGroup>
            ) : (
              <Alert tone="info">You have no staff record in this school, so you can apply for another staff member.</Alert>
            )}
            {f.forOther && (
              <>
                <TextField label="Find a staff member" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or staff code" />
                <Select
                  label="For"
                  required
                  value={f.staff?.staffId ?? ''}
                  placeholder="Choose a staff member"
                  options={staffOptions.map((p) => ({ value: p.staffId, label: `${p.name} · ${p.designation}${p.department ? `, ${p.department}` : ''}` }))}
                  onChange={(e) => {
                    const p = staffOptions.find((x) => x.staffId === e.target.value) ?? null;
                    setF((s) => ({ ...s, staff: p, split: null }));
                    setErrors((er) => ({ ...er, staffId: '' }));
                  }}
                  error={errors.staffId || undefined}
                  helper={people.isFetching ? 'Searching...' : people.isError ? 'We could not search staff. Try again.' : staffOptions.length === 0 ? 'No staff found.' : 'The staff member is told and can cancel this leave.'}
                />
                <TextArea
                  label="Reason for applying on behalf"
                  required
                  rows={2}
                  value={f.onBehalfReason}
                  onChange={(e) => set('onBehalfReason', e.target.value)}
                  error={errors.onBehalfReason || undefined}
                  helper={`${ON_BEHALF_MIN} to ${ON_BEHALF_MAX} characters`}
                />
              </>
            )}
          </>
        )}

        <Select
          label="Leave type"
          required
          value={f.typeCode}
          placeholder="Choose a leave type"
          options={typeOptions}
          onChange={(e) => setDays('typeCode', e.target.value, { half: 'none', files: [], docLater: false })}
          error={fieldError('typeCode')}
          helper={unavailable.length > 0 ? unavailable.join(' ') : undefined}
        />

        {tile && (
          <>
            <div className={styles.formRow}>
              <TextField
                label="From"
                type="date"
                required
                value={f.from}
                onChange={(e) => {
                  const from = e.target.value;
                  setDays('from', from, { to: !f.to || f.to < from || f.to === f.from ? from : f.to });
                }}
                error={fieldError('from')}
              />
              <TextField
                label="To"
                type="date"
                required
                value={maternity ? (shown?.to ?? '') : f.to}
                min={f.from || undefined}
                disabled={maternity}
                onChange={(e) => setDays('to', e.target.value, e.target.value !== f.from ? { half: 'none' } : {})}
                error={fieldError('to')}
                helper={maternity ? 'Maternity leave runs for the days set by law, from the first day. The last day is worked out for you.' : 'The same as From for one day.'}
              />
            </div>

            {!maternity && tile?.halfDay !== false && f.from && f.from === f.to && (
              <RadioGroup legend="Half day" inline error={fieldError('half')}>
                <Radio name="half" label="None" checked={f.half === 'none'} onChange={() => setDays('half', 'none')} />
                <Radio name="half" label="First half" checked={f.half === 'first'} onChange={() => setDays('half', 'first')} />
                <Radio name="half" label="Second half" checked={f.half === 'second'} onChange={() => setDays('half', 'second')} />
              </RadioGroup>
            )}

            {maternity && (
              <div className={styles.formRow}>
                <TextField label="Expected delivery date" type="date" required value={f.expectedDelivery} onChange={(e) => setDays('expectedDelivery', e.target.value)} error={fieldError('expectedDelivery')} />
                <TextField
                  label="Children already living"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={10}
                  required
                  value={f.livingChildren}
                  onChange={(e) => setDays('livingChildren', e.target.value)}
                  error={fieldError('livingChildren')}
                  helper="0 to 10"
                />
              </div>
            )}
          </>
        )}

        {body && checking && !shown && <Skeleton lines={4} />}
        {body && checkError && (
          <Alert
            tone="danger"
            title="We could not check the days"
            action={
              <Button size="sm" variant="secondary" onClick={() => setAgain((n) => n + 1)}>
                Try again
              </Button>
            }
          >
            {checkError}
          </Alert>
        )}

        {shown && shown.split && (
          <Alert
            tone="warning"
            action={
              <Button size="sm" variant="secondary" onClick={() => shown.split && setF((s) => ({ ...s, split: shown.split }))}>
                {shown.split.balanceDays === 0 ? `Apply all ${shown.split.withoutPayDays} days without pay` : `Split: ${partsLine(shown.split, splitCode)}`}
              </Button>
            }
          >
            {problems.find((p) => p.code === 'BALANCE_SHORT')?.message ?? 'The balance is short. Choose leave without pay for the rest.'}
          </Alert>
        )}
        {f.split && shown && !shown.split && (
          <Alert
            tone="success"
            action={
              <Button size="sm" variant="ghost" onClick={() => setF((s) => ({ ...s, split: null }))}>
                Undo split
              </Button>
            }
          >
            {`Split: ${partsLine(f.split, splitCode)}.`}
          </Alert>
        )}
        {loose.map((m) => (
          <Alert key={m} tone="danger">
            {m}
          </Alert>
        ))}

        {shown && shown.perDate.length > 0 && <Preview data={shown} code={f.typeCode} taken={taken} busy={checking} />}

        {tile && showDocs && (
          <div className={styles.section}>
            {f.files.map((file, i) => (
              <FileField
                key={`${file.name}-${i}`}
                label={i === 0 ? docsLabel : `${docLabel} ${i + 1}`}
                required={needsDoc && i === 0}
                file={{ name: file.name, size: file.size }}
                onFile={() => removeFile(i)}
                error={f.files.length >= LEAVE_FILES_MAX && i === f.files.length - 1 ? docError : undefined}
              />
            ))}
            {f.files.length < LEAVE_FILES_MAX && (
              <FileField
                label={f.files.length === 0 ? docsLabel : 'Add another file'}
                hideLabel={f.files.length > 0}
                required={needsDoc && f.files.length === 0}
                file={null}
                onFile={addFile}
                accept=".pdf,.jpg,.jpeg,.png"
                error={docError}
                helper={`PDF, JPG or PNG, up to ${LEAVE_FILES_MAX} files of ${formatFileSize(MAX_FILE)}`}
              />
            )}
            {needsDoc && shown?.documentLaterAllowed && f.files.length === 0 && (
              <Checkbox label="I will add the certificate within 3 days of returning" checked={f.docLater} onChange={(e) => setDays('docLater', e.target.checked)} />
            )}
          </div>
        )}

        <TextField
          label="Contact during leave (optional)"
          type="tel"
          inputMode="numeric"
          maxLength={10}
          value={f.contact}
          onChange={(e) => set('contact', e.target.value.replace(/\D/g, ''))}
          error={errors.contact || undefined}
          helper="A 10-digit mobile number"
        />
        <TextArea
          label="Reason"
          required
          value={f.reason}
          onChange={(e) => set('reason', e.target.value)}
          error={errors.reason || undefined}
          helper={`${REASON_MIN} to ${REASON_MAX} characters (${f.reason.trim().length} written)`}
        />
        {blocked && <p className={styles.small}>Fix the dates or the type above to send this leave.</p>}
      </form>
    </Drawer>
  );
}

/* ---------- preview ---------- */

function Preview({ data, code, taken, busy }: { data: LeaveCheckDto; code: string; taken: number; busy: boolean }) {
  const long = data.perDate.length > 31;
  const bal = data.balance;
  const trusteeOnly = data.chain.length === 1 && data.chain[0]?.label === 'Trustee';
  return (
    <section className={styles.preview} aria-label="Preview" aria-busy={busy || undefined}>
      <div className={styles.previewHead}>Preview</div>

      <div className={styles.previewBlock}>
        <span className={styles.previewLabel}>Days</span>
        {long ? (
          <p className={styles.previewValue}>{`${dateText(data.perDate[0]?.date ?? '')} to ${dateText(data.to)}`}</p>
        ) : (
          <ul className={styles.dateList}>
            {data.perDate.map((d) => (
              <li key={d.date} className={`${styles.dateItem} ${d.value === 0 ? styles.dateOff : ''}`}>
                <span>{dayLabel(d.date)}</span>
                <span>{d.value === 0 ? `Not counted${d.note ? `: ${d.note}` : ''}` : d.value}</span>
              </li>
            ))}
          </ul>
        )}
        <p className={`${styles.previewValue} ${styles.total}`}>{`= ${daysText(data.days)}`}</p>
        {(data.parts.length > 1 || data.parts.some((p) => p.typeCode !== code)) && <p className={styles.previewValue}>{data.parts.map((p) => `${p.typeCode} ${daysText(p.days)}`).join(', ')}</p>}
      </div>

      {bal && taken > 0 && (
        <div className={styles.previewBlock}>
          <span className={styles.previewLabel}>Balance</span>
          <p className={styles.previewValue}>{bal.after < 0 ? `${code}: ${bal.left} left, this needs ${taken}` : `${code}: ${bal.left} left, this takes ${taken}, ${bal.after} left`}</p>
        </div>
      )}

      {data.chain.length > 0 && (
        <div className={styles.previewBlock}>
          <span className={styles.previewLabel}>Goes to</span>
          <p className={styles.previewValue}>{trusteeOnly ? `A Trustee decides a Principal's leave${data.chain[0]?.names.length ? `: ${data.chain[0].names.join(' or ')}` : ''}` : data.goesTo.replace(/^Goes to /, '')}</p>
          {data.chain.some((s) => s.skipped) && (
            <ul className={styles.plain}>
              {data.chain
                .filter((s) => s.skipped)
                .map((s) => (
                  <li key={s.label} className={styles.small}>{`${s.label} is skipped${s.note ? `: ${s.note}` : ''}`}</li>
                ))}
            </ul>
          )}
        </div>
      )}

      {data.alsoOff.length > 0 && (
        <div className={styles.previewBlock}>
          <span className={styles.previewLabel}>Also off on these dates</span>
          <p className={styles.previewValue}>{data.alsoOff.join(', ')}</p>
        </div>
      )}

      {data.periods !== null && (
        <div className={styles.previewBlock}>
          <span className={styles.previewLabel}>Periods to cover</span>
          <p className={styles.previewValue}>{`${data.periods} ${data.periods === 1 ? 'period' : 'periods'} to cover`}</p>
        </div>
      )}
    </section>
  );
}
