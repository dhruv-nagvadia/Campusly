import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import type { BellListDto, BellScheduleDto } from '@/api/dto/timetable';
import { errorMessage } from '@/api/dto/common';
import { useCreateBellScheduleMutation, useEditBellScheduleMutation } from '@/api/endpoints/timetable';
import { Alert, Button, Checkbox, Drawer, Form, IconButton, Select, TextField, useToast } from '@/components/ui';
import {
  APPLIES_TO_LABELS,
  fromMinutes,
  isTime,
  MAX_TEACHING_SLOTS,
  SCHEDULE_NAME_MAX,
  scheduleProblems,
  SLOT_NAME_MAX,
  SLOT_TYPE_LABELS,
  SLOT_TYPES,
  toMinutes,
  TT_DAYS,
  TT_DAY_LABELS,
  WEEKDAYS_MON_FRI,
  type AppliesTo,
  type SlotType,
  type TtDay,
} from '@/domain/timetable';
import { applyFieldErrors } from '@/lib/forms';
import styles from '../timetable.module.css';

const FORM_ID = 'bell-form';

interface FormValues {
  name: string;
  appliesTo: AppliesTo;
  days: TtDay[];
  validFrom: string;
  validUntil: string;
  slots: { type: SlotType; name: string; start: string; end: string }[];
}

const PERIOD_MINUTES = 40;

/** A new row starts where the last one ended. */
function nextSlot(last: { end: string } | undefined, type: SlotType): FormValues['slots'][number] {
  const start = last && isTime(last.end) ? last.end : '08:00';
  const length = type === 'period' ? PERIOD_MINUTES : type === 'assembly' ? 15 : 20;
  return { type, name: type === 'break' ? 'Break' : type === 'lunch' ? 'Lunch' : '', start, end: fromMinutes(Math.min(23 * 60 + 59, toMinutes(start) + length)) };
}

