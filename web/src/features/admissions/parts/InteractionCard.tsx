import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ApplicationDto } from '@/api/dto/admissions';
import { useRecordInteractionResultMutation, useScheduleInteractionMutation } from '@/api/endpoints/admissions';
import { Alert, Badge, Button, Card, KeyValueList, Select, TextArea, TextField, useToast } from '@/components/ui';
import { INTERACTION_MODES, INTERACTION_RESULTS } from '@/domain/admissions';
import { istDay } from '@/domain/billing';
import { formatDate } from '@/lib/format';
import { resultSchema, scheduleSchema } from '@/lib/validationAdmissions';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../admissions.module.css';

/** Interaction card of screen 10: schedule the meeting, then record the result. Not held for RTE or below the class set in Admission settings. */
export function InteractionCard({ app, schoolId }: { app: ApplicationDto; schoolId: string }) {
  const toast = useToast();
  const ref = { schoolId, applicationId: app.id };
  const [schedule, { isLoading: scheduling }] = useScheduleInteractionMutation();
  const [record, { isLoading: recording }] = useRecordInteractionResultMutation();
  const it = app.interaction;
  const rec = it.record;
  const today = istDay(Date.now());

  const [date, setDate] = useState(rec?.date && rec.date >= today ? rec.date : today);
  const [time, setTime] = useState(rec?.time ?? '10:30');
  const [mode, setMode] = useState<string>(rec?.mode ?? INTERACTION_MODES[0]);
  const [result, setResult] = useState('');
  const [remarks, setRemarks] = useState('');
  const [again, setAgain] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  if (!it.applies) {
    return (
      <Card title="Interaction">
        <p className={styles.muted}>{it.notAppliedReason ?? 'No test or interaction is held for RTE applicants.'}</p>
      </Card>
    );
  }

  const fail = (e: unknown) => {
    const fields = serverFields(e);
    if (fields) {
      setErrors(fields);
      focusFirstError();
    } else setFormError(errorMessage(e));
  };

  const doSchedule = async () => {
    setFormError(null);
    const parsed = scheduleSchema.safeParse({ date, time, mode });
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await schedule({ ...ref, body: parsed.data }).unwrap();
      toast(`Interaction set for ${formatDate(parsed.data.date)} at ${parsed.data.time}`);
      setAgain(false);
    } catch (e) {
      fail(e);
    }
  };

  const doRecord = async () => {
    setFormError(null);
    const parsed = resultSchema.safeParse({ result, remarks: remarks.trim() || undefined });
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await record({ ...ref, body: { result: parsed.data.result, ...(parsed.data.remarks ? { remarks: parsed.data.remarks } : {}) } }).unwrap();
      toast('Interaction result recorded');
      setResult('');
      setRemarks('');
    } catch (e) {
      fail(e);
    }
  };

  const err = (k: string) => errors[k] || undefined;
  const resultDone = !!rec?.result;
  const showSchedule = it.canSchedule && (!rec || again || (resultDone && rec.result === 'Needs another round'));
  const showRecord = it.canRecord && !!rec && !resultDone;

  return (
    <Card title="Interaction" actions={rec ? <Badge tone={resultDone ? (rec.result === 'Suitable' ? 'success' : 'warning') : 'info'}>{resultDone ? (rec.result ?? '') : 'Scheduled'}</Badge> : <Badge tone="neutral">Not scheduled</Badge>}>
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {rec && (
          <KeyValueList
            items={[
              { label: 'Date', value: formatDate(rec.date) },
              { label: 'Time', value: rec.time },
              { label: 'Mode', value: rec.mode },
              { label: 'Result', value: rec.result ?? 'Not recorded yet' },
              { label: 'Remarks', value: rec.remarks },
              { label: 'Recorded by', value: rec.recordedBy },
            ]}
          />
        )}
        {!rec && !it.canSchedule && <p className={styles.muted}>{it.reason ?? 'The interaction has not been scheduled yet.'}</p>}
        {rec && !showRecord && !showSchedule && it.reason && <p className={styles.small}>{it.reason}</p>}

        {showRecord && (
          <div className={styles.stack}>
            <Select
              label="Result"
              required
              value={result}
              onChange={(e) => setResult(e.target.value)}
              error={err('result')}
              placeholder="Choose the result"
              options={INTERACTION_RESULTS.map((r) => ({ value: r, label: r }))}
            />
            <TextArea label="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} error={err('remarks')} helper="The Principal reads these before deciding." />
            <div>
              <Button loading={recording} onClick={() => void doRecord()}>
                Record result
              </Button>
            </div>
          </div>
        )}
        {rec && it.canSchedule && !showSchedule && !resultDone && (
          <div>
            <Button variant="secondary" onClick={() => setAgain(true)}>
              Reschedule
            </Button>
          </div>
        )}

        {showSchedule && (
          <div className={styles.stack}>
            <div className={styles.triple}>
              <TextField label="Date" type="date" required min={today} value={date} onChange={(e) => setDate(e.target.value)} error={err('date')} />
              <TextField label="Time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} error={err('time')} />
              <Select label="Mode" required value={mode} onChange={(e) => setMode(e.target.value)} error={err('mode')} options={INTERACTION_MODES.map((m) => ({ value: m, label: m }))} />
            </div>
            <div>
              <Button loading={scheduling} onClick={() => void doSchedule()}>
                {rec ? 'Schedule another interaction' : 'Schedule interaction'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
