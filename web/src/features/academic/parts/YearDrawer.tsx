import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { YearDto, YearInput, YearListDto } from '@/api/dto/academic';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import { useCreateYearMutation, useEditYearMutation } from '@/api/endpoints/academic';
import { Alert, Button, Checkbox, Drawer, Form, IconButton, Radio, RadioGroup, Select, TextField, useToast } from '@/components/ui';
import {
  defaultTerms,
  isIsoDate,
  MAX_TERMS,
  PICKABLE_WORK_DAYS,
  SATURDAY_RULE_LABELS,
  SATURDAY_RULES,
  TERM_NAME_MAX,
  yearName,
  type SaturdayRule,
} from '@/domain/academic';
import type { WeekDay } from '@/domain/school';
import { yearSchema } from '@/lib/validationAcademic';
import styles from '../academic.module.css';

const FORM_ID = 'year-form';

interface YearDrawerProps {
  schoolId: string;
  schoolName: string;
  /** The year being changed, or undefined to add one. */
  year?: YearDto;
  /** Dates and options for a new year. */
  list?: YearListDto;
  onClose: () => void;
  onDone?: (yearId: string) => void;
}

interface TermRow {
  name: string;
  start: string;
  end: string;
}

type StartClasses = 'profile' | 'copy' | 'none';

