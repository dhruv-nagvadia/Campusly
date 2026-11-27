import { useState } from 'react';
import type { ElectiveGroupDto, ElectiveInput, StreamsDto } from '@/api/dto/academic';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useAddElectiveMutation, useEditElectiveMutation } from '@/api/endpoints/academic';
import { Alert, Button, Checkbox, Drawer, Form, Select, TextField, useToast } from '@/components/ui';
import { ELECTIVE_NAME_MAX } from '@/domain/academic';
import { electiveSchema } from '@/lib/validationAcademic';
import styles from '../academic.module.css';

const FORM_ID = 'elective-form';

interface ElectiveDrawerProps {
  data: StreamsDto;
  /** The group being changed, or undefined to add one. */
  group?: ElectiveGroupDto;
  onClose: () => void;
}

/** Flow 6, screen 12: An elective group: the subjects a student picks from, how many they pick, and the periods the group shares. */
export function ElectiveDrawer({ data, group, onClose }: ElectiveDrawerProps) {
  const toast = useToast();
  const [add, adding] = useAddElectiveMutation();
  const [edit, editing] = useEditElectiveMutation();
  const busy = adding.isLoading || editing.isLoading;
  const [name, setName] = useState(group?.name ?? '');
  const [stream, setStream] = useState(group?.stream ?? data.streams[0]?.key ?? '');
  const [chooseN, setChooseN] = useState(String(group?.chooseN ?? 1));
  const [periods, setPeriods] = useState(String(group?.periods ?? 6));
  const [subjectIds, setSubjectIds] = useState<string[]>(group?.subjects.map((s) => s.id) ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const compulsory = new Set(data.streams.find((s) => s.key === stream)?.subjects.map((s) => s.subjectId));
  const takenElsewhere = new Set(data.groups.filter((g) => g.stream === stream && g.id !== group?.id).flatMap((g) => g.subjects.map((s) => s.id)));
  const choices = data.subjects.filter((s) => !compulsory.has(s.id) && !takenElsewhere.has(s.id));

  const toggle = (id: string, on: boolean) => setSubjectIds((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)));

  const submit = async () => {
    setFormError(null);
    const input: ElectiveInput = { name, stream, chooseN: Number(chooseN), subjectIds: subjectIds.filter((id) => choices.some((c) => c.id === id)), periods: Number(periods) };
    const parsed = electiveSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? 'form')] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    try {
      if (group) await edit({ schoolId: data.schoolId, groupId: group.id, body: input }).unwrap();
      else await add({ schoolId: data.schoolId, classId: data.class.id, body: input }).unwrap();
      toast(group ? `${name.trim()} saved` : `${name.trim()} added`);
      onClose();
    } catch (e) {
      if (isApiError(e) && e.data.fields) setErrors(e.data.fields);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={group ? `Edit ${group.name}` : 'Add elective group'}
      subtitle={`${data.class.name} · ${data.year.name}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {group ? 'Save' : 'Add group'}
          </Button>
        </div>
      }
    >
      <Form
        id={FORM_ID}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Group name" required maxLength={ELECTIVE_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} helper="For example Fifth subject or Second language." error={errors.name} />
        {data.class.hasStreams && (
          <Select
            label="Stream"
            required
            value={stream}
            onChange={(e) => {
              setStream(e.target.value);
              setSubjectIds([]);
            }}
            options={data.streams.map((s) => ({ value: s.key, label: s.label }))}
            error={errors.stream}
          />
        )}
        <div className={styles.pair}>
          <TextField label="Student picks" required inputMode="numeric" value={chooseN} onChange={(e) => setChooseN(e.target.value)} helper="How many subjects of the group each student takes." error={errors.chooseN} />
          <TextField label="Periods per week" required inputMode="numeric" value={periods} onChange={(e) => setPeriods(e.target.value)} helper="Shared by the group." error={errors.periods} />
        </div>
        <fieldset className={styles.fieldset}>
          <legend className={styles.formTitle}>Subjects to pick from</legend>
          {choices.length === 0 ? (
            <p className={styles.muted}>No subject is free for this stream. Add the subject in Subjects and periods first.</p>
          ) : (
            <div className={styles.stack}>
              {choices.map((s) => (
                <Checkbox key={s.id} label={`${s.name} (${s.code})`} checked={subjectIds.includes(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} />
              ))}
            </div>
          )}
          {errors.subjectIds && <p className={styles.small}>{errors.subjectIds}</p>}
        </fieldset>
      </Form>
    </Drawer>
  );
}
