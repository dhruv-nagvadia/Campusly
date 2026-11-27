import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { FreezeDto, RulesDto } from '@/api/dto/attendance';
import { useGetAttendanceRulesQuery, useSaveAttendanceRulesMutation, useSaveFreezeMutation } from '@/api/endpoints/attendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Modal, PageHeader, Select, Switch, TextArea, TextField, useToast } from '@/components/ui';
import {
  ALERT_BEFORE_CUTOFF_TEXT,
  alertBeforeCutoff,
  ALERT_TARGETS,
  ATTENDANCE_GROUP_HINTS,
  ATTENDANCE_GROUP_LABELS,
  ATTENDANCE_GROUPS,
  dateLabel,
  FREEZE_REASON_MAX,
  FREEZE_REASON_MIN,
  PERIOD_GROUPS,
  RULE_LIMITS,
  rulesPreview,
  rulesProblems,
  timeOk,
  type AlertTarget,
  type AttendanceGroup,
  type AttendanceRules,
} from '@/domain/attendance';
import { useDocumentTitle } from '@/lib/hooks';
import { istDay } from '@/features/fees/parts/today';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../rules.module.css';

const READ_ONLY_FALLBACK = 'Only the Principal and the Administrative Officer change attendance rules.';
const FREEZE_ONLY_PRINCIPAL = 'Only the Principal can freeze attendance.';
const PERIOD_WISE_SENTENCE = (group: string): string => `${group} takes attendance period by period: each subject teacher marks their period, and the first period marks the day.`;
const MODE_INTRO = 'Daily: the class teacher takes one register for the whole day. Period-wise: each subject teacher marks their own period.';
const MODE_NOTE = 'The first period of the day also marks the day. A class teacher marks the day only when they teach the first period. A change takes effect from the next register; registers already taken stay as they are.';
const PRE_PRIMARY_DAILY = 'Pre-primary attendance is always daily.';
const CONFIRM_CODE = 'CONFIRM_ALERT_BEFORE_CUTOFF';
const ALERT_TARGET_LABELS: Record<AlertTarget, string> = { all: 'All guardians', primary: 'Primary guardian only' };
/** The boxes whose typed text is checked by `rulesProblems` (the switches and the choice cannot be wrong). */
const FIELD_KEYS = ['cutoff', 'directDays', 'minPercent', 'warnPercent', 'minDays', 'alertTime', 'followDays', 'followLevel2', 'followLevel3', 'followCallDays', 'longLeaveDays', 'explainDays', 'lateWarn', 'periodGroups'] as const;

/** Typed text for the number and time boxes, so an empty box can be typed. */
interface Draft {
  cutoff: string;
  approval: boolean;
  directDays: string;
  minPercent: string;
  warnPercent: string;
  minDays: string;
  alertTime: string;
  alertTo: AlertTarget;
  followDays: string;
  followLevel2: string;
  followLevel3: string;
  followCallDays: string;
  followCountsLeave: boolean;
  leaveCountsPresent: boolean;
  longLeaveDays: string;
  explainDays: string;
  leaveToday: boolean;
  lateWarn: string;
  /** The groups that take attendance period by period (kept in the order of PERIOD_GROUPS so a compare is exact). */
  periodGroups: AttendanceGroup[];
  /** Blank = the school default applies. */
  overrides: Record<AttendanceGroup, string>;
}

const toDraft = (d: RulesDto): Draft => ({
  cutoff: d.rules.cutoff,
  approval: d.rules.approval,
  directDays: String(d.rules.directDays),
  minPercent: String(d.rules.minPercent),
  warnPercent: String(d.rules.warnPercent),
  minDays: String(d.rules.minDays),
  alertTime: d.rules.alertTime,
  alertTo: d.rules.alertTo,
  followDays: String(d.rules.followDays),
  followLevel2: String(d.rules.followLevel2),
  followLevel3: String(d.rules.followLevel3),
  followCallDays: String(d.rules.followCallDays),
  followCountsLeave: d.rules.followCountsLeave,
  leaveCountsPresent: d.rules.leaveCountsPresent,
  longLeaveDays: String(d.rules.longLeaveDays),
  explainDays: String(d.rules.explainDays),
  leaveToday: d.rules.leaveToday,
  lateWarn: String(d.rules.lateWarn),
  periodGroups: PERIOD_GROUPS.filter((g) => d.rules.periodGroups.includes(g)),
  overrides: Object.fromEntries(ATTENDANCE_GROUPS.map((g) => [g, d.overrides.find((o) => o.group === g)?.cutoff ?? ''])) as Record<AttendanceGroup, string>,
});

