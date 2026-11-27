import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { StaffDto, StatusInput } from '@/api/dto/staff';
import { useChangeStaffStatusMutation, useGetLeaveImpactQuery } from '@/api/endpoints/staff';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Modal, TextField, useToast } from '@/components/ui';
import { istDay } from '@/domain/billing';
import { formatDate } from '@/lib/format';
import styles from '../staff.module.css';

export type StatusKind = 'notice' | 'cancel_notice' | 'left' | 'reinstate';

interface StatusModalProps {
  kind: StatusKind;
  schoolId: string;
  staff: StaffDto;
  onClose: () => void;
}

/** Flow 5, screens 10 and 11: On notice, Cancel notice, Mark as left (with what ends) and Reinstate. */
export function StatusModal({ kind, schoolId, staff, onClose }: StatusModalProps) {
  const toast = useToast();
  const [change, { isLoading }] = useChangeStaffStatusMutation();
  const today = istDay(Date.now());
  const [lastWorkingDay, setLastWorkingDay] = useState(staff.lastWorkingDay ?? '');
  const [leftOn, setLeftOn] = useState(today);
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<Partial<Record<'lastWorkingDay' | 'leftOn' | 'reason', string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const impact = useGetLeaveImpactQuery({ schoolId, staffId: staff.id }, { skip: kind !== 'left' });

  const blocked = kind === 'left' && !!impact.data?.isPrincipal;

  const run = async () => {
    setFormError(null);
    setFieldError({});
    const body: StatusInput =
      kind === 'notice' ? { action: 'notice', lastWorkingDay } : kind === 'left' ? { action: 'left', leftOn, reason: reason.trim() || undefined } : { action: kind };
    try {
      await change({ schoolId, staffId: staff.id, body }).unwrap();
      toast(
        kind === 'notice'
          ? `${staff.name} is on notice until ${formatDate(lastWorkingDay)}`
          : kind === 'cancel_notice'
            ? `${staff.name} is active again`
            : kind === 'left'
              ? `${staff.name} is marked as left`
              : `${staff.name} is back`,
      );
      onClose();
    } catch (e) {
      const fields = isApiError(e) ? e.data.fields : undefined;
      if (fields && Object.keys(fields).length > 0) setFieldError(fields);
      else setFormError(errorMessage(e));
    }
  };

  const copy = {
    notice: { title: `Put ${staff.name} on notice`, action: 'Put on notice' },
    cancel_notice: { title: `Cancel notice for ${staff.name}`, action: 'Cancel notice' },
    left: { title: `Mark ${staff.name} as left`, action: 'Mark as left' },
    reinstate: { title: `Reinstate ${staff.name}`, action: 'Reinstate' },
  }[kind];

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={copy.title}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            {blocked ? 'Close' : 'Cancel'}
          </Button>
          {!blocked && (
            <Button variant={kind === 'left' ? 'danger' : 'primary'} onClick={() => void run()} loading={isLoading} disabled={kind === 'left' && impact.isLoading}>
              {copy.action}
            </Button>
          )}
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}

        {kind === 'notice' && (
          <>
            <p>They stay active until the last working day. The next morning they are marked as left and their app access ends.</p>
            <TextField label="Last working day" type="date" required min={today} value={lastWorkingDay} onChange={(e) => setLastWorkingDay(e.target.value)} error={fieldError.lastWorkingDay} />
          </>
        )}

        {kind === 'cancel_notice' && <p>{staff.name} stays on the staff as active. The last working day {staff.lastWorkingDay ? `(${formatDate(staff.lastWorkingDay)}) ` : ''}is cleared.</p>}

        {kind === 'left' && (
          <QueryState loading={impact.isLoading} error={impact.error} retry={() => void impact.refetch()} lines={3}>
            {impact.data?.isPrincipal ? (
              <Alert
                tone="warning"
                title="The Principal cannot be marked as left"
                action={
                  <ButtonLink to={`/schools/${schoolId}/leadership`} size="sm" variant="secondary">
                    Open Leadership
                  </ButtonLink>
                }
              >
                Replace the Principal from Leadership first. The handover keeps the school running.
              </Alert>
            ) : (
              impact.data && (
                <>
                  <p>This is what happens now. You can reinstate within 7 days.</p>
                  <ul className={styles.checkList}>
                    <Item text={impact.data.appAccess ? 'Their app access ends and they are signed out everywhere.' : 'They have no app access to end.'} />
                    {impact.data.leadership.length > 0 && <Item text={`Their leadership role ends: ${impact.data.leadership.join(', ')}.`} />}
                    {impact.data.headOf.length > 0 && <Item text={`They stop being head of ${impact.data.headOf.join(', ')}.`} />}
                    <Item text="The record stays on the list as Left, read-only." />
                  </ul>
                  <TextField
                    label="Last day at school"
                    type="date"
                    required
                    min={impact.data.joiningDate}
                    max={today}
                    value={leftOn}
                    onChange={(e) => setLeftOn(e.target.value)}
                    error={fieldError.leftOn}
                  />
                  <TextField label="Reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} helper="For example: Resigned, Retired, Contract ended." error={fieldError.reason} />
                </>
              )
            )}
          </QueryState>
        )}

        {kind === 'reinstate' && (
          <>
            <p>
              {staff.name} becomes active again{staff.reinstateUntil ? `. You can reinstate until ${formatDate(staff.reinstateUntil)}` : ''}.
            </p>
            <ul className={styles.checkList}>
              <Item text="If they had app access, a new invite is sent." />
              <Item text="Leadership roles and head posts are not restored. Give them again if needed." />
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}

function Item({ text }: { text: string }) {
  return (
    <li className={styles.checkItem}>
      <CheckCircle2 size={16} aria-hidden="true" />
      <span>{text}</span>
    </li>
  );
}
