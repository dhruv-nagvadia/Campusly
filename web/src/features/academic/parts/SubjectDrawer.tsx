import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { SubjectDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useAddSubjectMutation, useEditSubjectMutation } from '@/api/endpoints/academic';
import { Alert, Button, Drawer, Form, Select, Switch, TextField, useToast } from '@/components/ui';
import { BOARD_CODE_MAX, SUBJECT_NAME_MAX, SUBJECT_TYPE_LABELS, SUBJECT_TYPES, type SubjectType } from '@/domain/boardPack';
import { resolverFor } from '@/features/schools/resolver';
import { applyFieldErrors } from '@/lib/forms';
import { subjectSchema } from '@/lib/validationAcademic';
import styles from '../academic.module.css';

const FORM_ID = 'subject-form';

interface FormValues {
  name: string;
  nameGu: string;
  code: string;
  boardCode: string;
  type: SubjectType;
  active: boolean;
}

interface SubjectDrawerProps {
  schoolId: string;
  schoolName: string;
  /** The subject being changed, or undefined to add one. */
  subject?: SubjectDto;
  onClose: () => void;
}

/** Flow 6, screen 13: Add or change a subject of the school. The code cannot change once a class uses the subject. */
export function SubjectDrawer({ schoolId, schoolName, subject, onClose }: SubjectDrawerProps) {
  const toast = useToast();
  const [add, adding] = useAddSubjectMutation();
  const [edit, editing] = useEditSubjectMutation();
  const busy = adding.isLoading || editing.isLoading;
  const [formError, setFormError] = useState<string | null>(null);
  const isNew = !subject;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    // A disabled code field gives no value, so the saved code stands in for it.
    resolver: resolverFor<FormValues>((v) => subjectSchema.safeParse({ ...v, code: v.code || subject?.code || '' })),
    defaultValues: { name: subject?.name ?? '', nameGu: subject?.nameGu ?? '', code: subject?.code ?? '', boardCode: subject?.boardCode ?? '', type: subject?.type ?? 'scholastic', active: subject?.active ?? true },
  });

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    const body = { name: v.name, nameGu: v.nameGu || undefined, code: v.code || subject?.code || '', boardCode: v.boardCode, type: v.type, active: v.active };
    try {
      if (subject) await edit({ schoolId, subjectId: subject.id, body }).unwrap();
      else await add({ schoolId, body }).unwrap();
      toast(subject ? `${v.name.trim()} saved` : `${v.name.trim()} added`);
      onClose();
    } catch (e) {
      if (!applyFieldErrors<FormValues>(e, setError)) setFormError(errorMessage(e));
    }
  });

  const codeLocked = !!subject?.inUse;

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={isNew ? 'Add subject' : `Edit ${subject.name}`}
      subtitle={schoolName}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {isNew ? 'Add subject' : 'Save'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={(e) => void submit(e)}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField {...register('name')} label="Subject name" required maxLength={SUBJECT_NAME_MAX} error={errors.name?.message} />
        <TextField {...register('nameGu')} label="Name in Gujarati" maxLength={SUBJECT_NAME_MAX} helper="Optional. Used on Gujarati report cards." error={errors.nameGu?.message} />
        <div className={styles.pair}>
          <TextField
            {...register('code')}
            label="Short code"
            required
            maxLength={4}
            disabled={codeLocked}
            helper={codeLocked ? 'A class uses this subject, so the code cannot change.' : '2 to 4 letters, such as MAT.'}
            error={errors.code?.message}
          />
          <TextField {...register('boardCode')} label="Board code" maxLength={BOARD_CODE_MAX} helper="CBSE or GSEB subject code, if any." error={errors.boardCode?.message} />
        </div>
        <Select {...register('type')} label="Type" required options={SUBJECT_TYPES.map((t) => ({ value: t, label: SUBJECT_TYPE_LABELS[t] }))} error={errors.type?.message} />
        <Switch {...register('active')} label="Active" helper="An inactive subject cannot be added to classes. Classes that have it keep it." />
      </Form>
    </Drawer>
  );
}
