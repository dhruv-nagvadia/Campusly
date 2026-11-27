import { useState } from 'react';
import type { PlanChapterDto, PlanDto } from '@/api/dto/syllabus';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useRaisePlanRequestMutation } from '@/api/endpoints/syllabus';
import { Alert, Button, Drawer, TextArea, TextField, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import { PLAN_REASON_MAX, PLAN_REASON_MIN, planDay, planRange } from './planDraft';
import styles from './planDates.module.css';

interface Props {
  schoolId: string;
  plan: PlanDto;
  chapter: PlanChapterDto;
  /** Dates to start from: what the person already typed in the row, else the saved dates. */
  startFrom: string;
  endFrom: string;
  onClose: () => void;
}

type FieldErrors = { start?: string; end?: string; reason?: string };

/** The teacher's date-change request for a chapter whose dates are locked. */
export function PlanRequestDrawer({ schoolId, plan, chapter, startFrom, endFrom, onClose }: Props) {
  const toast = useToast();
  const [raise, { isLoading }] = useRaisePlanRequestMutation();
  const [start, setStart] = useState(startFrom);
  const [end, setEnd] = useState(endFrom);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [requestId] = useState(() => id('pcr'));
  const name = `${chapter.number}. ${chapter.name}`;

  const check = (): FieldErrors => {
    const e: FieldErrors = {};
    const bounds = `Use a date from ${planDay(plan.yearStart)} to ${planDay(plan.yearEnd)}.`;
    if (!start) e.start = 'Enter the new start date.';
    else if (start < plan.yearStart || start > plan.yearEnd) e.start = bounds;
    if (!end) e.end = 'Enter the new end date.';
    else if (end < plan.yearStart || end > plan.yearEnd) e.end = bounds;
    else if (start && end < start) e.end = 'End cannot be before the start.';
    const text = reason.trim();
    if (text.length < PLAN_REASON_MIN || text.length > PLAN_REASON_MAX) e.reason = `Write ${PLAN_REASON_MIN} to ${PLAN_REASON_MAX} characters.`;
    return e;
  };

  const submit = async () => {
    setFormError(null);
    const found = check();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    try {
      const r = await raise({ schoolId, body: { divisionId: plan.divisionId, subjectId: plan.subjectId, chapterId: chapter.chapterId, start, end, reason: reason.trim(), clientRequestId: requestId } }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      if (errorCode(e) === 'REQUEST_OPEN') {
        toast(errorMessage(e));
        onClose();
        return;
      }
      const fields = serverFields(e);
      if (fields && (fields.start || fields.end || fields.reason)) {
        setErrors({ ...(fields.start ? { start: fields.start } : {}), ...(fields.end ? { end: fields.end } : {}), ...(fields.reason ? { reason: fields.reason } : {}) });
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Request change"
      subtitle={`${name}, ${plan.divisionLabel} ${plan.subjectName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Send request
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        <Alert tone="info">The dates are locked. The Coordinator decides this request. The chapter keeps its dates until then.</Alert>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <p className={styles.small}>Now: {planRange(chapter.start, chapter.end)}</p>
        <div className={styles.twoCols}>
          <TextField label="New start" type="date" required value={start} min={plan.yearStart} max={plan.yearEnd} error={errors.start} onChange={(e) => setStart(e.target.value)} />
          <TextField label="New end" type="date" required value={end} min={start || plan.yearStart} max={plan.yearEnd} error={errors.end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <TextArea
          label="Reason"
          required
          value={reason}
          maxLength={PLAN_REASON_MAX}
          error={errors.reason}
          helper={`${reason.trim().length} of ${PLAN_REASON_MAX}. Why do the dates need to change?`}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </Drawer>
  );
}
