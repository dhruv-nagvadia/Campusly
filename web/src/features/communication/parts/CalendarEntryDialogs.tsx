import { useEffect, useRef, useState } from 'react';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { CalendarItemDto, CalendarPreviewDto, CalendarPreviewInputDto, CalendarScope } from '@/api/dto/calendar';
import { useCancelCalendarEntryMutation, useDeleteCalendarEntryMutation, usePreviewCalendarChangeMutation, useSetCalendarEntryVisibilityMutation } from '@/api/endpoints/calendar';
import { Alert, Button, Modal, Radio, RadioGroup, TextArea, useToast } from '@/components/ui';
import { CANCEL_REASON_MAX, CANCEL_REASON_MIN } from '@/domain/calendar';
import { id } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import styles from '../calendarDrawer.module.css';
import { PreviewLine } from './CalendarPreviewLine';

interface DialogProps {
  schoolId: string;
  item: CalendarItemDto;
  /** The version the form was read at; the answer of a save gives the next one. */
  version: number;
  onVersion: (v: number) => void;
  /** Re-read the entry (a refused call usually means it moved on). */
  onStale: () => void;
  onClose: () => void;
}

function ScopeChoice({ scope, onScope, disabled }: { scope: CalendarScope; onScope: (s: CalendarScope) => void; disabled: boolean }) {
  return (
    <RadioGroup legend="Applies to">
      <Radio name="calendar-scope" label="This date only" checked={scope === 'this'} disabled={disabled} onChange={() => onScope('this')} />
      <Radio name="calendar-scope" label="This and the later dates" checked={scope === 'following'} disabled={disabled} onChange={() => onScope('following')} />
    </RadioGroup>
  );
}

/** Asks who would be told by a cancel or a hide, once when the dialog opens. */
function usePreview(schoolId: string, body: CalendarPreviewInputDto) {
  const [ask] = usePreviewCalendarChangeMutation();
  const [preview, setPreview] = useState<CalendarPreviewDto | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const bodyRef = useRef(body);
  useEffect(() => {
    let live = true;
    ask({ schoolId, body: bodyRef.current })
      .unwrap()
      .then((p) => live && setPreview(p))
      .catch((e: unknown) => live && setFailed(errorMessage(e)));
    return () => {
      live = false;
    };
  }, [ask, schoolId]);
  return { preview, failed };
}

