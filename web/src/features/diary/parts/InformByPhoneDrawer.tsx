import { useRef, useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { NoteGuardianHintDto } from '@/api/dto/diaryNotes';
import { useInformByPhoneMutation } from '@/api/endpoints/diaryNotes';
import { Alert, Button, Drawer, Select, TextArea, TextField, useToast } from '@/components/ui';
import { id as newId } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import { fullDate, istToday } from './HomeworkUi';
import { REMARK_MAX, REMARK_MIN } from './noteHelpers';
import styles from './note.module.css';

interface Props {
  schoolId: string;
  noteId: string;
  studentName: string;
  categoryLabel: string;
  /** When the note was sent (epoch ms): the call cannot be dated before that day. */
  sentAt: number;
  guardians: Pick<NoteGuardianHintDto, 'guardianId' | 'name' | 'relation'>[];
  onClose: () => void;
}

/** Flow 14b-II, screen B12: record that a family was told about a note by phone, with the day and what was said (5 to 300 characters). */
export function InformByPhoneDrawer({
  schoolId,
  noteId,
  studentName,
  categoryLabel,
  sentAt,
  guardians,
  onClose,
}: Props) {
  const toast = useToast();
  const [record, { isLoading }] = useInformByPhoneMutation();
  const today = istToday();
  const sentOn = istToday(sentAt);
  const [guardianId, setGuardianId] = useState('');
  const [onDate, setOnDate] = useState(today);
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // The note already has a phone record or a parent has seen it: nothing more can be recorded.
  const [finished, setFinished] = useState(false);
  const requestId = useRef(newId('req'));

  const validate = (): Record<string, string> => {
    const out: Record<string, string> = {};
    const r = remark.trim();
    if (!r) out.remark = 'Write a remark.';
    else if (r.length < REMARK_MIN) out.remark = `Write at least ${REMARK_MIN} characters.`;
    else if (r.length > REMARK_MAX) out.remark = `Use at most ${REMARK_MAX} characters.`;
    if (!onDate) out.onDate = 'Choose the day of the call.';
    else if (onDate > today) out.onDate = 'The date cannot be in the future.';
    else if (onDate < sentOn)
      out.onDate = `The note was sent on ${fullDate(sentOn)}. Choose that day or later.`;
    return out;
  };

  const submit = async () => {
    if (isLoading) return;
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    try {
      const r = await record({
        schoolId,
        noteId,
        body: {
          ...(guardianId ? { guardianId } : {}),
          remark: remark.trim(),
          onDate,
          clientRequestId: requestId.current,
        },
      }).unwrap();
      toast(r.message || 'Recorded: informed by phone.');
      onClose();
    } catch (e) {
      requestId.current = newId('req');
      const fields = serverFields(e);
      const code = errorCode(e);
      if (code === 'ALREADY_INFORMED' || code === 'ALREADY_ACKNOWLEDGED') {
        setFinished(true);
        setFormError(errorMessage(e));
      } else if (fields) {
        setErrors({ ...fields });
        if (!fields.remark && !fields.onDate) setFormError(errorMessage(e));
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Informed by phone"
      subtitle={`${studentName} · ${categoryLabel} note`}
      footer={
        finished ? (
          <Button onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button loading={isLoading} onClick={() => void submit()}>
              Record
            </Button>
          </>
        )
      }
    >
      <div className={styles.dialog}>
        {formError && <Alert tone={finished ? 'warning' : 'danger'}>{formError}</Alert>}
        <p className={styles.small}>Call from the school phone. Mobile numbers are hidden here.</p>
        {guardians.length > 0 && (
          <Select
            label="Guardian told"
            value={guardianId}
            onChange={(e) => setGuardianId(e.target.value)}
            options={[
              { value: '', label: 'Not named' },
              ...guardians.map((g) => ({
                value: g.guardianId,
                label: `${g.name} (${g.relation})`,
              })),
            ]}
            disabled={isLoading || finished}
          />
        )}
        <TextField
          label="Date of the call"
          required
          type="date"
          value={onDate}
          min={sentOn}
          max={today}
          onChange={(e) => {
            setOnDate(e.target.value);
            setErrors((x) => ({ ...x, onDate: '' }));
          }}
          error={errors.onDate || undefined}
          helper={`Today or an earlier day, from ${fullDate(sentOn)}.`}
          disabled={isLoading || finished}
        />
        <TextArea
          label="Remark"
          required
          rows={4}
          value={remark}
          onChange={(e) => {
            setRemark(e.target.value);
            setErrors((x) => ({ ...x, remark: '' }));
          }}
          error={errors.remark || undefined}
          helper={`${remark.trim().length} of ${REMARK_MAX}. Write what was said. 5 to ${REMARK_MAX} characters.`}
          disabled={isLoading || finished}
        />
      </div>
    </Drawer>
  );
}
