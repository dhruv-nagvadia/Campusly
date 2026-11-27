import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { RoomDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useAddRoomMutation, useEditRoomMutation } from '@/api/endpoints/academic';
import { Alert, Button, Drawer, Form, Select, Switch, TextField, useToast } from '@/components/ui';
import { defaultCanBeHome, ROOM_FLOOR_MAX, ROOM_NAME_MAX, ROOM_STATUS_LABELS, ROOM_STATUSES, ROOM_TYPE_LABELS, ROOM_TYPES, type RoomStatus, type RoomType } from '@/domain/academic';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { roomSchema } from '@/lib/validationAcademic';
import styles from '../academic.module.css';

const FORM_ID = 'room-form';

interface FormValues {
  name: string;
  type: RoomType;
  floor: string;
  capacity: number;
  canBeHome: boolean;
  status: RoomStatus;
}

interface RoomDrawerProps {
  schoolId: string;
  schoolName: string;
  /** The room being changed, or undefined to add one. */
  room?: RoomDto;
  onClose: () => void;
}

/** Flow 6, screen 15: Add or change a room. Only a classroom can be the home room of a division. */
export function RoomDrawer({ schoolId, schoolName, room, onClose }: RoomDrawerProps) {
  const toast = useToast();
  const [add, adding] = useAddRoomMutation();
  const [edit, editing] = useEditRoomMutation();
  const busy = adding.isLoading || editing.isLoading;
  const [formError, setFormError] = useState<string | null>(null);
  const isNew = !room;
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => roomSchema.safeParse(v)),
    defaultValues: { name: room?.name ?? '', type: room?.type ?? 'classroom', floor: room?.floor ?? '', capacity: room?.capacity ?? 40, canBeHome: room?.canBeHome ?? true, status: room?.status ?? 'in_use' },
  });

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    const body = { name: v.name, type: v.type, floor: v.floor, capacity: v.capacity, canBeHome: v.canBeHome, status: v.status };
    try {
      if (room) await edit({ schoolId, roomId: room.id, body }).unwrap();
      else await add({ schoolId, body }).unwrap();
      toast(room ? `${v.name.trim()} saved` : `${v.name.trim()} added`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, setError)) setFormError(errorMessage(e));
    }
  });

  const typeField = register('type');

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={isNew ? 'Add room' : `Edit ${room.name}`}
      subtitle={schoolName}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {isNew ? 'Add room' : 'Save'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={(e) => void submit(e)}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField {...register('name')} label="Room name" required maxLength={ROOM_NAME_MAX} error={errors.name?.message} />
        <Select
          {...typeField}
          onChange={(e) => {
            void typeField.onChange(e);
            if (isNew) setValue('canBeHome', defaultCanBeHome(e.target.value as RoomType));
          }}
          label="Room type"
          required
          options={ROOM_TYPES.map((t) => ({ value: t, label: ROOM_TYPE_LABELS[t] }))}
          error={errors.type?.message}
        />
        <div className={styles.pair}>
          <TextField {...register('floor')} label="Floor" maxLength={ROOM_FLOOR_MAX} error={errors.floor?.message} />
          <TextField {...register('capacity', { valueAsNumber: true })} label="Seats" required inputMode="numeric" error={errors.capacity?.message} />
        </div>
        <Switch {...register('canBeHome')} label="Can be a division's home room" helper="Usually only classrooms." />
        {errors.canBeHome?.message && <Alert tone="danger">{errors.canBeHome.message}</Alert>}
        <Select {...register('status')} label="Status" options={ROOM_STATUSES.map((s) => ({ value: s, label: ROOM_STATUS_LABELS[s] }))} error={errors.status?.message} helper="A room that is not in use cannot be given to a division." />
      </Form>
    </Drawer>
  );
}