/** Cancel entry: a reason parents read (5 to 300 characters), who will be told, and for a series the date choice. */
export function CalendarCancelDialog({ schoolId, item, version, onVersion, onStale, onClose }: DialogProps) {
  const toast = useToast();
  const [cancel, { isLoading }] = useCancelCalendarEntryMutation();
  const [reason, setReason] = useState('');
  const [scope, setScope] = useState<CalendarScope>('this');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const requestId = useRef(id('req'));
  const { preview, failed } = usePreview(schoolId, { entryId: item.entryId ?? '', action: 'cancel' });
  const copy = item.source === 'holiday' || item.source === 'event';

  const submit = async () => {
    setFormError(null);
    const len = reason.trim().length;
    if (len < CANCEL_REASON_MIN || len > CANCEL_REASON_MAX) {
      setError(`Give a reason of at least ${CANCEL_REASON_MIN} characters.`);
      return;
    }
    setError(undefined);
    try {
      const r = await cancel({
        schoolId,
        entryId: item.entryId ?? '',
        body: { reason: reason.trim(), ...(item.series ? { scope } : {}), version, clientRequestId: requestId.current },
      }).unwrap();
      onVersion(r.item.version);
      toast(r.message);
      onClose();
    } catch (e) {
      if (isApiError(e)) requestId.current = id('req');
      const fields = serverFields(e);
      if (fields?.reason) setError(fields.reason);
      else {
        setFormError(errorMessage(e));
        if (errorCode(e) === 'ENTRY_CHANGED' || errorCode(e) === 'ALREADY_CANCELLED') onStale();
      }
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Cancel ${item.title}?`}
      description="The entry stays on the calendar with the tag Cancelled and your reason."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep it
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Cancel entry
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <PreviewLine preview={preview} error={failed} />
        {copy && <p className={styles.muted}>This only changes what parents see. The day stays a holiday in attendance and the timetable. To open school on that day, remove the holiday under Academic years.</p>}
        {item.series && <ScopeChoice scope={scope} onScope={setScope} disabled={isLoading} />}
        <TextArea
          label="Reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={error}
          helper={`${reason.trim().length} of ${CANCEL_REASON_MAX}. Parents read the reason.`}
        />
      </div>
    </Modal>
  );
}

/** Show to parents or hide. Hiding asks first and says it tells nobody; a series entry asks which dates. */
export function CalendarVisibilityDialog({ schoolId, item, version, onVersion, onStale, onClose, show }: DialogProps & { show: boolean }) {
  const toast = useToast();
  const [setVisibility, { isLoading }] = useSetCalendarEntryVisibilityMutation();
  const [scope, setScope] = useState<CalendarScope>('this');
  const [formError, setFormError] = useState<string | null>(null);
  const requestId = useRef(id('req'));
  const { preview, failed } = usePreview(schoolId, { entryId: item.entryId ?? '', action: 'hide' });

  const submit = async () => {
    setFormError(null);
    try {
      const r = await setVisibility({
        schoolId,
        entryId: item.entryId ?? '',
        body: { show, ...(item.series ? { scope, version } : { version }), clientRequestId: requestId.current },
      }).unwrap();
      onVersion(r.item.version);
      toast(r.message);
      onClose();
    } catch (e) {
      if (isApiError(e)) requestId.current = id('req');
      setFormError(errorMessage(e));
      if (errorCode(e) === 'ENTRY_CHANGED') onStale();
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={show ? 'Show this entry to parents?' : 'Hide this entry from parents?'}
      description={show ? 'Parents of the classes it applies to can see it. Nobody is messaged.' : 'Hiding does not tell parents. To tell them it is off, cancel it instead.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            {show ? 'Not now' : 'Keep it shown'}
          </Button>
          <Button variant={show ? 'primary' : 'danger'} loading={isLoading} onClick={() => void submit()}>
            {show ? 'Show to parents' : 'Hide'}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {!show && <PreviewLine preview={preview} error={failed} />}
        {item.series && <ScopeChoice scope={scope} onScope={setScope} disabled={isLoading} />}
      </div>
    </Modal>
  );
}

/** Delete an own entry that was never shown to parents. */
export function CalendarDeleteDialog({ schoolId, item, onClose, onDeleted }: Pick<DialogProps, 'schoolId' | 'item' | 'onClose'> & { onDeleted: () => void }) {
  const toast = useToast();
  const [remove, { isLoading }] = useDeleteCalendarEntryMutation();
  const [scope, setScope] = useState<CalendarScope>('this');
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    try {
      const r = await remove({ schoolId, entryId: item.entryId ?? '', ...(item.series ? { scope } : {}) }).unwrap();
      toast(r.message);
      onDeleted();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Delete this entry? It cannot be undone."
      description={`${item.title} is removed from the calendar.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep it
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Delete
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {item.series && <ScopeChoice scope={scope} onScope={setScope} disabled={isLoading} />}
      </div>
    </Modal>
  );
}

/** Closing the drawer with unsaved changes. */
export function CalendarDiscardDialog({ onStay, onDiscard }: { onStay: () => void; onDiscard: () => void }) {
  return (
    <Modal
      open
      onClose={onStay}
      title="Discard your changes?"
      description="What you changed in this entry is not saved."
      footer={
        <>
          <Button variant="secondary" onClick={onStay}>
            Keep editing
          </Button>
          <Button variant="danger" onClick={onDiscard}>
            Discard
          </Button>
        </>
      }
    />
  );
}