/** Flow 7, screen 8: Add or change a bell schedule: the classes, days and dates it covers and the day's periods, breaks and assembly. */
export function BellDrawer({ schoolId, list, schedule, onClose }: { schoolId: string; list: BellListDto; schedule?: BellScheduleDto; onClose: () => void }) {
  const toast = useToast();
  const [create, creating] = useCreateBellScheduleMutation();
  const [edit, editing] = useEditBellScheduleMutation();
  const busy = creating.isLoading || editing.isLoading;
  const [formError, setFormError] = useState<string | null>(null);
  const appliesOptions = (['primary', 'upper', 'all'] as const).filter((a) => a === 'all' || (a === 'primary' ? list.hasPrimary : list.hasUpper) || schedule?.appliesTo === a);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      name: schedule?.name ?? '',
      appliesTo: schedule?.appliesTo ?? appliesOptions[0] ?? 'all',
      days: schedule?.days ?? [...WEEKDAYS_MON_FRI],
      validFrom: schedule?.validFrom ?? list.yearStart,
      validUntil: schedule?.validUntil ?? '',
      slots: schedule ? schedule.slots.map((s) => ({ type: s.type, name: s.name, start: s.start, end: s.end })) : [nextSlot(undefined, 'period')],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'slots' });
  const days = watch('days');
  const slots = watch('slots');
  const teaching = slots.filter((s) => s.type === 'period' || s.type === 'zero' || s.type === 'extra').length;
  const isNew = !schedule;

  const toggleDay = (day: TtDay, on: boolean) => setValue('days', TT_DAYS.filter((d) => (d === day ? on : days.includes(d))), { shouldDirty: true });

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    const body = { name: v.name.trim(), appliesTo: v.appliesTo, days: v.days, validFrom: v.validFrom, validUntil: v.validUntil || null, slots: v.slots.map((s) => ({ ...s, name: s.name.trim() })) };
    const problems = scheduleProblems(body, { name: list.year.name, start: list.yearStart, end: list.yearEnd });
    const keys = Object.keys(problems);
    if (keys.length > 0) {
      for (const [k, message] of Object.entries(problems)) setError(k as keyof FormValues, { type: 'validation', message });
      return;
    }
    try {
      if (schedule) await edit({ schoolId, yearId: list.year.id, bellId: schedule.id, body }).unwrap();
      else await create({ schoolId, yearId: list.year.id, body }).unwrap();
      toast(schedule ? `${body.name} saved` : `${body.name} added`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, setError)) setFormError(errorMessage(e));
    }
  });

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      size="lg"
      title={isNew ? 'Add bell schedule' : `Edit ${schedule.name}`}
      subtitle={`${list.schoolName} · ${list.year.name}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {isNew ? 'Add schedule' : 'Save'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={(e) => void submit(e)}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField {...register('name')} label="Schedule name" required maxLength={SCHEDULE_NAME_MAX} error={errors.name?.message} helper="For example Primary, Winter or Saturday." />
        <Select {...register('appliesTo')} label="Classes" required options={appliesOptions.map((a) => ({ value: a, label: APPLIES_TO_LABELS[a] }))} error={errors.appliesTo?.message} />
        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldsetTitle}>Days</legend>
          <div className={styles.checkGrid}>
            {TT_DAYS.map((d) => (
              <Checkbox key={d} label={TT_DAY_LABELS[d]} checked={days.includes(d)} onChange={(e) => toggleDay(d, e.target.checked)} />
            ))}
          </div>
          {errors.days?.message && <Alert tone="danger">{errors.days.message}</Alert>}
        </fieldset>
        <div className={styles.pair}>
          <TextField {...register('validFrom')} label="Valid from" type="date" required min={list.yearStart} max={list.yearEnd} error={errors.validFrom?.message} />
          <TextField {...register('validUntil')} label="Valid until" type="date" min={list.yearStart} max={list.yearEnd} error={errors.validUntil?.message} helper="Leave empty if it runs to the end of the year. Use dates for a summer or winter timetable." />
        </div>

        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldsetTitle}>
            Periods, breaks and assembly · {teaching} teaching {teaching === 1 ? 'slot' : 'slots'} (up to {MAX_TEACHING_SLOTS})
          </legend>
          {errors.slots?.message && <Alert tone="danger">{errors.slots.message}</Alert>}
          {errors.slots?.root?.message && <Alert tone="danger">{errors.slots.root.message}</Alert>}
          {fields.map((f, i) => (
            <div key={f.id} className={styles.slotEditor}>
              <Select
                {...register(`slots.${i}.type` as const)}
                label="Type"
                options={SLOT_TYPES.map((t) => ({ value: t, label: SLOT_TYPE_LABELS[t] }))}
              />
              <TextField {...register(`slots.${i}.name` as const)} label="Name" maxLength={SLOT_NAME_MAX} error={errors.slots?.[i]?.name?.message} helper={slots[i]?.type === 'period' ? 'Periods are named P1, P2 ...' : undefined} />
              <TextField {...register(`slots.${i}.start` as const)} label="Starts" type="time" required error={errors.slots?.[i]?.start?.message} />
              <TextField {...register(`slots.${i}.end` as const)} label="Ends" type="time" required error={errors.slots?.[i]?.end?.message} />
              <div className={styles.slotEditorActions}>
                <IconButton label={`Remove row ${i + 1}`} icon={<Trash2 size={16} />} size="sm" onClick={() => remove(i)} disabled={fields.length === 1} />
              </div>
            </div>
          ))}
          <div className={styles.inline}>
            <Button variant="secondary" size="sm" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => append(nextSlot(slots[slots.length - 1], 'period'))}>
              Add period
            </Button>
            <Button variant="secondary" size="sm" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => append(nextSlot(slots[slots.length - 1], 'break'))}>
              Add break
            </Button>
            <Button variant="secondary" size="sm" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => append(nextSlot(slots[slots.length - 1], 'lunch'))}>
              Add lunch
            </Button>
          </div>
        </fieldset>
      </Form>
    </Drawer>
  );
}
