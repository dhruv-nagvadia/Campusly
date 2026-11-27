import { useState } from 'react';
import type { RulesDto } from '@/api/dto/timetable';
import { errorMessage } from '@/api/dto/common';
import { useGetTimetableRulesQuery, useSaveTimetableRulesMutation } from '@/api/endpoints/timetable';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Switch, TextField, useToast } from '@/components/ui';
import { isRuleValue, RULE_ERROR } from '@/domain/timetable';
import { isApiError } from '@/api/dto/common';
import styles from '../timetable.module.css';

/** Flow 7, screen 17: The rules every timetable of the school must follow, and the weekly limit per designation. */
export function RulesPanel({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error, refetch } = useGetTimetableRulesQuery(schoolId);
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
      {data && <Rules key={JSON.stringify([data.maxPerDay, data.maxPerWeek, data.maxInRow, data.maxSubjectPerDay, data.alternate, data.weekAStart, data.designations.map((d) => d.limit)])} data={data} schoolId={schoolId} />}
    </QueryState>
  );
}

const NUMBER_FIELDS = [
  { key: 'maxPerDay', label: 'Most periods a teacher teaches in a day', helper: 'A placement beyond this is refused.' },
  { key: 'maxInRow', label: 'Most periods a teacher teaches in a row', helper: 'A break or lunch ends the run. Beyond this is refused.' },
  { key: 'maxSubjectPerDay', label: 'Most times a subject comes in a day for a division', helper: 'Beyond this you are warned and can still place it.' },
  { key: 'maxPerWeek', label: 'Weekly limit for designations not listed below', helper: 'Used when neither the teacher nor the designation has a limit.' },
] as const;

function Rules({ data, schoolId }: { data: RulesDto; schoolId: string }) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveTimetableRulesMutation();
  const [values, setValues] = useState({
    maxPerDay: String(data.maxPerDay),
    maxPerWeek: String(data.maxPerWeek),
    maxInRow: String(data.maxInRow),
    maxSubjectPerDay: String(data.maxSubjectPerDay),
  });
  const [alternate, setAlternate] = useState(data.alternate);
  const [weekAStart, setWeekAStart] = useState(data.weekAStart ?? '');
  const [limits, setLimits] = useState<Record<string, string>>(Object.fromEntries(data.designations.map((d) => [d.id, String(d.limit)])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const canChange = data.can.change;
  const any = alternate.primary || alternate.upper;

  const run = async () => {
    setFormError(null);
    const next: Record<string, string> = {};
    const num = (v: string): number => Number(v.trim());
    for (const f of NUMBER_FIELDS) if (!isRuleValue(num(values[f.key]))) next[f.key] = RULE_ERROR;
    for (const d of data.designations) if (!isRuleValue(num(limits[d.id] ?? ''))) next[`limit.${d.id}`] = RULE_ERROR;
    if (any && !weekAStart) next.weekAStart = 'Enter a date in the first Week A';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await save({
        schoolId,
        body: {
          maxPerDay: num(values.maxPerDay),
          maxPerWeek: num(values.maxPerWeek),
          maxInRow: num(values.maxInRow),
          maxSubjectPerDay: num(values.maxSubjectPerDay),
          alternate,
          weekAStart: any ? weekAStart : null,
          designationLimits: Object.fromEntries(data.designations.map((d) => [d.id, num(limits[d.id] ?? '')])),
        },
      }).unwrap();
      toast('Timetable rules saved');
    } catch (e) {
      if (isApiError(e) && e.data.fields) setErrors(e.data.fields);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <div className={styles.stack}>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}
      <Card title="Rules for every timetable">
        <div className={styles.ruleGrid}>
          {NUMBER_FIELDS.map((f) => (
            <TextField
              key={f.key}
              label={f.label}
              value={values[f.key]}
              inputMode="numeric"
              disabled={!canChange}
              helper={f.helper}
              error={errors[f.key]}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            />
          ))}
        </div>
      </Card>
      <Card title="Alternate weeks">
        <div className={styles.stack}>
          <Switch label="Primary classes (1 to 5) have a Week A and a Week B" checked={alternate.primary} disabled={!canChange} onChange={(e) => setAlternate((a) => ({ ...a, primary: e.target.checked }))} />
          <Switch label="Middle and Secondary classes (6 to 12) have a Week A and a Week B" checked={alternate.upper} disabled={!canChange} onChange={(e) => setAlternate((a) => ({ ...a, upper: e.target.checked }))} />
          {errors.alternate && <Alert tone="danger">{errors.alternate}</Alert>}
          {any && (
            <TextField
              label="A date in the first Week A"
              type="date"
              required
              value={weekAStart}
              disabled={!canChange}
              onChange={(e) => setWeekAStart(e.target.value)}
              helper="The weeks follow from this date, one after the other."
              error={errors.weekAStart}
            />
          )}
        </div>
      </Card>
      <Card title="Weekly limit per designation">
        <div>
          <p className={styles.small}>{data.starterNote} A limit set on a person&apos;s staff profile comes first.</p>
          {data.designations.map((d) => (
            <div key={d.id} className={styles.limitRow}>
              <span>
                {d.name}
                {d.custom && <span className={styles.small}> · starter {d.starter}</span>}
              </span>
              <TextField
                label={`${d.name} weekly limit`}
                hideLabel
                value={limits[d.id] ?? ''}
                inputMode="numeric"
                disabled={!canChange}
                error={errors[`limit.${d.id}`]}
                onChange={(e) => setLimits((l) => ({ ...l, [d.id]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      </Card>
      {canChange && (
        <div className={styles.saveBar}>
          <span className={styles.small}>Changing a rule does not move periods already placed. A period that now breaks a rule is flagged in its timetable.</span>
          <Button onClick={() => void run()} loading={isLoading}>
            Save rules
          </Button>
        </div>
      )}
    </div>
  );
}
