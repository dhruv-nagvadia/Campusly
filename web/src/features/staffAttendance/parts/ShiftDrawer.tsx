import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ShiftDto, ShiftInput } from '@/api/dto/staffAttendance';
import { useCreateShiftMutation, useUpdateShiftMutation } from '@/api/endpoints/staffAttendance';
import { Alert, Button, Checkbox, Drawer, Select, TextField, useToast } from '@/components/ui';
import { dateText } from '@/domain/leave';
import {
  LATE_RULE_EFFECTS,
  LATE_RULE_LABELS,
  lateRuleProblems,
  lateRuleText,
  shiftProblems,
  type LateRuleEffect,
} from '@/domain/staffAttendance';
import { cn } from '@/lib/cn';
import { shiftSchema } from '@/lib/validationStaffAtt';
import { istDay } from '../../fees/parts/today';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../shifts.module.css';

interface Props {
  schoolId: string;
  /** The shift to change, or null to add one. */
  shift: ShiftDto | null;
  staffOptions: { id: string; name: string; code: string }[];
  onClose: () => void;
}

type Applies = '' | 'Teaching' | 'Non-teaching' | 'named';

interface Draft {
  name: string;
  applies: Applies;
  staffIds: string[];
  reportTime: string;
  endTime: string;
  graceMin: string;
  cutoffTime: string;
  halfIfFirstAfter: string;
  halfIfLastBefore: string;
  lateCount: string;
  lateEffect: LateRuleEffect;
  effectiveFrom: string;
}

const APPLIES_MESSAGE = 'Choose a category or name the staff.';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const APPLIES_OPTIONS = [
  { value: 'Teaching', label: 'Teaching staff' },
  { value: 'Non-teaching', label: 'Non-teaching staff' },
  { value: 'named', label: 'Named people' },
];
const FIELD_KEYS = ['name', 'applies', 'reportTime', 'endTime', 'graceMin', 'cutoffTime', 'halfIfFirstAfter', 'halfIfLastBefore', 'lateCount', 'lateEffect', 'effectiveFrom'] as const;

const whole = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
const digits = (v: string): string => v.replace(/[^\d]/g, '');
/** Only characters a time can hold get through; the format is checked as the person goes on. */
const timeText = (v: string): string => v.replace(/[^\d:]/g, '').slice(0, 5);

function startDraft(shift: ShiftDto | null, today: string): Draft {
  if (!shift) {
    return { name: '', applies: '', staffIds: [], reportTime: '09:30', endTime: '17:30', graceMin: '10', cutoffTime: '09:45', halfIfFirstAfter: '12:30', halfIfLastBefore: '14:30', lateCount: '3', lateEffect: 'count', effectiveFrom: today };
  }
  return {
    name: shift.name,
    applies: shift.staffIds.length > 0 ? 'named' : (shift.category ?? ''),
    staffIds: shift.staffIds,
    reportTime: shift.reportTime,
    endTime: shift.endTime,
    graceMin: String(shift.graceMin),
    cutoffTime: shift.cutoffTime,
    halfIfFirstAfter: shift.halfIfFirstAfter,
    halfIfLastBefore: shift.halfIfLastBefore,
    lateCount: String(shift.lateCount),
    lateEffect: shift.lateEffect,
    // A shift that has not started keeps its own date; a running one changes from today.
    effectiveFrom: shift.effectiveFrom > today ? shift.effectiveFrom : today,
  };
}

/** Whether the typed rules differ from the saved shift (the name alone is not a rule). */
function rulesChanged(d: Draft, s: ShiftDto): boolean {
  const same = [
    d.reportTime === s.reportTime,
    d.endTime === s.endTime,
    d.graceMin === String(s.graceMin),
    d.cutoffTime === s.cutoffTime,
    d.halfIfFirstAfter === s.halfIfFirstAfter,
    d.halfIfLastBefore === s.halfIfLastBefore,
    d.lateCount === String(s.lateCount),
    d.lateEffect === s.lateEffect,
    d.applies === (s.staffIds.length > 0 ? 'named' : (s.category ?? '')),
    [...d.staffIds].sort().join(',') === [...s.staffIds].sort().join(','),
  ];
  return same.some((v) => !v);
}

