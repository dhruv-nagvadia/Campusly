import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { LeavePolicyDto, LeaveSettingsDto, LeaveTypeDto, PolicyRowDto } from '@/api/dto/leave';
import { useGetLeavePolicyQuery, useSaveLeavePolicyMutation } from '@/api/endpoints/leave';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  Modal,
  PageHeader,
  Radio,
  RadioGroup,
  Select,
  Switch,
  TextField,
  useToast,
  type Column,
} from '@/components/ui';
import {
  CREDIT_MODES,
  ENCASHMENT_MODES,
  MAX_LEAVE_TYPES,
  REMINDER_HOURS_MAX,
  REMINDER_HOURS_MIN,
  STAFF_CATEGORIES,
  STARTER_NOTE,
  type CreditMode,
  type EncashmentMode,
  type StaffCategory,
} from '@/domain/leave';
import { EMPLOYMENT_LABELS, EMPLOYMENT_TYPES, type EmploymentType } from '@/domain/staff';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { policySchema } from '@/lib/validationLeave';
import { istDay } from '@/features/fees/parts/today';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { focusFirstError, zodErrors, type FormErrors } from '../../students/forms';
import { LeaveTypeDrawer } from '../parts/LeaveTypeDrawer';
import shared from '../leave.module.css';
import styles from '../policy.module.css';

const ENCASH_LABEL: Record<EncashmentMode, string> = {
  'Not allowed': 'Not allowed',
  'At exit only': 'At exit only',
  'At year end': 'At year end, up to some days',
};
const REGULAR: EmploymentType[] = ['permanent', 'probation', 'contract'];

/** Typed text for the number fields, so "12." and an empty box can be typed. */
interface RowDraft {
  days: string;
  credit: CreditMode;
  proRata: boolean;
  employment: EmploymentType[];
  waitDays: string;
  carryLimit: string;
  encashment: EncashmentMode;
  encashDays: string;
  effectiveFrom: string;
}
type Shared = Omit<RowDraft, 'days'>;

interface SettingsDraft {
  saturdayHalf: boolean;
  sandwich: boolean;
  applyToday: boolean;
  sickAfterReturn: string;
  reminderHours: string;
}

const keyOf = (code: string, cat: StaffCategory): string => `${code}|${cat}`;
const toDraft = (r: PolicyRowDto): RowDraft => ({
  days: String(r.days),
  credit: r.credit,
  proRata: r.proRata,
  employment: [...r.employment],
  waitDays: String(r.waitDays),
  carryLimit: String(r.carryLimit),
  encashment: r.encashment,
  encashDays: String(r.encashDays),
  effectiveFrom: r.effectiveFrom,
});
const toSettings = (s: LeaveSettingsDto): SettingsDraft => ({
  saturdayHalf: s.saturdayHalf,
  sandwich: s.sandwich,
  applyToday: s.applyToday,
  sickAfterReturn: String(s.sickAfterReturn),
  reminderHours: String(s.reminderHours),
});

/** Number from typed text; blank or anything else is NaN so the same checks as the server flag it. */
const num = (t: string): number => (/^\d+(\.\d+)?$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
const whole = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);

function fromDraft(typeCode: string, category: StaffCategory, d: RowDraft): PolicyRowDto {
  return {
    typeCode,
    category,
    days: num(d.days),
    credit: d.credit,
    proRata: d.proRata,
    employment: d.employment,
    waitDays: whole(d.waitDays),
    carryLimit: num(d.carryLimit),
    encashment: d.encashment,
    encashDays: d.encashment === 'At year end' ? num(d.encashDays) : 0,
    effectiveFrom: d.effectiveFrom,
  };
}

const settingsOf = (s: SettingsDraft): LeaveSettingsDto => ({
  saturdayHalf: s.saturdayHalf,
  sandwich: s.sandwich,
  applyToday: s.applyToday,
  sickAfterReturn: whole(s.sickAfterReturn),
  reminderHours: whole(s.reminderHours),
});

