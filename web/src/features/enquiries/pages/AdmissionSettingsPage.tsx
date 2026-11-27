import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { AdmissionSettingsDto, SettingsValues } from '@/api/dto/enquiries';
import { useGetAdmissionSettingsQuery, useSaveAdmissionSettingsMutation } from '@/api/endpoints/enquiries';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Checkbox, Form, PageHeader, Radio, RadioGroup, Select, Switch, TextField, useToast } from '@/components/ui';
import { EXTRA_FIELD_LABELS, EXTRA_FIELDS, rteSeats, type DocRule, type ExtraField } from '@/domain/admissions';
import { NO_CLASSES_IN_YEAR } from '@/domain/enquiries';
import type { ClassKey } from '@/domain/school';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '@/features/students/forms';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { admissionSettingsSchema } from '@/lib/validationEnquiries';
import styles from '../enquiries.module.css';

/** Flow 10, screen 16: the season rules, set once so everyone follows the same rules. */
export function AdmissionSettingsPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Admission settings');
  const { data, isLoading, error, refetch } = useGetAdmissionSettingsQuery(schoolId);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Admission settings"
        subtitle={data?.schoolName}
        breadcrumb={isTrust && data ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Admission settings' }] : undefined}
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <SettingsForm key={`${data.updatedAt ?? 0}`} schoolId={schoolId} data={data} />}
      </QueryState>
    </div>
  );
}

interface Draft {
  yearId: string;
  open: boolean;
  cutoffDate: string;
  minAge: Record<string, string>;
  registrationFee: string;
  offerDays: string;
  interactionFromClass: string;
  rteClass: string;
  rtePercent: string;
  managementLimit: Record<string, string>;
  docRules: DocRule[];
  extras: ExtraField[];
  visitSlotLimit: string;
  escalationDays: string;
}

const text = (m: Record<string, number>, keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, String(m[k] ?? 0)]));
const num = (v: string): number => (v.trim() === '' ? Number.NaN : Number(v));
const nums = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, num(v)]));

function toDraft(d: AdmissionSettingsDto): Draft {
  const v = d.values;
  const keys = d.classes.map((c) => c.key);
  return {
    yearId: v.yearId ?? '',
    open: v.open,
    cutoffDate: v.cutoffDate,
    minAge: text(v.minAge, keys),
    registrationFee: String(v.registrationFee),
    offerDays: String(v.offerDays),
    interactionFromClass: v.interactionFromClass ?? '',
    rteClass: v.rteClass ?? '',
    rtePercent: String(v.rtePercent),
    managementLimit: text(v.managementLimit, keys),
    docRules: v.docRules.map((r) => ({ ...r, classKeys: r.classKeys === 'all' ? ('all' as const) : [...r.classKeys] })),
    extras: [...v.extras],
    visitSlotLimit: String(v.visitSlotLimit),
    escalationDays: String(v.escalationDays),
  };
}

const toValues = (d: Draft): SettingsValues => ({
  yearId: d.yearId || null,
  open: d.open,
  cutoffDate: d.cutoffDate,
  minAge: nums(d.minAge),
  registrationFee: num(d.registrationFee),
  offerDays: num(d.offerDays),
  interactionFromClass: (d.interactionFromClass || null) as ClassKey | null,
  rteClass: (d.rteClass || null) as ClassKey | null,
  rtePercent: num(d.rtePercent),
  managementLimit: nums(d.managementLimit),
  docRules: d.docRules,
  extras: d.extras,
  visitSlotLimit: num(d.visitSlotLimit),
  escalationDays: num(d.escalationDays),
});