/** Whole number from typed text; blank or anything else is NaN so the same checks as the server flag it. */
const whole = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
const digits = (v: string): string => v.replace(/[^\d]/g, '');
/** Only characters a time can hold get through; the format itself is checked on Save. */
const timeText = (v: string): string => v.replace(/[^\d:]/g, '').slice(0, 5);

/** The rules the typed values mean. Direct edit days only matter when the approval switch is Off, so a bad box there is ignored while it is On. */
function rulesOf(d: Draft, base: AttendanceRules): AttendanceRules {
  const days = whole(d.directDays);
  return {
    cutoff: d.cutoff.trim(),
    approval: d.approval,
    directDays: d.approval && Number.isNaN(days) ? base.directDays : days,
    minPercent: whole(d.minPercent),
    warnPercent: whole(d.warnPercent),
    minDays: whole(d.minDays),
    alertTime: d.alertTime.trim(),
    alertTo: d.alertTo,
    followDays: whole(d.followDays),
    followLevel2: whole(d.followLevel2),
    followLevel3: whole(d.followLevel3),
    followCallDays: whole(d.followCallDays),
    followCountsLeave: d.followCountsLeave,
    leaveCountsPresent: d.leaveCountsPresent,
    longLeaveDays: whole(d.longLeaveDays),
    explainDays: whole(d.explainDays),
    leaveToday: d.leaveToday,
    lateWarn: whole(d.lateWarn),
    periodGroups: [...d.periodGroups],
  };
}

/** The typed rules with every bad value replaced by the saved one, so the sentence under the form always reads well. */
function readable(d: Draft, base: AttendanceRules, start: string, end: string): AttendanceRules {
  const typed = rulesOf(d, base);
  const bad = rulesProblems(typed, start, end);
  const pick = <K extends (typeof FIELD_KEYS)[number]>(k: K): AttendanceRules[K] => (bad[k] ? base[k] : typed[k]);
  return {
    ...typed,
    cutoff: pick('cutoff'),
    directDays: pick('directDays'),
    minPercent: pick('minPercent'),
    warnPercent: pick('warnPercent'),
    minDays: pick('minDays'),
    alertTime: pick('alertTime'),
    followDays: pick('followDays'),
    followLevel2: pick('followLevel2'),
    followLevel3: pick('followLevel3'),
    followCallDays: pick('followCallDays'),
    longLeaveDays: pick('longLeaveDays'),
    explainDays: pick('explainDays'),
    lateWarn: pick('lateWarn'),
  };
}

/** Flow 13b, screen B5 (with the 13c rules): when the register closes, how late changes are handled, the percentage limits, absent alerts, follow-up, leave, and the freeze of old dates. */
export function AttendanceRulesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Attendance rules');
  const { data, isLoading, error, refetch } = useGetAttendanceRulesQuery({ schoolId });
  return (
    <div className={styles.page}>
      {!data && <PageHeader title="Attendance rules" subtitle="Set when the register closes, how late changes are handled, and the percentage limits." />}
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <RulesView schoolId={schoolId} data={data} />}
      </QueryState>
    </div>
  );
}