const FIX: Record<string, string> = {
  days: 'Enter 0 to 365',
  waitDays: 'Use 0 to 365 days.',
  carryLimit: 'Use 0 to 300 days.',
  encashDays: 'Use 0 to 300 days.',
  sickAfterReturn: 'Use 0 to 7 days.',
  reminderHours: `Use ${REMINDER_HOURS_MIN} to ${REMINDER_HOURS_MAX} hours.`,
};

/** "Teachers get 12 CL and 10 SL a year; office staff get 12 CL, 10 SL and 15 EL." from the typed values. */
function previewOf(
  types: LeaveTypeDto[],
  days: (code: string, cat: StaffCategory) => number,
): string[] {
  return STAFF_CATEGORIES.map((cat) => {
    const bits = types
      .filter((t) => t.usesBalance && !t.statutory && t.status === 'Active')
      .map((t) => ({ code: t.code, n: days(t.code, cat) }))
      .filter((x) => x.n > 0)
      .map((x) => `${x.n} ${x.code}`);
    const who = cat === 'Teaching' ? 'Teachers' : 'Office staff';
    if (bits.length === 0) return `${who} get no leave with a balance.`;
    return `${who} get ${bits.length > 1 ? `${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}` : bits[0]} a year.`;
  });
}

/** Flow 13a, screen 6: leave types, days per year for each staff category, and the school-wide leave settings. */
export function LeavePolicyPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Leave policy');
  const { data, isLoading, error, refetch } = useGetLeavePolicyQuery({ schoolId });
  return (
    <div className={shared.page}>
      {!data && (
        <PageHeader
          title="Leave policy"
          subtitle="Set the leave types, the days each staff category gets, and the school settings."
        />
      )}
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <PolicyView schoolId={schoolId} data={data} />}
      </QueryState>
    </div>
  );
}