function SettingsForm({ schoolId, data }: { schoolId: string; data: AdmissionSettingsDto }) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveAdmissionSettingsMutation();
  const [draft, setDraft] = useState<Draft>(() => toDraft(data));
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const can = data.can.edit;
  const why = data.readOnlyReason ?? 'Your role can only view these settings.';
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setIn = (key: 'minAge' | 'managementLimit', classKey: string, value: string) => setDraft((d) => ({ ...d, [key]: { ...d[key], [classKey]: value } }));

  const year = data.years.find((y) => y.id === draft.yearId);
  const yearHasNoClasses = !!year && year.classCount === 0;
  const rteCap = data.classes.find((c) => c.key === draft.rteClass)?.capacity ?? 0;
  const rtePct = num(draft.rtePercent);

  const toggleExtra = (e: ExtraField, on: boolean) => set('extras', on ? [...draft.extras, e] : draft.extras.filter((x) => x !== e));
  const setRule = (i: number, patch: Partial<DocRule>) => set('docRules', draft.docRules.map((r, at) => (at === i ? { ...r, ...patch } : r)));
  const toggleRuleClass = (i: number, key: ClassKey, on: boolean) => {
    const rule = draft.docRules[i];
    if (!rule) return;
    const current = rule.classKeys === 'all' ? [] : rule.classKeys;
    setRule(i, { classKeys: on ? [...current, key] : current.filter((k) => k !== key) });
  };

  const submit = async () => {
    setFormError(null);
    const values = toValues(draft);
    const parsed = admissionSettingsSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await save({ schoolId, body: values }).unwrap();
      toast('Settings saved');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Form
      className={styles.formWide}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {!can && <Alert tone="info">{why}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}
      {!data.saved && can && <Alert tone="info">Settings have not been saved for this school yet. The values below are the usual starting points.</Alert>}
      {data.updatedBy && data.updatedAt && <p className={styles.small}>Last saved by {data.updatedBy}, {formatDateTime(data.updatedAt)}.</p>}

      <Card title="Season">
        <div className={styles.stack}>
          <Select
            label="Year admitting for"
            required
            placeholder="Choose the academic year you are admitting for"
            value={draft.yearId}
            onChange={(e) => set('yearId', e.target.value)}
            disabled={!can || !!data.yearLockedReason}
            options={data.years.map((y) => ({ value: y.id, label: `${y.name}${y.status === 'current' ? ' (current)' : ''}${y.classCount === 0 ? ', no classes yet' : ''}` }))}
            helper={data.yearLockedReason ?? (can ? undefined : 'Only the Administrative Officer and Principal can change this.')}
            error={errors.yearId}
          />
          {yearHasNoClasses && year && <Alert tone="warning">{NO_CLASSES_IN_YEAR(year.name)} Set up classes for the year first (Academic setup), then choose its entry classes below.</Alert>}
          <Switch
            label="Admissions open"
            checked={draft.open}
            onChange={(e) => set('open', e.target.checked)}
            disabled={!can}
            helper={draft.open ? 'The public enquiry link and the parent pages work.' : 'The public enquiry link shows "Admissions are closed." The desk can still add enquiries.'}
          />
        </div>
      </Card>

      <Card title="Age rules">
        <div className={styles.stack}>
          <TextField
            label="Cut-off date"
            type="date"
            required
            value={draft.cutoffDate}
            onChange={(e) => set('cutoffDate', e.target.value)}
            disabled={!can}
            helper="A child's age is counted on this date. It comes from your board or state rules and can be adjusted."
            error={errors.cutoffDate}
          />
          <fieldset className={styles.fieldset}>
            <legend className={styles.formTitle}>Minimum age on the cut-off date</legend>
            {data.classes.length === 0 ? (
              <p className={styles.muted}>This school has no entry classes yet.</p>
            ) : (
              <div className={styles.ageGrid}>
                {data.classes.map((c) => (
                  <TextField
                    key={c.key}
                    label={c.label}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={18}
                    value={draft.minAge[c.key] ?? ''}
                    onChange={(e) => setIn('minAge', c.key, e.target.value)}
                    disabled={!can}
                    helper="years"
                    error={errors[`minAge.${c.key}`]}
                  />
                ))}
              </div>
            )}
          </fieldset>
        </div>
      </Card>

      <Card title="Fees and offers">
        <div className={styles.pair}>
          <TextField
            label="Registration fee (Rs)"
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.registrationFee}
            onChange={(e) => set('registrationFee', e.target.value)}
            disabled={!can}
            helper="Zero means no registration fee. RTE children never pay it."
            error={errors.registrationFee}
          />
          <TextField
            label="Offer validity (days)"
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            value={draft.offerDays}
            onChange={(e) => set('offerDays', e.target.value)}
            disabled={!can}
            helper="How long a seat is held after an offer. A whole number from 1 to 60."
            error={errors.offerDays}
          />
        </div>
      </Card>

      <Card title="Admission steps">
        <div className={styles.stack}>
          <Select
            label="Interaction needed from class"
            value={draft.interactionFromClass}
            onChange={(e) => set('interactionFromClass', e.target.value)}
            disabled={!can}
            options={[{ value: '', label: 'No class needs an interaction' }, ...data.classes.map((c) => ({ value: c.key, label: c.label }))]}
            helper="This class and higher have an interaction with the Principal before a decision. RTE children never do."
            error={errors.interactionFromClass}
          />
          <div className={styles.pair}>
            <Select
              label="RTE entry class"
              value={draft.rteClass}
              onChange={(e) => set('rteClass', e.target.value)}
              disabled={!can}
              options={[{ value: '', label: 'No RTE seats' }, ...data.classes.map((c) => ({ value: c.key, label: c.label }))]}
              error={errors.rteClass}
            />
            <TextField
              label="RTE percent"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              value={draft.rtePercent}
              onChange={(e) => set('rtePercent', e.target.value)}
              disabled={!can}
              helper={draft.rteClass && rteCap > 0 && Number.isFinite(rtePct) ? `${rteSeats(rteCap, rtePct)} of ${rteCap} seats, rounded down.` : 'Seats are rounded down.'}
              error={errors.rtePercent}
            />
          </div>
          <fieldset className={styles.fieldset}>
            <legend className={styles.formTitle}>Management quota seats</legend>
            {data.classes.length === 0 ? (
              <p className={styles.muted}>This school has no entry classes yet.</p>
            ) : (
              <div className={styles.ageGrid}>
                {data.classes.map((c) => (
                  <TextField
                    key={c.key}
                    label={c.label}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={draft.managementLimit[c.key] ?? ''}
                    onChange={(e) => setIn('managementLimit', c.key, e.target.value)}
                    disabled={!can}
                    helper="seats"
                    error={errors[`managementLimit.${c.key}`]}
                  />
                ))}
              </div>
            )}
          </fieldset>
        </div>
      </Card>

      <Card title="Documents per class">
        <div className={styles.stack}>
          <p className={styles.muted}>Papers the parent uploads after registering. A mandatory paper must be uploaded and checked before the child can be sent for a decision.</p>
          <div>
            {draft.docRules.map((rule, i) => {
              const label = data.docTypes.find((t) => t.type === rule.type)?.label ?? rule.type;
              const some = rule.classKeys !== 'all';
              return (
                <div key={rule.type} className={styles.docRow}>
                  <div className={styles.pair}>
                    <Switch label={label} checked={rule.enabled} onChange={(e) => setRule(i, { enabled: e.target.checked })} disabled={!can} />
                    <Checkbox label="Mandatory" checked={rule.mandatory} onChange={(e) => setRule(i, { mandatory: e.target.checked })} disabled={!can || !rule.enabled} />
                  </div>
                  {rule.enabled && (
                    <>
                      <RadioGroup legend={`${label}: asked for`} inline error={errors[`docRules.${i}.classKeys`]}>
                        <Radio name={`doc-${rule.type}`} label="All classes" checked={!some} onChange={() => setRule(i, { classKeys: 'all' })} disabled={!can} />
                        <Radio name={`doc-${rule.type}`} label="Only some classes" checked={some} onChange={() => setRule(i, { classKeys: some ? rule.classKeys : [] })} disabled={!can} />
                      </RadioGroup>
                      {some && (
                        <div className={styles.checkGrid}>
                          {data.classes.map((c) => (
                            <Checkbox
                              key={c.key}
                              label={c.label}
                              checked={Array.isArray(rule.classKeys) && rule.classKeys.includes(c.key)}
                              onChange={(e) => toggleRuleClass(i, c.key, e.target.checked)}
                              disabled={!can}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <Card title="Registration form extras">
        <div className={styles.stack}>
          <p className={styles.muted}>Optional details the registration form can ask. Category, religion, Aadhaar and APAAR ID are asked only with the parent's consent.</p>
          <div className={styles.switches}>
            {EXTRA_FIELDS.map((f) => (
              <Switch key={f} label={EXTRA_FIELD_LABELS[f]} checked={draft.extras.includes(f)} onChange={(e) => toggleExtra(f, e.target.checked)} disabled={!can} />
            ))}
          </div>
        </div>
      </Card>

      <Card title="Visits and follow-ups">
        <div className={styles.pair}>
          <TextField
            label="Visit slot limit"
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            value={draft.visitSlotLimit}
            onChange={(e) => set('visitSlotLimit', e.target.value)}
            disabled={!can}
            helper="Campus visits allowed in one time slot."
            error={errors.visitSlotLimit}
          />
          <TextField
            label="Follow-up escalation (days)"
            type="number"
            inputMode="numeric"
            min={1}
            max={30}
            value={draft.escalationDays}
            onChange={(e) => set('escalationDays', e.target.value)}
            disabled={!can}
            helper="When a follow-up is this many days late, the Administrative Officer and Principal get a daily notice."
            error={errors.escalationDays}
          />
        </div>
      </Card>

      {can && (
        <div className={styles.stickyFooter}>
          <Button variant="secondary" onClick={() => { setDraft(toDraft(data)); setErrors({}); setFormError(null); }} disabled={isLoading}>
            Discard changes
          </Button>
          <Button type="submit" loading={isLoading}>
            Save settings
          </Button>
        </div>
      )}
    </Form>
  );
}