function RulesView({ schoolId, data }: { schoolId: string; data: RulesDto }) {
  const toast = useToast();
  const [saveRules, { isLoading: saving }] = useSaveAttendanceRulesMutation();
  const [edit, setEdit] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  // The alert time is before the cut-off: the server asked for a confirmation (409).
  const [confirming, setConfirming] = useState(false);
  // What the server returned after a save, shown until the refetch brings the same values (no flash of the old ones).
  const [fresh, setFresh] = useState<{ from: RulesDto; result: RulesDto } | null>(null);
  const base = fresh && fresh.from === data ? fresh.result : data;

  const baseDraft = toDraft(base);
  const draft = edit ?? baseDraft;
  const dirty = edit !== null && JSON.stringify(edit) !== JSON.stringify(baseDraft);
  const locked = !base.can.edit || saving;
  const reason = base.readOnlyReason ?? (base.can.edit ? null : READ_ONLY_FALLBACK);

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
  const changeOverride = (g: AttendanceGroup, v: string) => change({ overrides: { ...draft.overrides, [g]: timeText(v) } });
  const changeMode = (g: AttendanceGroup, on: boolean) => change({ periodGroups: PERIOD_GROUPS.filter((x) => (x === g ? on : draft.periodGroups.includes(x))) });

  const problems = (): FormErrors => {
    const rules = rulesOf(draft, base.rules);
    const out: FormErrors = { ...rulesProblems(rules, base.schoolStart, base.schoolEnd) };
    for (const g of ATTENDANCE_GROUPS) {
      const v = draft.overrides[g].trim();
      if (!v) continue;
      const p = rulesProblems({ ...rules, cutoff: v }, base.schoolStart, base.schoolEnd);
      if (p.cutoff) out[`override.${g}`] = p.cutoff;
    }
    return out;
  };
  const errors = { ...serverErrors, ...(tried ? problems() : {}) };

  const submit = async (confirm = false) => {
    setTried(true);
    setFormError(null);
    if (Object.keys(problems()).length > 0) {
      setConfirming(false);
      return focusFirstError();
    }
    try {
      const result = await saveRules({
        schoolId,
        body: {
          rules: rulesOf(draft, base.rules),
          overrides: ATTENDANCE_GROUPS.map((group) => ({ group, cutoff: draft.overrides[group].trim() || null })),
          ...(confirm ? { confirm: true } : {}),
        },
      }).unwrap();
      setConfirming(false);
      setFresh({ from: data, result });
      setEdit(null);
      setTried(false);
      setServerErrors({});
      toast('Attendance rules saved');
    } catch (e) {
      if (!confirm && errorCode(e) === CONFIRM_CODE) {
        setConfirming(true);
        return;
      }
      setConfirming(false);
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          const k = name.replace(/^rules\./, '');
          const g = ATTENDANCE_GROUPS.find((x) => k === `override.${x}` || k === `overrides.${x}` || k === `overrides.${x}.cutoff`);
          if (g) mapped[`override.${g}`] = msg;
          else if ((FIELD_KEYS as readonly string[]).includes(k)) mapped[k] = msg;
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

  const shown = readable(draft, base.rules, base.schoolStart, base.schoolEnd);
  const alertEarly = alertBeforeCutoff(shown, shown.cutoff);
  const previews = ATTENDANCE_GROUPS.map((g) => {
    const own = draft.overrides[g].trim();
    const cutoff = own && timeOk(own) ? own : shown.cutoff;
    const text = rulesPreview({ ...shown, cutoff }, ATTENDANCE_GROUP_LABELS[g]);
    return { group: g, text: draft.periodGroups.includes(g) ? `${text} ${PERIOD_WISE_SENTENCE(ATTENDANCE_GROUP_LABELS[g])}` : text };
  });

  return (
    <div className={styles.page}>
      <PageHeader title="Attendance rules" subtitle="Set when the register closes, how late changes are handled, and the percentage limits." />
      {reason && <Alert tone="info">{reason}</Alert>}
      {!base.saved && <Alert tone="warning">These are starter values. Save the rules to confirm them for your school.</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <form
        noValidate
        className={styles.page}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Card title="School defaults">
          <div className={styles.stack}>
            <p className={styles.muted}>{`The school day runs from ${base.schoolStart} to ${base.schoolEnd}. Changing a rule never rewrites old registers.`}</p>
            <div className={styles.fields}>
              <TextField
                label="Cut-off time"
                required
                inputMode="numeric"
                autoComplete="off"
                placeholder="HH:MM"
                value={draft.cutoff}
                onChange={(e) => change({ cutoff: timeText(e.target.value) })}
                disabled={locked}
                error={errors.cutoff}
                helper={`After ${base.schoolStart} and before ${base.schoolEnd}, as HH:MM.`}
              />
              <div className={styles.span}>
                <Switch
                  label="Changes after the day need the Principal's approval"
                  checked={draft.approval}
                  onChange={(e) => change({ approval: e.target.checked })}
                  disabled={locked}
                  helper="When Off, a marker can change an earlier register directly for the number of days below."
                />
              </div>
              <TextField
                label="Direct edit days"
                inputMode="numeric"
                autoComplete="off"
                value={draft.directDays}
                onChange={(e) => change({ directDays: digits(e.target.value) })}
                disabled={locked || draft.approval}
                error={draft.approval ? undefined : errors.directDays}
                helper={draft.approval ? 'Used only when the approval switch is Off.' : `Whole days, ${RULE_LIMITS.directDays.min} to ${RULE_LIMITS.directDays.max}.`}
              />
              <TextField
                label="Minimum attendance percent"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.minPercent}
                onChange={(e) => change({ minPercent: digits(e.target.value) })}
                disabled={locked}
                error={errors.minPercent}
                helper={`A whole number, ${RULE_LIMITS.minPercent.min} to ${RULE_LIMITS.minPercent.max}.`}
              />
              <TextField
                label="Warn when within this percent"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.warnPercent}
                onChange={(e) => change({ warnPercent: digits(e.target.value) })}
                disabled={locked}
                error={errors.warnPercent}
                helper="From the minimum up to 100."
              />
              <TextField
                label="Show the state only after this many marked days"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.minDays}
                onChange={(e) => change({ minDays: digits(e.target.value) })}
                disabled={locked}
                error={errors.minDays}
                helper={`${RULE_LIMITS.minDays.min} to ${RULE_LIMITS.minDays.max} days.`}
              />
            </div>
          </div>
        </Card>

        <Card title="Attendance mode">
          <div className={styles.stack}>
            <p className={styles.muted}>{MODE_INTRO}</p>
            {errors.periodGroups && <Alert tone="danger">{errors.periodGroups}</Alert>}
            {!base.can.edit && reason && <p className={styles.small}>{reason}</p>}
            <ul className={styles.modes}>
              {ATTENDANCE_GROUPS.map((g) => {
                const never = !PERIOD_GROUPS.includes(g);
                const on = draft.periodGroups.includes(g);
                return (
                  <li key={g}>
                    <Switch
                      label={`${ATTENDANCE_GROUP_LABELS[g]} (${ATTENDANCE_GROUP_HINTS[g]}) takes attendance period by period`}
                      checked={never ? false : on}
                      onChange={(e) => changeMode(g, e.target.checked)}
                      disabled={locked || never}
                      helper={never ? PRE_PRIMARY_DAILY : on ? 'Each subject teacher marks their own period.' : 'The class teacher takes one register a day.'}
                    />
                  </li>
                );
              })}
            </ul>
            <p className={styles.small}>{MODE_NOTE}</p>
          </div>
        </Card>

        <Card title="Cut-off by class group">
          <div className={styles.stack}>
            <p className={styles.muted}>{`Leave a box blank to use the school default (${shown.cutoff}).`}</p>
            <ul className={styles.groups}>
              {ATTENDANCE_GROUPS.map((g) => (
                <li key={g} className={styles.groupRow}>
                  <div className={styles.groupName}>
                    <strong>{ATTENDANCE_GROUP_LABELS[g]}</strong>
                    <span className={styles.small}>{`(${ATTENDANCE_GROUP_HINTS[g]})`}</span>
                  </div>
                  <TextField
                    label={`Cut-off for ${ATTENDANCE_GROUP_LABELS[g]}`}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={shown.cutoff}
                    value={draft.overrides[g]}
                    onChange={(e) => changeOverride(g, e.target.value)}
                    disabled={locked}
                    error={errors[`override.${g}`]}
                    helper="HH:MM. Blank uses the school default."
                  />
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title="Absent alerts">
          <div className={styles.stack}>
            <p className={styles.muted}>Parents of children marked Absent get one message. It never names a reason or a teacher.</p>
            <div className={styles.fields}>
              <TextField
                label="Absent alert time"
                required
                inputMode="numeric"
                autoComplete="off"
                placeholder="HH:MM"
                value={draft.alertTime}
                onChange={(e) => change({ alertTime: timeText(e.target.value) })}
                disabled={locked}
                error={errors.alertTime}
                helper={alertEarly ? ALERT_BEFORE_CUTOFF_TEXT : `After ${base.schoolStart} and before ${base.schoolEnd}, as HH:MM.`}
              />
              <Select
                label="Absent alert goes to"
                value={draft.alertTo}
                onChange={(e) => change({ alertTo: e.target.value as AlertTarget })}
                disabled={locked}
                options={ALERT_TARGETS.map((t) => ({ value: t, label: ALERT_TARGET_LABELS[t] }))}
              />
            </div>
          </div>
        </Card>

        <Card title="Follow-up of a long absence">
          <div className={styles.stack}>
            <p className={styles.muted}>After a run of absent working days the office is asked to call the parent. A longer run goes to the Principal and then to a review of enrolment.</p>
            <div className={styles.fields}>
              <TextField
                label="Follow up after this many absent working days"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.followDays}
                onChange={(e) => change({ followDays: digits(e.target.value) })}
                disabled={locked}
                error={errors.followDays}
                helper={`Whole days, ${RULE_LIMITS.followDays.min} to ${RULE_LIMITS.followDays.max}.`}
              />
              <TextField
                label="Second level after this many days"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.followLevel2}
                onChange={(e) => change({ followLevel2: digits(e.target.value) })}
                disabled={locked}
                error={errors.followLevel2}
                helper={`More than the first level, up to ${RULE_LIMITS.followLevel2.max}.`}
              />
              <TextField
                label="Review enrolment after this many days"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.followLevel3}
                onChange={(e) => change({ followLevel3: digits(e.target.value) })}
                disabled={locked}
                error={errors.followLevel3}
                helper={`More than the second level, up to ${RULE_LIMITS.followLevel3.max}.`}
              />
              <TextField
                label="Call the parent within this many working days"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.followCallDays}
                onChange={(e) => change({ followCallDays: digits(e.target.value) })}
                disabled={locked}
                error={errors.followCallDays}
                helper={`Whole days, ${RULE_LIMITS.followCallDays.min} to ${RULE_LIMITS.followCallDays.max}.`}
              />
              <div className={styles.span}>
                <Switch
                  label="Approved leave counts as absent for the follow-up"
                  checked={draft.followCountsLeave}
                  onChange={(e) => change({ followCountsLeave: e.target.checked })}
                  disabled={locked}
                  helper="When Off, days of approved leave are skipped and do not start or lengthen a follow-up."
                />
              </div>
            </div>
          </div>
        </Card>

        <Card title="Student leave">
          <div className={styles.stack}>
            <p className={styles.muted}>How parents ask for leave and how leave counts in the percentage.</p>
            <div className={styles.fields}>
              <TextField
                label="A long leave starts above this many working days"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.longLeaveDays}
                onChange={(e) => change({ longLeaveDays: digits(e.target.value) })}
                disabled={locked}
                error={errors.longLeaveDays}
                helper={`A long leave needs the Principal after the class teacher. Whole days, ${RULE_LIMITS.longLeaveDays.min} to ${RULE_LIMITS.longLeaveDays.max}.`}
              />
              <TextField
                label="A parent may explain an absence up to this many days afterwards"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.explainDays}
                onChange={(e) => change({ explainDays: digits(e.target.value) })}
                disabled={locked}
                error={errors.explainDays}
                helper={`${RULE_LIMITS.explainDays.min} to ${RULE_LIMITS.explainDays.max} days. 0 turns it off.`}
              />
              <div className={styles.span}>
                <Switch
                  label="A parent may apply for leave that starts today"
                  checked={draft.leaveToday}
                  onChange={(e) => change({ leaveToday: e.target.checked })}
                  disabled={locked}
                  helper="When Off, a parent can only ask for leave that starts from the next day."
                />
              </div>
              <div className={styles.span}>
                <Switch
                  label="Approved leave counts as present in the percentage"
                  checked={draft.leaveCountsPresent}
                  onChange={(e) => change({ leaveCountsPresent: e.target.checked })}
                  disabled={locked}
                  helper="When Off, a day of leave lowers the percentage like an absent day."
                />
              </div>
            </div>
          </div>
        </Card>

        <Card title="Late arrivals">
          <div className={styles.stack}>
            <div className={styles.fields}>
              <TextField
                label="Warn when a child is Late this many times in a month"
                required
                inputMode="numeric"
                autoComplete="off"
                value={draft.lateWarn}
                onChange={(e) => change({ lateWarn: digits(e.target.value) })}
                disabled={locked}
                error={errors.lateWarn}
                helper={`${RULE_LIMITS.lateWarn.min} to ${RULE_LIMITS.lateWarn.max}. 0 turns it off. The number is saved; no message is sent yet.`}
              />
            </div>
          </div>
        </Card>

        <Card title="In short">
          <ul className={styles.preview} aria-live="polite">
            {previews.map((p) => (
              <li key={p.group}>{p.text}</li>
            ))}
          </ul>
        </Card>

        <div className={styles.buttons}>
          <Button type="submit" loading={saving} disabled={!base.can.edit || !dirty}>
            Save rules
          </Button>
          <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
            Discard changes
          </Button>
          {dirty && <span className={styles.small}>You have changes that are not saved.</span>}
        </div>
      </form>

      <FreezeCard schoolId={schoolId} base={base} onResult={(result) => setFresh({ from: data, result })} />

      <Modal
        open={confirming}
        onClose={() => !saving && setConfirming(false)}
        locked={saving}
        title="Send alerts before teachers finish?"
        description={`${ALERT_BEFORE_CUTOFF_TEXT} The absent alert time ${draft.alertTime} is before the cut-off ${draft.cutoff}.`}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" disabled={saving} onClick={() => setConfirming(false)}>
              Change the time
            </Button>
            <Button loading={saving} onClick={() => void submit(true)}>
              Confirm
            </Button>
          </div>
        }
      />

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to the attendance rules are not saved."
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