function PolicyView({ schoolId, data }: { schoolId: string; data: LeavePolicyDto }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveLeavePolicyMutation();
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [settingsEdit, setSettingsEdit] = useState<SettingsDraft | null>(null);
  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [below, setBelow] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<{ type: LeaveTypeDto | null } | null>(null);

  const locked = !!data.readOnlyReason || saving;
  const start = data.yearStart ?? istDay();
  const balanceTypes = data.types.filter((t) => t.usesBalance);
  const baseRow = (code: string, cat: StaffCategory): PolicyRowDto =>
    data.rows.find((r) => r.typeCode === code && r.category === cat) ?? {
      typeCode: code,
      category: cat,
      days: 0,
      credit: 'Yearly',
      proRata: true,
      employment: [...REGULAR],
      waitDays: 0,
      carryLimit: 0,
      encashment: 'Not allowed',
      encashDays: 0,
      effectiveFrom: start,
    };
  const rowOf = (code: string, cat: StaffCategory): RowDraft =>
    drafts[keyOf(code, cat)] ?? toDraft(baseRow(code, cat));
  const settings = settingsEdit ?? toSettings(data.settings);

  const dirty =
    Object.entries(drafts).some(([k, d]) => {
      const [code = '', cat = 'Teaching'] = k.split('|');
      return JSON.stringify(d) !== JSON.stringify(toDraft(baseRow(code, cat as StaffCategory)));
    }) ||
    (settingsEdit !== null &&
      JSON.stringify(settingsEdit) !== JSON.stringify(toSettings(data.settings)));

  const blocker = useBlocker(dirty && !saving);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const setDays = (code: string, cat: StaffCategory, text: string) =>
    setDrafts((d) => ({ ...d, [keyOf(code, cat)]: { ...rowOf(code, cat), days: text } }));
  /** Credit, pro-rata, employment, wait, carry forward, encashment and effective from are given for both categories at once. */
  const setShared = (code: string, patch: Partial<Shared>) =>
    setDrafts((d) => {
      const next = { ...d };
      for (const cat of STAFF_CATEGORIES)
        next[keyOf(code, cat)] = {
          ...(d[keyOf(code, cat)] ?? toDraft(baseRow(code, cat))),
          ...patch,
        };
      return next;
    });
  const setSetting = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) =>
    setSettingsEdit({ ...settings, [key]: value });

  /** Every row the server holds (hidden ones such as Maternity unchanged), the typed ones in place, and starter rows for a new type. */
  const allRows = (): PolicyRowDto[] => {
    const known = new Set(data.rows.map((r) => keyOf(r.typeCode, r.category)));
    const rows = data.rows.map((r) =>
      fromDraft(r.typeCode, r.category, rowOf(r.typeCode, r.category)),
    );
    for (const t of balanceTypes)
      for (const cat of STAFF_CATEGORIES)
        if (!known.has(keyOf(t.code, cat))) rows.push(fromDraft(t.code, cat, rowOf(t.code, cat)));
    return rows;
  };

  const problems = (): FormErrors => {
    const out: FormErrors = {};
    for (const r of allRows()) {
      if (!balanceTypes.some((t) => t.code === r.typeCode)) continue;
      const res = policySchema.shape.rows.element.safeParse(r);
      if (res.success) continue;
      for (const [field, message] of Object.entries(zodErrors(res.error.issues)))
        out[`${keyOf(r.typeCode, r.category)}.${field}`] = Number.isNaN(
          r[field as keyof PolicyRowDto],
        )
          ? (FIX[field] ?? message)
          : message;
    }
    const s = settingsOf(settings);
    const res = policySchema.shape.settings.safeParse(s);
    if (!res.success)
      for (const [field, message] of Object.entries(zodErrors(res.error.issues)))
        out[`settings.${field}`] = Number.isNaN(s[field as keyof LeaveSettingsDto])
          ? (FIX[field] ?? message)
          : message;
    return out;
  };
  const errors = tried ? problems() : {};

  const send = async (confirmBelowUsed: boolean) => {
    setBelow(null);
    setFormError(null);
    try {
      await save({
        schoolId,
        body: {
          rows: allRows(),
          settings: settingsOf(settings),
          ...(confirmBelowUsed ? { confirmBelowUsed: true } : {}),
        },
      }).unwrap();
      setDrafts({});
      setSettingsEdit(null);
      setTried(false);
      toast('Leave policy saved');
    } catch (e) {
      if (errorCode(e) === 'BELOW_USED') setBelow(errorMessage(e));
      else setFormError(errorMessage(e));
    }
  };

  const submit = () => {
    setTried(true);
    if (Object.keys(problems()).length > 0) return focusFirstError();
    void send(false);
  };

  const discard = () => {
    setDrafts({});
    setSettingsEdit(null);
    setTried(false);
    setFormError(null);
  };

  const preview = dirty
    ? previewOf(data.types, (code, cat) => num(rowOf(code, cat).days) || 0)
    : data.preview;
  const full = data.types.length >= MAX_LEAVE_TYPES;
  const addBlocked =
    data.readOnlyReason ?? (full ? `You can have at most ${MAX_LEAVE_TYPES} leave types.` : null);

  return (
    <div className={shared.page}>
      <PageHeader
        title="Leave policy"
        subtitle={
          data.yearName
            ? `Set the leave types, the days each staff category gets, and the school settings. Policy for ${data.yearName}.`
            : 'Set the leave types, the days each staff category gets, and the school settings.'
        }
        actions={
          <Button
            disabled={!!addBlocked}
            title={addBlocked ?? undefined}
            onClick={() => setDrawer({ type: null })}
          >
            Add leave type
          </Button>
        }
      />
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {!data.saved && <Alert tone="warning">{STARTER_NOTE}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <TypesCard data={data} onOpen={(t) => setDrawer({ type: t })} />

      <form
        noValidate
        className={shared.page}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Card title="Days per year">
          <div className={shared.stack}>
            <p className={shared.muted}>
              Days are in steps of 0.5. A change applies from its Effective from date; days already
              taken are never recalculated.
            </p>
            {balanceTypes.length === 0 && (
              <p className={shared.muted}>No leave type uses a balance yet.</p>
            )}
            {balanceTypes.map((t) => (
              <TypeBlock
                key={t.code}
                type={t}
                rowOf={rowOf}
                errors={errors}
                locked={locked}
                onDays={setDays}
                onShared={setShared}
              />
            ))}
          </div>
        </Card>

        <Card title="School settings">
          <div className={shared.stack}>
            <div className={styles.group}>
              <RadioGroup legend="Saturday counts as">
                <Radio
                  name="saturday"
                  label="1 day"
                  checked={!settings.saturdayHalf || !data.saturdayIsHalf}
                  onChange={() => setSetting('saturdayHalf', false)}
                  disabled={locked || !data.saturdayIsHalf}
                />
                <Radio
                  name="saturday"
                  label="Half day (0.5 day)"
                  checked={settings.saturdayHalf && data.saturdayIsHalf}
                  onChange={() => setSetting('saturdayHalf', true)}
                  disabled={locked || !data.saturdayIsHalf}
                />
              </RadioGroup>
              {!data.saturdayIsHalf && (
                <p className={shared.small}>
                  This applies only when the school&apos;s Saturday rule is half day. The rule is
                  set on the academic year.
                </p>
              )}
            </div>
            <Switch
              label="Sandwich rule"
              checked={settings.sandwich}
              onChange={(e) => setSetting('sandwich', e.target.checked)}
              disabled={locked}
              helper="Weekly offs and holidays between two days of leave also count as leave."
            />
            <Switch
              label="Staff can apply for today"
              checked={settings.applyToday}
              onChange={(e) => setSetting('applyToday', e.target.checked)}
              disabled={locked}
              helper="Leave can be applied for after the day has started."
            />
            <div className={styles.pair}>
              <TextField
                label="Sick leave can be applied after return (days)"
                required
                inputMode="numeric"
                autoComplete="off"
                value={settings.sickAfterReturn}
                onChange={(e) =>
                  setSetting('sickAfterReturn', e.target.value.replace(/[^\d]/g, ''))
                }
                disabled={locked}
                error={errors['settings.sickAfterReturn']}
                helper="0 to 7 days."
              />
              <TextField
                label="Remind the approver after (hours)"
                required
                inputMode="numeric"
                autoComplete="off"
                value={settings.reminderHours}
                onChange={(e) => setSetting('reminderHours', e.target.value.replace(/[^\d]/g, ''))}
                disabled={locked}
                error={errors['settings.reminderHours']}
                helper={`${REMINDER_HOURS_MIN} to ${REMINDER_HOURS_MAX} hours.`}
              />
            </div>
            <p className={shared.small}>
              The approval chain is set on the Approval rules page of the Trust.
            </p>
          </div>
        </Card>

        <Card title="In short">
          <ul className={styles.preview} aria-live="polite">
            {preview.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Card>

        <div className={styles.buttons}>
          <Button type="submit" loading={saving} disabled={!!data.readOnlyReason || !dirty}>
            Save
          </Button>
          <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
            Discard changes
          </Button>
          {dirty && <span className={shared.small}>You have changes that are not saved.</span>}
        </div>
        {data.updatedBy && data.updatedAt && (
          <p
            className={shared.small}
          >{`Last saved by ${data.updatedBy} on ${formatDateTime(data.updatedAt)}.`}</p>
        )}
      </form>

      {drawer && (
        <LeaveTypeDrawer
          key={drawer.type?.id ?? 'new'}
          schoolId={schoolId}
          type={drawer.type}
          count={data.types.length}
          readOnlyReason={data.readOnlyReason}
          onClose={() => setDrawer(null)}
        />
      )}

      <Modal
        open={below !== null}
        onClose={() => setBelow(null)}
        title="Some balances will go below zero"
        description={below ?? undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBelow(null)}>
              Go back
            </Button>
            <Button variant="danger" loading={saving} onClick={() => void send(true)}>
              Save anyway
            </Button>
          </>
        }
      />
      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to the leave policy are not saved."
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
    </div>
  );
}

