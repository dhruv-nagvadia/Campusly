import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { GuardianDto } from '@/api/dto/students';
import { useSetResultsLimitMutation } from '@/api/endpoints/results';
import { Alert, Badge, Button, Drawer, Form, Switch, TextArea, TextField, useToast, type BadgeTone } from '@/components/ui';
import {
  RESULT_LIMIT_LABELS,
  RESULT_LIMIT_LETTER_MAX,
  RESULT_LIMIT_REASON_MAX,
  RESULT_LIMIT_REASON_MIN,
  RESULTS_TEXTS,
  type ResultLimitState,
} from '@/domain/results';
import { focusFirstError, serverFields, type FormErrors } from '@/features/students/forms';
import { formatDate } from '@/lib/format';
import { newRequestId } from '../../examsUi';
import { resultsApprovalsQuery } from '../resultsUi';
import page from '../../marks/marks.module.css';
import styles from '../results.module.css';

const TONE: Record<ResultLimitState, BadgeTone> = { none: 'success', limited: 'warning', proposed_limit: 'info', proposed_restore: 'info' };

interface Props {
  schoolId: string;
  studentId: string;
  studentName: string;
  guardian: GuardianDto;
  /** The school or the year is read only: the switch is off with a reason. */
  locked?: boolean;
}

/**
 * Flow 15c-1, screen c11: "No access to results" on one guardian row of the Family tab. Only the Administrative Officer and the Principal get `resultsLimit` from the
 * server; for every other role nothing is drawn. The switch opens a reason drawer; the request goes to the Principal (a Trustee when the Principal asks) and the
 * effect starts when it is approved.
 */
export function GuardianResultsLimitControl({ schoolId, studentId, studentName, guardian, locked = false }: Props) {
  const [drawer, setDrawer] = useState<'limit' | 'restore' | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const limit = guardian.resultsLimit;
  if (limit === undefined) return null;
  const state: ResultLimitState = limit?.state ?? 'none';
  const pending = state === 'proposed_limit' || state === 'proposed_restore';
  const on = state === 'limited' || state === 'proposed_restore';
  const reason = pending ? 'A request is already waiting.' : locked ? 'This school year is closed. Results access cannot change.' : null;
  const letter = limit?.letterRef ? ` Letter: ${limit.letterRef}.` : '';

  return (
    <div className={styles.limitBlock}>
      <ul className={styles.limitTags} aria-label="Results access">
        <li>
          <Badge tone={TONE[state]}>{state === 'none' ? 'Results access: Allowed' : RESULT_LIMIT_LABELS[state]}</Badge>
        </li>
      </ul>
      {limit && state !== 'none' && limit.reason && <p className={page.small}>{`${limit.reason}.${limit.by && limit.at !== null ? ` Set by ${limit.by}, ${formatDate(limit.at)}.` : ''}${letter}`}</p>}
      {pending && limit?.requestNo && (
        <p className={page.small}>
          {`Request ${limit.requestNo} awaits the Principal. `}
          {limit.requestId && (
            <Link className={page.link} to={`/school/approvals?${resultsApprovalsQuery}&request=${limit.requestId}`}>
              Open in Approvals
            </Link>
          )}
        </p>
      )}
      <Switch
        label="No access to results"
        checked={on}
        disabled={pending || locked}
        onChange={() => setDrawer(on ? 'restore' : 'limit')}
        helper={reason ?? (on ? undefined : RESULTS_TEXTS.limitEffect)}
      />
      {warning && <Alert tone="warning">{warning}</Alert>}
      {drawer && (
        <LimitDrawer
          schoolId={schoolId}
          studentId={studentId}
          studentName={studentName}
          guardian={guardian}
          restore={drawer === 'restore'}
          onClose={() => setDrawer(null)}
          onSent={(w) => {
            setWarning(w);
            setDrawer(null);
          }}
        />
      )}
    </div>
  );
}

interface DrawerProps {
  schoolId: string;
  studentId: string;
  studentName: string;
  guardian: GuardianDto;
  restore: boolean;
  onClose: () => void;
  onSent: (warning: string | null) => void;
}

function LimitDrawer({ schoolId, studentId, studentName, guardian, restore, onClose, onSent }: DrawerProps) {
  const toast = useToast();
  const [save, { isLoading }] = useSetResultsLimitMutation();
  const [reason, setReason] = useState('');
  const [letterRef, setLetterRef] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [requestId] = useState(newRequestId);
  const trimmed = reason.trim();

  const submit = async () => {
    setFormError(null);
    const found: FormErrors = {};
    if (trimmed.length < RESULT_LIMIT_REASON_MIN || trimmed.length > RESULT_LIMIT_REASON_MAX) found.reason = `Say why (${RESULT_LIMIT_REASON_MIN} to ${RESULT_LIMIT_REASON_MAX} characters).`;
    if (letterRef.trim().length > RESULT_LIMIT_LETTER_MAX) found.letterRef = `Up to ${RESULT_LIMIT_LETTER_MAX} characters.`;
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const res = await save({
        schoolId,
        studentId,
        guardianId: guardian.id,
        body: { blocked: !restore, reason: trimmed, ...(letterRef.trim() ? { letterRef: letterRef.trim() } : {}), clientRequestId: requestId },
      }).unwrap();
      toast(res.message);
      onSent(res.warning);
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const formId = `results-limit-form-${guardian.id}`;
  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title={restore ? 'Restore results access' : 'Limit results access'}
      subtitle={`${guardian.name} · ${studentName}`}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={isLoading}>
            Send for approval
          </Button>
        </div>
      }
    >
      <Form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className={page.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Alert tone={restore ? 'info' : 'warning'}>{restore ? RESULTS_TEXTS.restoreEffect : RESULTS_TEXTS.limitEffect}</Alert>
          <TextArea
            label="Reason"
            required
            rows={4}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((cur) => ({ ...cur, reason: '' }));
            }}
            error={errors.reason || undefined}
            helper={`Only the Administrative Officer and the Principal can read this. ${RESULT_LIMIT_REASON_MIN} to ${RESULT_LIMIT_REASON_MAX} characters.`}
          />
          <p className={page.counter} aria-live="polite">{`${trimmed.length} of ${RESULT_LIMIT_REASON_MAX}`}</p>
          <TextField
            label="Letter reference"
            value={letterRef}
            autoComplete="off"
            onChange={(e) => {
              setLetterRef(e.target.value);
              setErrors((cur) => ({ ...cur, letterRef: '' }));
            }}
            error={errors.letterRef || undefined}
            helper={`Optional, up to ${RESULT_LIMIT_LETTER_MAX} characters. For example the court order number or the date of the parent's letter.`}
          />
        </div>
      </Form>
    </Drawer>
  );
}