/* ---------- freeze ---------- */

const freezeLine = (f: FreezeDto): string => `Locked up to ${f.untilText} for ${f.classLabel}. Reason: ${f.reason}`;

function FreezeCard({ schoolId, base, onResult }: { schoolId: string; base: RulesDto; onResult: (r: RulesDto) => void }) {
  const toast = useToast();
  const [saveFreeze, { isLoading: busy }] = useSaveFreezeMutation();
  const [classId, setClassId] = useState('');
  const [until, setUntil] = useState('');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [clearing, setClearing] = useState<FreezeDto | null>(null);
  const [clearError, setClearError] = useState<string | null>(null);

  const today = istDay();
  const can = base.can.freeze;
  const locked = !can || busy;
  const reason = can ? null : (base.freezeReason ?? FREEZE_ONLY_PRINCIPAL);

  const problems = (): FormErrors => {
    const out: FormErrors = {};
    if (!until) out.until = 'Pick the date up to which attendance is locked.';
    else if (until > today) out.until = 'The date cannot be in the future.';
    const len = why.trim().length;
    if (len < FREEZE_REASON_MIN || len > FREEZE_REASON_MAX) out.reason = `Write ${FREEZE_REASON_MIN} to ${FREEZE_REASON_MAX} characters.`;
    return out;
  };
  const errors = { ...serverErrors, ...(tried ? problems() : {}) };

  const submit = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(problems()).length > 0) return focusFirstError();
    try {
      const result = await saveFreeze({ schoolId, body: { classId: classId || null, until, reason: why.trim() } }).unwrap();
      onResult(result);
      setClassId('');
      setUntil('');
      setWhy('');
      setTried(false);
      setServerErrors({});
      toast(`Attendance locked up to ${dateLabel(until)}.`);
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setServerErrors({ ...(fields.until ? { until: fields.until } : {}), ...(fields.reason ? { reason: fields.reason } : {}) });
        const rest = Object.entries(fields).filter(([k]) => k !== 'until' && k !== 'reason').map(([, m]) => m);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const clearIt = async () => {
    if (!clearing) return;
    setClearError(null);
    try {
      const result = await saveFreeze({ schoolId, body: { classId: clearing.classId, until: clearing.until, reason: clearing.reason, clear: true } }).unwrap();
      onResult(result);
      setClearing(null);
      toast('Freeze cleared');
    } catch (e) {
      setClearError(errorMessage(e));
    }
  };

  return (
    <Card title="Freeze attendance">
      <div className={styles.stack}>
        <p className={styles.muted}>Lock old dates when board shortage cases are sent. A frozen date refuses every change, correction and first register.</p>
        {reason && <Alert tone="info">{reason}</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}

        {base.freezes.length === 0 ? (
          <p className={styles.muted}>No dates are frozen.</p>
        ) : (
          <ul className={styles.freezes} aria-label="Current freezes">
            {base.freezes.map((f) => (
              <li key={f.classId ?? 'all'} className={styles.freeze}>
                <div className={styles.freezeText}>
                  <p className={styles.freezeTitle}>{freezeLine(f)}</p>
                  <span className={styles.small}>{`Set by ${f.byName}`}</span>
                </div>
                {can && (
                  <Button variant="secondary" size="sm" disabled={busy} onClick={() => setClearing(f)}>
                    Clear freeze
                    <span className="sr-only">{` for ${f.classLabel}`}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        <form
          noValidate
          className={styles.stack}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className={styles.fields}>
            <Select
              label="Classes"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              disabled={locked}
              options={[{ value: '', label: 'All classes' }, ...base.classes.map((c) => ({ value: c.id, label: c.label }))]}
            />
            <TextField
              label="Locked up to"
              type="date"
              required
              max={today}
              value={until}
              onChange={(e) => {
                setUntil(e.target.value);
                setServerErrors({});
              }}
              disabled={locked}
              error={errors.until}
              helper="Up to and including this date. Not in the future."
            />
            <div className={styles.span}>
              <TextArea
                label="Reason"
                required
                rows={3}
                value={why}
                onChange={(e) => {
                  setWhy(e.target.value);
                  setServerErrors({});
                }}
                disabled={locked}
                error={errors.reason}
                helper={`${FREEZE_REASON_MIN} to ${FREEZE_REASON_MAX} characters. ${why.trim().length} used.`}
              />
            </div>
          </div>
          <div className={styles.buttons}>
            <Button type="submit" loading={busy && clearing === null} disabled={!can}>
              Freeze attendance
            </Button>
          </div>
        </form>
      </div>

      <Modal
        open={clearing !== null}
        onClose={() => !busy && setClearing(null)}
        title="Clear this freeze?"
        description={clearing ? `Attendance for ${clearing.classLabel} up to ${clearing.untilText} can be changed again, with the usual rules for late changes.` : undefined}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" disabled={busy} onClick={() => setClearing(null)}>
              Keep freeze
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void clearIt()}>
              Clear freeze
            </Button>
          </div>
        }
      >
        {clearError && <Alert tone="danger">{clearError}</Alert>}
      </Modal>
    </Card>
  );
}
