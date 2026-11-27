import { Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ExemptionDto, ProxyRulesDto, RulesDto } from '@/api/dto/substitutions';
import { useGetProxyRulesQuery, useRemoveProxyExemptionMutation, useSaveProxyRulesMutation } from '@/api/endpoints/substitutions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Checkbox, EmptyState, Modal, PageHeader, Select, Switch, TextField, useToast } from '@/components/ui';
import {
  ALLOWANCE_MODE_LABELS,
  ALLOWANCE_MODES,
  allowancePaise,
  ALERT_MIN_MAX,
  ALERT_MIN_MIN,
  DAY_LIMIT_MAX,
  DAY_LIMIT_MIN,
  FREE_MAX,
  LONG_LEAVE_MAX,
  LONG_LEAVE_MIN,
  MERGE_LIMIT_MAX,
  MERGE_LIMIT_MIN,
  proxiesText,
  RATE_MAX,
  rulesProblems,
  WEEK_LIMIT_MAX,
  WEEK_LIMIT_MIN,
  type AllowanceMode,
  type ProxyRules,
} from '@/domain/substitution';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import { ExemptionDrawer } from '../parts/ExemptionDrawer';
import { SubstitutionNav } from '../parts/SubstitutionNav';
import styles from '../rules.module.css';

const READ_ONLY_FALLBACK = 'Only the Principal changes these rules.';
const SUBTITLE = 'Set how many proxy periods a teacher may be asked to take, who is left out, and whether proxies are paid.';
const ALLOWANCE_OFF_NOTE = 'Used only when the allowance is Per proxy period.';
/** The boxes whose typed text `rulesProblems` checks. */
const FIELD_KEYS = ['maxPerDay', 'maxPerWeek', 'alertMinutes', 'eveningNotice', 'mergeLimit', 'allowanceMode', 'rate', 'freePerMonth', 'longLeaveDays'] as const;

/** Typed text for the number and time boxes, so an empty box can be typed. */
interface Draft {
  maxPerDay: string;
  maxPerWeek: string;
  administrativeOfficerRuns: boolean;
  pendingCreatesNeeds: boolean;
  alertMinutes: string;
  eveningNotice: string;
  mergeLimit: string;
  allowanceMode: AllowanceMode;
  rate: string;
  freePerMonth: string;
  longLeaveDays: string;
  exemptDesignations: string[];
}

const sorted = (list: readonly string[]): string[] => [...new Set(list)].sort((a, b) => a.localeCompare(b));

const toDraft = (r: ProxyRulesDto): Draft => ({
  maxPerDay: String(r.maxPerDay),
  maxPerWeek: String(r.maxPerWeek),
  administrativeOfficerRuns: r.administrativeOfficerRuns,
  pendingCreatesNeeds: r.pendingCreatesNeeds,
  alertMinutes: String(r.alertMinutes),
  eveningNotice: r.eveningNotice,
  mergeLimit: String(r.mergeLimit),
  allowanceMode: r.allowanceMode,
  rate: String(r.rate),
  freePerMonth: String(r.freePerMonth),
  longLeaveDays: String(r.longLeaveDays),
  exemptDesignations: sorted(r.exemptDesignations),
});

/** Whole number from typed text; blank or anything else is NaN so the same checks as the server flag it. */
const whole = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
const digits = (v: string): string => v.replace(/[^\d]/g, '');
/** Only characters a time can hold get through; the format itself is checked on Save. */
const timeText = (v: string): string => v.replace(/[^\d:]/g, '').slice(0, 5);

const rulesOf = (d: Draft): ProxyRules => ({
  maxPerDay: whole(d.maxPerDay),
  maxPerWeek: whole(d.maxPerWeek),
  administrativeOfficerRuns: d.administrativeOfficerRuns,
  pendingCreatesNeeds: d.pendingCreatesNeeds,
  alertMinutes: whole(d.alertMinutes),
  eveningNotice: d.eveningNotice.trim(),
  mergeLimit: whole(d.mergeLimit),
  allowanceMode: d.allowanceMode,
  rate: whole(d.rate),
  freePerMonth: whole(d.freePerMonth),
  longLeaveDays: whole(d.longLeaveDays),
  exemptDesignations: d.exemptDesignations,
});

/** The typed rules with every bad value replaced by the saved one, so the sentences under the form always read well. */
function readable(d: Draft, base: ProxyRulesDto): ProxyRules {
  const typed = rulesOf(d);
  const bad = rulesProblems(typed);
  const pick = <K extends 'maxPerDay' | 'maxPerWeek' | 'alertMinutes' | 'mergeLimit' | 'rate' | 'freePerMonth' | 'longLeaveDays'>(k: K): ProxyRules[K] => (bad[k] ? base[k] : typed[k]);
  return {
    ...typed,
    maxPerDay: pick('maxPerDay'),
    maxPerWeek: pick('maxPerWeek'),
    alertMinutes: pick('alertMinutes'),
    mergeLimit: pick('mergeLimit'),
    rate: pick('rate'),
    freePerMonth: pick('freePerMonth'),
    longLeaveDays: pick('longLeaveDays'),
    eveningNotice: bad.eveningNotice ? base.eveningNotice : typed.eveningNotice,
  };
}

