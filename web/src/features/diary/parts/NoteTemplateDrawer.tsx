import { useRef, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { NoteCategory } from '@/api/dto/diary';
import type { NoteLanguage, NoteTemplateDto } from '@/api/dto/diaryNotes';
import { useCreateNoteTemplateMutation, useEditNoteTemplateMutation } from '@/api/endpoints/diaryNotes';
import { Alert, Button, Drawer, Form, Select, Switch, TextArea, useToast } from '@/components/ui';
import { id as newId } from '@/lib/ids';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../noteExtras.module.css';
import { checkTemplateText } from './noteExtraHelpers';
import { CATEGORY_LABEL, LANG_ATTR, LANGUAGE_LABEL, NOTE_CATEGORIES } from './noteHelpers';

interface Props {
  schoolId: string;
  /** Null to add a new template. */
  template: NoteTemplateDto | null;
  min: number;
  max: number;
  onClose: () => void;
}

const LANGUAGES: readonly NoteLanguage[] = ['en', 'gu', 'hi'];

/** Add or edit one note template (b15). The same limits are checked on the device and by the server. */
export function NoteTemplateDrawer({ schoolId, template, min, max, onClose }: Props) {
  const toast = useToast();
  const [create, creating] = useCreateNoteTemplateMutation();
  const [edit, editing] = useEditNoteTemplateMutation();
  const saving = creating.isLoading || editing.isLoading;
  const [category, setCategory] = useState<NoteCategory>(template?.category ?? 'appreciation');
  const [language, setLanguage] = useState<NoteLanguage>(template?.language ?? 'en');
  const [text, setText] = useState(template?.text ?? '');
  const [active, setActive] = useState(template?.active ?? true);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const requestId = useRef(newId('tpl'));

  const submit = async () => {
    setFormError(null);
    const bad = checkTemplateText(text, min, max);
    if (bad) {
      setErrors({ text: bad });
      focusFirstError();
      return;
    }
    setErrors({});
    const body = { category, language, text: text.trim(), active };
    try {
      if (template) await edit({ schoolId, templateId: template.id, body }).unwrap();
      else await create({ schoolId, body: { ...body, clientRequestId: requestId.current } }).unwrap();
      toast(template ? 'Template saved' : 'Template added');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={saving}
      title={template ? 'Edit template' : 'Add template'}
      subtitle="Teachers can change the words when they use it."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="note-template-form" loading={saving}>
            {template ? 'Save template' : 'Add template'}
          </Button>
        </div>
      }
    >
      <Form
        id="note-template-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Select label="Category" required value={category} onChange={(e) => setCategory(e.target.value as NoteCategory)} error={errors.category} options={NOTE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
          <Select label="Language" required value={language} onChange={(e) => setLanguage(e.target.value as NoteLanguage)} error={errors.language} options={LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_LABEL[l] }))} />
          <TextArea
            label="Template text"
            required
            rows={5}
            lang={LANG_ATTR[language]}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setErrors((cur) => ({ ...cur, text: '' }));
            }}
            error={errors.text || undefined}
            helper={`${min} to ${max} characters. Write {n} where the child's first name should go. ${text.trim().length} of ${max} used.`}
          />
          <Switch label="Active" checked={active} onChange={(e) => setActive(e.target.checked)} helper={active ? 'Teachers see this template when they write a note.' : 'Teachers do not see this template. You can switch it on again later.'} />
        </div>
      </Form>
    </Drawer>
  );
}