/** Flow 6, screen 2: Add or edit an academic year with its terms, working days and Saturday rule. */
export function YearDrawer({ schoolId, schoolName, year, list, onClose, onDone }: YearDrawerProps) {
  const toast = useToast();
  const [create, creating] = useCreateYearMutation();
  const [edit, editing] = useEditYearMutation();
  const busy = creating.isLoading || editing.isLoading;
  const isNew = !year;

  const first = year ?? { start: list?.suggested.start ?? '', end: list?.suggested.end ?? '' };
  const [start, setStart] = useState(first.start);
  const [end, setEnd] = useState(first.end);
  const [terms, setTerms] = useState<TermRow[]>(year ? year.terms.map((t) => ({ name: t.name, start: t.start, end: t.end })) : defaultTerms(first.start, first.end));
  const [termsTouched, setTermsTouched] = useState(!isNew);
  const [workingDays, setWorkingDays] = useState<WeekDay[]>(year?.workingDays ?? list?.defaults.workingDays ?? [...PICKABLE_WORK_DAYS]);
  const [saturdayRule, setSaturdayRule] = useState<SaturdayRule>(year?.saturdayRule ?? list?.defaults.saturdayRule ?? 'all_off');
  const sources = list?.copySources ?? [];
  const [startClasses, setStartClasses] = useState<StartClasses>(sources.length > 0 ? 'copy' : 'profile');
  const [copyFromYearId, setCopyFromYearId] = useState(sources[0]?.id ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const name = isIsoDate(start) ? yearName(start) : null;

  const changeDates = (nextStart: string, nextEnd: string) => {
    setStart(nextStart);
    setEnd(nextEnd);
    setConfirm(null);
    if (!termsTouched && isIsoDate(nextStart) && isIsoDate(nextEnd) && nextEnd > nextStart) setTerms(defaultTerms(nextStart, nextEnd));
  };

  const changeTerm = (i: number, patch: Partial<TermRow>) => {
    setTermsTouched(true);
    setConfirm(null);
    setTerms((rows) => rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  };

  const addTerm = () => {
    setTermsTouched(true);
    setTerms((rows) => [...rows, { name: `Term ${rows.length + 1}`, start: '', end: '' }]);
  };

  const removeTerm = (i: number) => {
    setTermsTouched(true);
    setTerms((rows) => rows.filter((_, k) => k !== i));
  };

  const toggleDay = (day: WeekDay, on: boolean) => setWorkingDays((days) => PICKABLE_WORK_DAYS.filter((d) => (d === day ? on : days.includes(d))));

  const submit = async (confirmLength = false) => {
    setFormError(null);
    const input: YearInput = {
      start,
      end,
      terms,
      workingDays,
      saturdayRule,
      ...(confirmLength ? { confirmLength: true } : {}),
      ...(isNew ? { startClasses, ...(startClasses === 'copy' ? { copyFromYearId } : {}) } : {}),
    };
    const parsed = yearSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? 'form')] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    try {
      const saved = year ? await edit({ schoolId, yearId: year.id, body: input }).unwrap() : await create({ schoolId, body: input }).unwrap();
      toast(year ? `${saved.name} saved` : `${saved.name} added`);
      onDone?.(saved.id);
      onClose();
    } catch (e) {
      if (errorCode(e) === 'CONFIRM_LENGTH') {
        setConfirm(errorMessage(e));
      } else if (isApiError(e) && e.data.fields) {
        setErrors(e.data.fields);
      } else {
        setFormError(errorMessage(e));
      }
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      size="lg"
      title={isNew ? 'Add academic year' : `Edit ${year.name}`}
      subtitle={schoolName}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy && !confirm}>
            {isNew ? 'Add academic year' : 'Save'}
          </Button>
        </div>
      }
    >
      <Form
        id={FORM_ID}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}
        {confirm && (
          <Alert tone="warning">
            <div className={styles.stack}>
              <span>{confirm}</span>
              <span className={styles.inline}>
                <Button size="sm" variant="secondary" onClick={() => void submit(true)} loading={busy}>
                  Continue anyway
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(null)} disabled={busy}>
                  Change the dates
                </Button>
              </span>
            </div>
          </Alert>
        )}

        <div className={styles.formSection}>
          <div className={styles.pair}>
            <TextField label="Starts on" type="date" required value={start} onChange={(e) => changeDates(e.target.value, end)} error={errors.start} />
            <TextField label="Ends on" type="date" required value={end} onChange={(e) => changeDates(start, e.target.value)} error={errors.end} />
          </div>
          {name && <p className={styles.muted}>This year is called {name}.</p>}
        </div>

        <div className={styles.formSection}>
          <h3 className={styles.formTitle}>Terms</h3>
          {errors.terms && <Alert tone="danger">{errors.terms}</Alert>}
          {terms.map((t, i) => (
            <div key={i} className={styles.termRow}>
              <TextField label="Name" value={t.name} maxLength={TERM_NAME_MAX} onChange={(e) => changeTerm(i, { name: e.target.value })} error={errors[`terms.${i}.name`]} />
              <TextField label="From" type="date" value={t.start} onChange={(e) => changeTerm(i, { start: e.target.value })} error={errors[`terms.${i}.start`]} />
              <TextField label="To" type="date" value={t.end} onChange={(e) => changeTerm(i, { end: e.target.value })} error={errors[`terms.${i}.end`]} />
              <IconButton label={`Remove ${t.name || `term ${i + 1}`}`} icon={<Trash2 size={18} />} onClick={() => removeTerm(i)} disabled={terms.length <= 1} />
            </div>
          ))}
          <span className={styles.inline}>
            <Button size="sm" variant="secondary" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={addTerm} disabled={terms.length >= MAX_TERMS}>
              Add term
            </Button>
            {isIsoDate(start) && isIsoDate(end) && end > start && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setTerms(defaultTerms(start, end));
                  setTermsTouched(false);
                }}
              >
                Two equal terms
              </Button>
            )}
          </span>
        </div>

        <div className={styles.formSection}>
          <h3 className={styles.formTitle}>Working days</h3>
          <fieldset className={styles.fieldset}>
            <legend className={styles.small}>Monday to Friday. Sunday is always off.</legend>
            <div className={styles.checkGrid}>
              {PICKABLE_WORK_DAYS.map((d) => (
                <Checkbox key={d} label={d} checked={workingDays.includes(d)} onChange={(e) => toggleDay(d, e.target.checked)} />
              ))}
            </div>
            {errors.workingDays && <p className={styles.small}>{errors.workingDays}</p>}
          </fieldset>
          <Select
            label="Saturdays"
            value={saturdayRule}
            onChange={(e) => setSaturdayRule(e.target.value as SaturdayRule)}
            options={SATURDAY_RULES.map((r) => ({ value: r, label: SATURDAY_RULE_LABELS[r] }))}
            error={errors.saturdayRule}
          />
        </div>

        {isNew && (
          <div className={styles.formSection}>
            <h3 className={styles.formTitle}>Start with</h3>
            <p className={styles.small}>Holidays: after you save, open the year and use Review Gujarat list to check and accept the national and state holidays.</p>
            <RadioGroup legend="Classes" error={errors.startClasses}>
              <Radio name="start-classes" label="Create the classes of the school profile" checked={startClasses === 'profile'} onChange={() => setStartClasses('profile')} helper="One division in each class. Add more later." />
              {sources.length > 0 && <Radio name="start-classes" label="Copy the classes of another year" checked={startClasses === 'copy'} onChange={() => setStartClasses('copy')} helper="Divisions, subjects and periods. Not students or class teachers." />}
              <Radio name="start-classes" label="No classes yet" checked={startClasses === 'none'} onChange={() => setStartClasses('none')} />
            </RadioGroup>
            {startClasses === 'copy' && <Select label="Copy from" value={copyFromYearId} onChange={(e) => setCopyFromYearId(e.target.value)} options={sources.map((s) => ({ value: s.id, label: s.name }))} error={errors.copyFromYearId} />}
          </div>
        )}
      </Form>
    </Drawer>
  );
}
