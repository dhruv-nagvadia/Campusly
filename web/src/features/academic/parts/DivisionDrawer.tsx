import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { ClassDto, ClassesDto, DivisionDto, DivisionInput } from '@/api/dto/academic';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useAddDivisionMutation, useEditDivisionMutation } from '@/api/endpoints/academic';
import { Alert, Button, Drawer, Form, Select, TextField, useToast } from '@/components/ui';
import { DIVISION_NAME_MAX } from '@/domain/academic';
import { streamsOf } from '@/domain/boardPack';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { divisionSchema } from '@/lib/validationAcademic';
import styles from '../academic.module.css';

const FORM_ID = 'division-form';

interface FormValues {
  name: string;
  capacity: number;
  roomId: string;
  stream: string;
}

interface DivisionDrawerProps {
  data: ClassesDto;
  cls: ClassDto;
  /** The division being changed, or undefined to add one. */
  division?: DivisionDto;
  onClose: () => void;
  onOverride?: (division: DivisionDto) => void;
  onDelete?: (division: DivisionDto) => void;
}

/** Flow 6, screen 10: Add or change a division: name, capacity, home room, and the stream in Classes 11 and 12. */
export function DivisionDrawer({ data, cls, division, onClose, onOverride, onDelete }: DivisionDrawerProps) {
  const toast = useToast();
  const [add, adding] = useAddDivisionMutation();
  const [edit, editing] = useEditDivisionMutation();
  const busy = adding.isLoading || editing.isLoading;
  const [formError, setFormError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const isNew = !division;
  const defaultCapacity = cls.activity ? data.defaults.prePrimary : data.defaults.capacity;
  const streams = streamsOf(cls.board);

  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => divisionSchema.safeParse(toInput(v))),
    defaultValues: { name: division?.name ?? '', capacity: division?.capacity ?? defaultCapacity, roomId: division?.roomId ?? '', stream: division?.stream ?? '' },
  });

  const run = async (v: FormValues, confirmed = false) => {
    setFormError(null);
    const body: DivisionInput = { ...toInput(v), ...(confirmed ? { confirmed: true } : {}) };
    try {
      if (division) await edit({ schoolId: data.schoolId, divisionId: division.id, body }).unwrap();
      else await add({ schoolId: data.schoolId, classId: cls.id, body }).unwrap();
      toast(division ? `Division ${v.name.trim()} saved` : `Division ${v.name.trim()} added`);
      onClose();
    } catch (e) {
      if (errorCode(e) === 'CONFIRM_CAPACITY') setConfirm(errorMessage(e));
      else if (!applyFieldErrors<FormValues>(e, setError)) setFormError(errorMessage(e));
    }
  };

  const submit = handleSubmit((v) => run(v));
  const rooms = data.rooms.map((r) => ({
    value: r.id,
    label: `${r.name} (${r.capacity})${r.usedBy && r.id !== division?.roomId ? ` · used by ${r.usedBy}` : ''}`,
    disabled: !!r.usedBy && r.id !== division?.roomId,
  }));

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={isNew ? `Add division to ${cls.name}` : `Edit ${division.label}`}
      subtitle={`${data.schoolName} · ${data.year?.name ?? ''}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy && !confirm}>
            {isNew ? 'Add division' : 'Save'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={(e) => void submit(e)}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {confirm && (
          <Alert tone="warning">
            <div className={styles.stack}>
              <span>{confirm}</span>
              <span className={styles.inline}>
                <Button size="sm" variant="secondary" loading={busy} onClick={() => void run(getValues(), true)}>
                  Continue anyway
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(null)} disabled={busy}>
                  Change the capacity
                </Button>
              </span>
            </div>
          </Alert>
        )}
        <div className={styles.pair}>
          <TextField {...register('name')} label="Division name" required maxLength={DIVISION_NAME_MAX} helper="A, B, C or any name." error={errors.name?.message} />
          <TextField {...register('capacity', { valueAsNumber: true })} label="Capacity" required inputMode="numeric" helper={division ? `${division.enrolled} students placed` : undefined} error={errors.capacity?.message} />
        </div>
        {isNew && cls.hasStreams && (
          <Select {...register('stream')} label="Stream" required placeholder="Choose the stream" options={streams.map((s) => ({ value: s.key, label: s.label }))} error={errors.stream?.message} />
        )}
        {!isNew && cls.hasStreams && division.streamLabel && <p className={styles.muted}>Stream: {division.streamLabel}</p>}
        <Select
          {...register('roomId')}
          label="Home room"
          options={[{ value: '', label: data.rooms.length === 0 ? 'No classrooms yet' : 'No room chosen' }, ...rooms]}
          helper={data.rooms.length === 0 ? 'Add classrooms in Rooms first.' : 'Optional. Each classroom is the home of one division.'}
          error={errors.roomId?.message}
        />
        {!isNew && (
          <div className={styles.formSection}>
            <h3 className={styles.formTitle}>More</h3>
            <span className={styles.inline}>
              {onOverride && (
                <Button variant="secondary" onClick={() => onOverride(division)}>
                  {division.hasOverride ? 'Own periods (set)' : 'Own periods'}
                </Button>
              )}
              {onDelete && (
                <Button variant="secondary" onClick={() => onDelete(division)}>
                  Delete division
                </Button>
              )}
            </span>
          </div>
        )}
      </Form>
    </Drawer>
  );
}

function toInput(v: FormValues): DivisionInput {
  return { name: v.name, capacity: v.capacity, ...(v.roomId ? { roomId: v.roomId } : {}), ...(v.stream ? { stream: v.stream } : {}) };
}