/* ---------- leave types ---------- */

const balanceText = (t: LeaveTypeDto): string =>
  t.usesBalance ? 'Yes' : t.statutory ? 'By law' : 'No limit';

function TypesCard({ data, onOpen }: { data: LeavePolicyDto; onOpen: (t: LeaveTypeDto) => void }) {
  const verb = data.readOnlyReason ? 'View' : 'Edit';
  const status = (t: LeaveTypeDto) => (
    <span className={styles.badges}>
      <Badge tone={t.status === 'Active' ? 'success' : 'neutral'}>{t.status}</Badge>
      {t.system && <Badge tone="info">System</Badge>}
    </span>
  );
  const action = (t: LeaveTypeDto) => (
    <Button size="sm" variant="secondary" onClick={() => onOpen(t)}>
      {verb}
      <span className="sr-only">{` ${t.name}`}</span>
    </Button>
  );
  const columns: Column<LeaveTypeDto>[] = [
    { key: 'code', header: 'Code', cell: (t) => <strong>{t.code}</strong> },
    {
      key: 'name',
      header: 'Name',
      cell: (t) => (
        <span className={cn(styles.cellName, t.status === 'Off' && styles.dim)}>{t.name}</span>
      ),
    },
    { key: 'kind', header: 'Kind', cell: (t) => t.kind },
    { key: 'paid', header: 'Paid', cell: (t) => (t.paid ? 'Yes' : 'No') },
    { key: 'balance', header: 'Balance', cell: balanceText },
    { key: 'half', header: 'Half day', cell: (t) => (t.halfDay ? 'Yes' : 'No') },
    { key: 'status', header: 'Status', cell: status },
    { key: 'act', header: 'Action', align: 'right', cell: action },
  ];
  return (
    <Card
      title="Leave types"
      padded={false}
      actions={<span className={shared.small}>{`${data.types.length} of ${MAX_LEAVE_TYPES}`}</span>}
    >
      <div className={styles.switcher}>
      <div className={styles.tableOnly}>
        <DataTable caption="Leave types" columns={columns} rows={data.types} rowKey={(t) => t.id} />
      </div>
      <div className={styles.cardsOnly}>
        {data.types.map((t) => (
          <div key={t.id} className={cn(styles.typeCard, t.status === 'Off' && styles.dim)}>
            <div className={styles.typeHead}>
              <span className={styles.cellName}>
                <strong>{t.name}</strong>
                <span className={shared.small}>{`${t.code} · ${t.kind}`}</span>
              </span>
              {status(t)}
            </div>
            <span
              className={shared.small}
            >{`${t.paid ? 'Paid' : 'Unpaid'} · Balance: ${balanceText(t)} · Half day: ${t.halfDay ? 'Yes' : 'No'}`}</span>
            <div>{action(t)}</div>
          </div>
        ))}
      </div>
      </div>
    </Card>
  );
}