/** Flow 13d, screen D7: add a shift or change one. A change applies from its date and never touches earlier days (R43). */
export function ShiftDrawer({ schoolId, shift, staffOptions, onClose }: Props) {
  const toast = useToast();
  const today = istDay();
  const [create, { isLoading: creating }] = useCreateShiftMutation();
  const [update, { isLoading: updating }] = useUpdateShiftMutation();
  const saving = creating || updating;

  const [draft, setDraft] = useState<Draft>(() => startDraft(shift, today));
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [find, setFind] = useState('');

  const changedRules = shift ? rulesChanged(draft, shift) : true;
  // Saving only a new name keeps the shift's own start date, so no earlier day moves.
  const sentDate = shift && !changedRules ? shift.effectiveFrom : draft.effectiveFrom;

  const change = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setServerErrors({});
    setFormError(null);
  };
  const touch = (key: string) => setTouched((t) => (t.has(key) ? t : new Set(t).add(key)));
  const blur = (key: string) => () => touch(key);

  const body = (): ShiftInput => ({
    name: draft.name.trim(),
    category: draft.applies === 'Teaching' || draft.applies === 'Non-teaching' ? draft.applies : null,
    staffIds: draft.applies === 'named' ? draft.staffIds : [],
    reportTime: draft.reportTime.trim(),
    endTime: draft.endTime.trim(),
    graceMin: whole(draft.graceMin),
    cutoffTime: draft.cutoffTime.trim(),
    halfIfFirstAfter: draft.halfIfFirstAfter.trim(),
    halfIfLastBefore: draft.halfIfLastBefore.trim(),
    lateCount: whole(draft.lateCount),
    lateEffect: draft.lateEffect,
    effectiveFrom: sentDate,
  });

  const problems = (): FormErrors => {
    const b = body();
    const out: FormErrors = { ...shiftProblems(b), ...lateRuleProblems({ count: b.lateCount, effect: b.lateEffect }) };
    if (draft.applies === '' || (draft.applies === 'named' && draft.staffIds.length === 0)) out.applies = APPLIES_MESSAGE;
    if (!DATE_RE.test(b.effectiveFrom)) out.effectiveFrom = 'Pick a date';
    else if (shift && changedRules && shift.effectiveFrom < today && b.effectiveFrom <= shift.effectiveFrom) {
      out.effectiveFrom = `Choose a date after ${dateText(shift.effectiveFrom)}. Earlier days keep their old times.`;
    }
    const parsed = shiftSchema.safeParse(b);
    if (!parsed.success) {
      const z = zodErrors(parsed.error.issues);
      for (const [k, v] of Object.entries(z)) {
        const key = k === 'category' || k === 'staffIds' ? 'applies' : k;
        out[key] ??= v;
      }
    }
    return out;
  };

  const all = problems();
  const shown = (key: string): string | undefined => serverErrors[key] ?? (tried || touched.has(key) ? all[key] : undefined);

  const send = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(all).length > 0) {
      focusFirstError();
      return;
    }
    try {
      const input = body();
      if (shift) await update({ schoolId, shiftId: shift.id, body: input }).unwrap();
      else await create({ schoolId, body: input }).unwrap();
      toast('Shift saved');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [k, v] of Object.entries(fields)) {
          const key = k === 'category' || k === 'staffIds' ? 'applies' : k;
          if ((FIELD_KEYS as readonly string[]).includes(key)) mapped[key] ??= v;
          else rest.push(v);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const q = find.trim().toLowerCase();
  const people = staffOptions.filter((p) => q === '' || `${p.name} ${p.code}`.toLowerCase().includes(q));
  const togglePerson = (id: string, on: boolean) => {
    change({ staffIds: on ? [...draft.staffIds, id] : draft.staffIds.filter((v) => v !== id) });
    touch('applies');
  };

  const countOk = !all.lateCount;
  const lateCount = whole(draft.lateCount);
  const preview = countOk ? lateRuleText(lateCount, draft.lateEffect, lateCount) : 'Enter how many late marks in a month.';

  const title = shift ? 'Edit shift' : 'Add shift';
  const appliesError = shown('applies');

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      locked={saving}
      title={title}
      subtitle={shift ? shift.name : 'Set the times and the late rule for a group of staff.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void send()}>
            Save shift
          </Button>
        </>
      }
    >
      <form
        noValidate
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}

        <TextField
          label="Shift name"
          required
          autoComplete="off"
          value={draft.name}
          onChange={(e) => change({ name: e.target.value })}
          onBlur={blur('name')}
          disabled={saving}
          error={shown('name')}
          helper="2 to 40 characters. A name is used once in the school."
        />

        <Select
          label="Applies to"
          required
          value={draft.applies}
          placeholder="Choose who this shift is for"
          onChange={(e) => {
            change({ applies: e.target.value as Applies });
            touch('applies');
          }}
          disabled={saving}
          options={APPLIES_OPTIONS}
          {...(draft.applies !== 'named' && appliesError ? { error: appliesError } : {})}
        />

        {draft.applies === 'named' && (
          <fieldset className={styles.pick}>
            <legend className={styles.pickLegend}>People on this shift</legend>
            <TextField label="Search people" type="search" autoComplete="off" value={find} onChange={(e) => setFind(e.target.value)} disabled={saving} placeholder="Name or staff code" />
            <ul className={cn(styles.pickList, appliesError && styles.pickInvalid)} aria-label="Staff">
              {people.length === 0 && <li className={styles.small}>No one matches this search.</li>}
              {people.map((p) => (
                <li key={p.id}>
                  <Checkbox label={`${p.name} (${p.code})`} checked={draft.staffIds.includes(p.id)} onChange={(e) => togglePerson(p.id, e.target.checked)} disabled={saving} />
                </li>
              ))}
            </ul>
            <p className={styles.small} aria-live="polite">{`${draft.staffIds.length} selected`}</p>
            {appliesError && (
              <p className={styles.pickError} role="alert">
                {appliesError}
              </p>
            )}
          </fieldset>
        )}

        <div className={styles.fields}>
          <TextField
            label="Reporting time"
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder="HH:MM"
            value={draft.reportTime}
            onChange={(e) => change({ reportTime: timeText(e.target.value) })}
            onBlur={blur('reportTime')}
            disabled={saving}
            error={shown('reportTime')}
            helper="A punch up to this time plus the grace is on time."
          />
          <TextField
            label="End time"
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder="HH:MM"
            value={draft.endTime}
            onChange={(e) => change({ endTime: timeText(e.target.value) })}
            onBlur={blur('endTime')}
            disabled={saving}
            error={shown('endTime')}
          />
          <TextField
            label="Grace (minutes)"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.graceMin}
            onChange={(e) => change({ graceMin: digits(e.target.value) })}
            onBlur={blur('graceMin')}
            disabled={saving}
            error={shown('graceMin')}
            helper="0 to 60 minutes."
          />
          <TextField
            label="Absence cut-off"
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder="HH:MM"
            value={draft.cutoffTime}
            onChange={(e) => change({ cutoffTime: timeText(e.target.value) })}
            onBlur={blur('cutoffTime')}
            disabled={saving}
            error={shown('cutoffTime')}
            helper="No punch by this time shows Not punched."
          />
          <TextField
            label="Half day if the first punch is after"
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder="HH:MM"
            value={draft.halfIfFirstAfter}
            onChange={(e) => change({ halfIfFirstAfter: timeText(e.target.value) })}
            onBlur={blur('halfIfFirstAfter')}
            disabled={saving}
            error={shown('halfIfFirstAfter')}
          />
          <TextField
            label="Half day if the last punch is before"
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder="HH:MM"
            value={draft.halfIfLastBefore}
            onChange={(e) => change({ halfIfLastBefore: timeText(e.target.value) })}
            onBlur={blur('halfIfLastBefore')}
            disabled={saving}
            error={shown('halfIfLastBefore')}
          />
        </div>

        <h3 className={styles.groupTitle}>Late rule</h3>
        <div className={styles.fields}>
          <TextField
            label="Late marks in a month"
            required
            inputMode="numeric"
            autoComplete="off"
            value={draft.lateCount}
            onChange={(e) => change({ lateCount: digits(e.target.value) })}
            onBlur={blur('lateCount')}
            disabled={saving}
            error={shown('lateCount')}
            helper="1 to 31."
          />
          <Select
            label="What happens"
            required
            value={draft.lateEffect}
            onChange={(e) => change({ lateEffect: e.target.value as LateRuleEffect })}
            disabled={saving}
            options={LATE_RULE_EFFECTS.map((v) => ({ value: v, label: LATE_RULE_LABELS[v] }))}
            helper="Count only shows the late marks and deducts nothing."
          />
          <p className={cn(styles.preview, styles.span)} aria-live="polite">
            {preview}
          </p>
        </div>

        <TextField
          label="Effective from"
          type="date"
          required
          value={shift && !changedRules ? shift.effectiveFrom : draft.effectiveFrom}
          onChange={(e) => change({ effectiveFrom: e.target.value })}
          onBlur={blur('effectiveFrom')}
          disabled={saving || (shift !== null && !changedRules)}
          error={shown('effectiveFrom')}
          helper={
            shift && !changedRules
              ? 'Change a time or a rule to choose a date. A new name does not change any day.'
              : 'The new times apply from this date. Days before it keep their old times and are never recalculated.'
          }
        />
      </form>
    </Drawer>
  );
}