/** Flow 13e, screen E7: the proxy limits, the allowance, who is left out, and the chart settings. The Principal edits; everyone else reads. */
export function ProxyRulesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Proxy rules');
  const { data, isLoading, error, refetch } = useGetProxyRulesQuery({ schoolId });
  const header = <PageHeader title="Proxy rules" subtitle={SUBTITLE} />;

  if (isApiError(error) && error.status === 403) {
    return (
      <div className={styles.page}>
        {header}
        <SubstitutionNav schoolId={schoolId} />
        <EmptyState icon={Lock} title="You do not have access to the substitution chart.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <SubstitutionNav schoolId={schoolId} can={data?.can} />
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <RulesView schoolId={schoolId} data={data} />}
      </QueryState>
    </div>
  );
}

function RulesView({ schoolId, data }: { schoolId: string; data: RulesDto }) {
  const toast = useToast();
  const [saveRules, { isLoading: saving }] = useSaveProxyRulesMutation();
  const [edit, setEdit] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  // What the server returned after a save, shown until the refetch brings the same values (no flash of the old ones).
  const [fresh, setFresh] = useState<{ from: RulesDto; result: RulesDto } | null>(null);
  const base = fresh && fresh.from === data ? fresh.result : data;

  const baseDraft = toDraft(base.rules);
  const draft = edit ?? baseDraft;
  const dirty = edit !== null && JSON.stringify(edit) !== JSON.stringify(baseDraft);
  const can = base.can.rules;
  const locked = !can || saving;
  const reason = can ? null : (base.can.readOnlyReason ?? READ_ONLY_FALLBACK);
  const allowanceOff = draft.allowanceMode !== 'per_proxy';

  const blocker = useBlocker(dirty && !saving);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (patch: Partial<Draft>) => {
    setEdit({ ...draft, ...patch });
    setServerErrors({});
    setFormError(null);
  };
  const toggleDesignation = (name: string, on: boolean) => change({ exemptDesignations: sorted(on ? [...draft.exemptDesignations, name] : draft.exemptDesignations.filter((d) => d !== name)) });

  // While the allowance is off its two boxes are disabled, so a bad typed value there is replaced by the saved one instead of blocking Save.
  const effective = (): ProxyRules => {
    const r = rulesOf(draft);
    if (allowanceOff) {
      const p = rulesProblems(r);
      if (p.rate) r.rate = base.rules.rate;
      if (p.freePerMonth) r.freePerMonth = base.rules.freePerMonth;
    }
    return r;
  };
  const problems = (): FormErrors => rulesProblems(effective());
  const errors: FormErrors = { ...serverErrors, ...(tried ? problems() : {}) };

  const submit = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(problems()).length > 0) return focusFirstError();
    try {
      const result = await saveRules({ schoolId, body: effective() }).unwrap();
      setFresh({ from: data, result });
      setEdit(null);
      setTried(false);
      setServerErrors({});
      toast('Proxy rules saved');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          const k = name.replace(/^rules\./, '');
          if ((FIELD_KEYS as readonly string[]).includes(k)) mapped[k] = msg;
          else rest.push(msg);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const discard = () => {
    setEdit(null);
    setTried(false);
    setServerErrors({});
    setFormError(null);
  };

  const shown = readable(draft, base.rules);
  const exampleCount = shown.freePerMonth + 3;
  const summary: string[] = [
    `A teacher can take up to ${proxiesText(shown.maxPerDay)} a day and ${shown.maxPerWeek} a week (Monday to Saturday).`,
    shown.allowanceMode === 'per_proxy'
      ? `Each proxy period pays Rs ${shown.rate} after the first ${shown.freePerMonth} in a month. Example: ${exampleCount} proxies in a month pays ${formatPaise(allowancePaise(exampleCount, shown))}.`
      : 'Proxies are not paid. Only the counts are kept.',
    `A period with no teacher is flagged ${shown.alertMinutes} ${shown.alertMinutes === 1 ? 'minute' : 'minutes'} before it starts. The evening notice goes out at ${shown.eveningNotice}.`,
    `A merged class can have up to ${shown.mergeLimit} students.`,
    `${shown.pendingCreatesNeeds ? 'A leave that is not approved yet also creates periods to cover.' : 'Only approved leave and marked absence create periods to cover.'} ${shown.administrativeOfficerRuns ? 'The Administrative Officer may run the chart.' : 'The Administrative Officer cannot run the chart.'}`,
  ];

  const designations = sorted([...base.designations, ...base.rules.exemptDesignations, ...draft.exemptDesignations]);

  return (
    <div className={styles.page}>
      {reason && <Alert tone="info">{reason}</Alert>}
      {base.starterNote && <Alert tone="warning">{`${base.starterNote} The Principal saves the rules to confirm them.`}</Alert>}
      {base.updatedByName && <p className={styles.small}>{`Last saved by ${base.updatedByName}.`}</p>}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <form
        noValidate
        className={styles.page}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Card title="Limits for one teacher">
          <div className={styles.stack}>
            <p className={styles.muted}>A teacher who is at a limit is listed last and needs a reason from the person who runs the chart. A teacher who is in two places at once is never offered.</p>
            <div className={styles.fields}>
              <TextField
                label="Most proxy periods in a day"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.maxPerDay}
                onChange={(e) => change({ maxPerDay: digits(e.target.value) })}
                disabled={locked}
                error={errors.maxPerDay}
                helper={`A whole number, ${DAY_LIMIT_MIN} to ${DAY_LIMIT_MAX}.`}
              />
              <TextField
                label="Most proxy periods in a week"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.maxPerWeek}
                onChange={(e) => change({ maxPerWeek: digits(e.target.value) })}
                disabled={locked}
                error={errors.maxPerWeek}
                helper={`The week runs Monday to Saturday. ${WEEK_LIMIT_MIN} to ${WEEK_LIMIT_MAX}, not less than the daily limit.`}
              />
            </div>
          </div>
        </Card>

        <Card title="Who runs the chart and what counts">
          <div className={styles.stack}>
            <Switch
              label="The Administrative Officer may run the substitution chart"
              checked={draft.administrativeOfficerRuns}
              onChange={(e) => change({ administrativeOfficerRuns: e.target.checked })}
              disabled={locked}
              helper="The Coordinator (for their own section), the Vice Principal and the Principal always can."
            />
            <Switch
              label="A leave that is not approved yet creates periods to cover"
              checked={draft.pendingCreatesNeeds}
              onChange={(e) => change({ pendingCreatesNeeds: e.target.checked })}
              disabled={locked}
              helper="These periods carry the tag Leave not approved yet. A leave that is rejected or cancelled never removes a proxy by itself."
            />
          </div>
        </Card>

        <Card title="Alerts and notices">
          <div className={styles.fields}>
            <TextField
              label="Warn this many minutes before a period starts with no teacher"
              required
              inputMode="numeric"
              autoComplete="off"
              value={draft.alertMinutes}
              onChange={(e) => change({ alertMinutes: digits(e.target.value) })}
              disabled={locked}
              error={errors.alertMinutes}
              helper={`${ALERT_MIN_MIN} to ${ALERT_MIN_MAX} minutes. The chart manager and the Principal are told.`}
            />
            <TextField
              label="Evening notice time"
              required
              inputMode="numeric"
              autoComplete="off"
              placeholder="HH:MM"
              value={draft.eveningNotice}
              onChange={(e) => change({ eveningNotice: timeText(e.target.value) })}
              disabled={locked}
              error={errors.eveningNotice}
              helper="Teachers get the next day's proxies at this time, as HH:MM."
            />
          </div>
        </Card>

        <Card title="Merging classes">
          <div className={styles.fields}>
            <TextField
              label="Largest merged class (students)"
              required
              inputMode="numeric"
              autoComplete="off"
              value={draft.mergeLimit}
              onChange={(e) => change({ mergeLimit: digits(e.target.value) })}
              disabled={locked}
              error={errors.mergeLimit}
              helper={`${MERGE_LIMIT_MIN} to ${MERGE_LIMIT_MAX}. A bigger merge shows a warning before it is saved.`}
            />
          </div>
        </Card>

        <Card title="Proxy allowance">
          <div className={styles.stack}>
            <p className={styles.muted}>Pay a fixed amount for each proxy period. Only periods taken by a teacher count; merged classes, the library and games carry no allowance.</p>
            <div className={styles.fields}>
              <Select
                label="Allowance"
                required
                value={draft.allowanceMode}
                onChange={(e) => change({ allowanceMode: e.target.value as AllowanceMode })}
                disabled={locked}
                options={ALLOWANCE_MODES.map((m) => ({ value: m, label: ALLOWANCE_MODE_LABELS[m] }))}
                error={errors.allowanceMode}
              />
              <TextField
                label="Rate for one proxy period (rupees)"
                inputMode="numeric"
                autoComplete="off"
                value={draft.rate}
                onChange={(e) => change({ rate: digits(e.target.value) })}
                disabled={locked || allowanceOff}
                error={allowanceOff ? undefined : errors.rate}
                helper={allowanceOff ? ALLOWANCE_OFF_NOTE : `Whole rupees, 1 to ${RATE_MAX}.`}
              />
              <TextField
                label="Free proxies in a month"
                inputMode="numeric"
                autoComplete="off"
                value={draft.freePerMonth}
                onChange={(e) => change({ freePerMonth: digits(e.target.value) })}
                disabled={locked || allowanceOff}
                error={allowanceOff ? undefined : errors.freePerMonth}
                helper={allowanceOff ? ALLOWANCE_OFF_NOTE : `0 to ${FREE_MAX}. The allowance starts after these.`}
              />
            </div>
          </div>
        </Card>

        <Card title="Long leave">
          <div className={styles.fields}>
            <TextField
              label="A leave is long when it is more than this many school days"
              required
              inputMode="numeric"
              autoComplete="off"
              value={draft.longLeaveDays}
              onChange={(e) => change({ longLeaveDays: digits(e.target.value) })}
              disabled={locked}
              error={errors.longLeaveDays}
              helper={`${LONG_LEAVE_MIN} to ${LONG_LEAVE_MAX} days. The teacher's seats in Teacher allocation then show On leave until.`}
            />
          </div>
        </Card>

        <Card title="Never asked to take a proxy">
          <fieldset className={styles.group}>
            <legend className={styles.legend}>Designations that are left out of every suggestion</legend>
            <p className={styles.small}>The starter set is Principal, Vice Principal, Administrative Officer, Counsellor and Wellness.</p>
            <div className={styles.checks}>
              {designations.map((name) => (
                <Checkbox key={name} label={name} checked={draft.exemptDesignations.includes(name)} onChange={(e) => toggleDesignation(name, e.target.checked)} disabled={locked} />
              ))}
            </div>
          </fieldset>
        </Card>

        <Card title="In short">
          <ul className={styles.preview} aria-live="polite">
            {summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Card>

        {can && (
          <div className={styles.buttons}>
            <Button type="submit" loading={saving} disabled={!dirty}>
              Save rules
            </Button>
            <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
              Discard changes
            </Button>
            {dirty && <span className={styles.small}>You have changes that are not saved.</span>}
          </div>
        )}
      </form>

      <ExemptionsCard schoolId={schoolId} data={base} reason={reason} />

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to the proxy rules are not saved."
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

/* ---------- teachers left out by name ---------- */

function ExemptionsCard({ schoolId, data, reason }: { schoolId: string; data: RulesDto; reason: string | null }) {
  const toast = useToast();
  const [remove, { isLoading: removing }] = useRemoveProxyExemptionMutation();
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState<ExemptionDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const can = data.can.rules;

  const closeLeaving = () => {
    setLeaving(null);
    setError(null);
  };

  const confirmRemove = async () => {
    if (!leaving) return;
    setError(null);
    try {
      await remove({ schoolId, exemptionId: leaving.id }).unwrap();
      toast('Exemption removed');
      setLeaving(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Card
      title="Teachers left out for a time"
      actions={
        <Button variant="secondary" size="sm" disabled={!can} onClick={() => setAdding(true)}>
          Add a teacher
        </Button>
      }
    >
      <div className={styles.stack}>
        <p className={styles.muted}>Use this for a teacher who should not be asked for a while, for example a teacher on a medical advice. The reason is kept in the record.</p>
        {!can && reason && <p className={styles.small}>{reason}</p>}
        {data.exemptions.length === 0 ? (
          <p className={styles.muted}>No one is left out by name.</p>
        ) : (
          <ul className={styles.people} aria-label="Teachers left out">
            {data.exemptions.map((x) => (
              <li key={x.id} className={styles.person}>
                <div className={styles.personText}>
                  <p className={styles.personName}>{x.staffName}</p>
                  <span className={styles.small}>{[x.designation, x.rangeText].filter(Boolean).join(' · ')}</span>
                  <span className={styles.small}>{`Reason: ${x.reason}`}</span>
                </div>
                {can && (
                  <Button variant="secondary" size="sm" onClick={() => setLeaving(x)}>
                    Remove
                    <span className="sr-only">{` the exemption of ${x.staffName}`}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {adding && <ExemptionDrawer schoolId={schoolId} data={data} onClose={() => setAdding(false)} />}

      <Modal
        open={leaving !== null}
        onClose={() => !removing && closeLeaving()}
        locked={removing}
        title={leaving ? `Stop leaving out ${leaving.staffName}?` : 'Stop leaving out this teacher?'}
        description={leaving ? `${leaving.staffName} can be asked to take proxies again.` : undefined}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" disabled={removing} onClick={closeLeaving}>
              Keep
            </Button>
            <Button variant="danger" loading={removing} onClick={() => void confirmRemove()}>
              Stop leaving out
            </Button>
          </div>
        }
      >
        {error && <Alert tone="danger">{error}</Alert>}
      </Modal>
    </Card>
  );
}