/* ---------- days per year of one type ---------- */

interface BlockProps {
  type: LeaveTypeDto;
  rowOf: (code: string, cat: StaffCategory) => RowDraft;
  errors: FormErrors;
  locked: boolean;
  onDays: (code: string, cat: StaffCategory, text: string) => void;
  onShared: (code: string, patch: Partial<Shared>) => void;
}

function TypeBlock({ type, rowOf, errors, locked, onDays, onShared }: BlockProps) {
  const first = rowOf(type.code, 'Teaching');
  const err = (cat: StaffCategory, field: string): string | undefined =>
    errors[`${keyOf(type.code, cat)}.${field}`];
  const e = (field: string): string | undefined =>
    err('Teaching', field) ?? err('Non-teaching', field);
  const toggleEmployment = (t: EmploymentType, on: boolean) =>
    onShared(type.code, {
      employment: on ? [...first.employment, t] : first.employment.filter((x) => x !== t),
    });
  const digits = (v: string) => v.replace(/[^\d.]/g, '');
  const wholeOnly = (v: string) => v.replace(/[^\d]/g, '');
  return (
    <section
      className={cn(styles.typeBlock, type.status === 'Off' && styles.dim)}
      aria-label={`${type.name} (${type.code})`}
    >
      <h3 className={styles.typeTitle}>
        {type.name} ({type.code}) {type.status === 'Off' && <Badge>Off</Badge>}
      </h3>
      <div className={styles.fields}>
        {STAFF_CATEGORIES.map((cat) => (
          <TextField
            key={cat}
            label={`${cat} days a year`}
            required
            inputMode="decimal"
            autoComplete="off"
            value={rowOf(type.code, cat).days}
            onChange={(ev) => onDays(type.code, cat, digits(ev.target.value))}
            disabled={locked}
            error={err(cat, 'days')}
            helper="0 to 365, in steps of 0.5."
          />
        ))}
        <Select
          label="Credit"
          value={first.credit}
          onChange={(ev) => onShared(type.code, { credit: ev.target.value as CreditMode })}
          disabled={locked}
          options={CREDIT_MODES.map((m) => ({ value: m, label: m }))}
          helper="Yearly gives all days at the start; Monthly adds a part each month."
        />
        <div className={styles.group}>
          <span className={styles.legend}>Joiner</span>
          <Switch
            label="Pro-rata for a joiner"
            checked={first.proRata}
            onChange={(ev) => onShared(type.code, { proRata: ev.target.checked })}
            disabled={locked}
            helper="Someone who joins during the year gets a part of the days."
          />
        </div>
        <TextField
          label="Wait after joining (days)"
          inputMode="numeric"
          autoComplete="off"
          value={first.waitDays}
          onChange={(ev) => onShared(type.code, { waitDays: wholeOnly(ev.target.value) })}
          disabled={locked}
          error={e('waitDays')}
          helper="0 to 365."
        />
        <TextField
          label="Carry forward limit (days)"
          inputMode="decimal"
          autoComplete="off"
          value={first.carryLimit}
          onChange={(ev) => onShared(type.code, { carryLimit: digits(ev.target.value) })}
          disabled={locked}
          error={e('carryLimit')}
          helper="Days that move to next year. 0 to 300."
        />
        <Select
          label="Encashment"
          value={first.encashment}
          onChange={(ev) => onShared(type.code, { encashment: ev.target.value as EncashmentMode })}
          disabled={locked}
          options={ENCASHMENT_MODES.map((m) => ({ value: m, label: ENCASH_LABEL[m] }))}
        />
        {first.encashment === 'At year end' && (
          <TextField
            label="Encash up to (days)"
            required
            inputMode="decimal"
            autoComplete="off"
            value={first.encashDays}
            onChange={(ev) => onShared(type.code, { encashDays: digits(ev.target.value) })}
            disabled={locked}
            error={e('encashDays')}
            helper="Paid out at the year end. 0 to 300."
          />
        )}
        <TextField
          label="Effective from"
          type="date"
          required
          value={first.effectiveFrom}
          onChange={(ev) => onShared(type.code, { effectiveFrom: ev.target.value })}
          disabled={locked}
          error={e('effectiveFrom')}
          helper="Past days are never recalculated."
        />
        <fieldset className={cn(styles.group, styles.span)}>
          <legend className={styles.legend}>Employment types that get this leave</legend>
          <div className={styles.checks}>
            {EMPLOYMENT_TYPES.map((t) => (
              <Checkbox
                key={t}
                label={EMPLOYMENT_LABELS[t]}
                checked={first.employment.includes(t)}
                onChange={(ev) => toggleEmployment(t, ev.target.checked)}
                disabled={locked}
              />
            ))}
          </div>
          {e('employment') && (
            <p role="alert" className={styles.error}>
              {e('employment')}
            </p>
          )}
        </fieldset>
      </div>
    </section>
  );
}
