import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { StaffDocumentInput } from '@/api/dto/staff';
import { useAddStaffDocumentMutation } from '@/api/endpoints/staff';
import { Alert, Button, Drawer, FileField, Form, Select, TextField, useToast } from '@/components/ui';
import { DOCUMENT_ACCEPT, DOCUMENT_TYPE_LABELS, DOCUMENT_TYPES, fileOk, type StaffDocumentType } from '@/domain/staff';
import { staffDocumentSchema } from '@/lib/validationStaff';
import styles from '../staff.module.css';

const FORM_ID = 'staff-document-form';

type Errors = Partial<Record<'type' | 'fileName' | 'issuedOn' | 'validUntil' | 'remarks', string>>;

interface DocumentDrawerProps {
  schoolId: string;
  staffId: string;
  staffName: string;
  /** Start on this type, for example Police verification when it is missing. */
  type?: StaffDocumentType;
  onClose: () => void;
}

/** Flow 5, screen 9: Add one document (ID proof, qualification, police verification or other). Police verification needs both dates. */
export function DocumentDrawer({ schoolId, staffId, staffName, type: initialType, onClose }: DocumentDrawerProps) {
  const toast = useToast();
  const [add, { isLoading }] = useAddStaffDocumentMutation();
  const [type, setType] = useState<StaffDocumentType | ''>(initialType ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [issuedOn, setIssuedOn] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const police = type === 'police';

  const onFile = (next: File | null) => {
    const problem = next ? fileOk(next.name, next.size) : null;
    setErrors((e) => ({ ...e, fileName: problem ?? undefined }));
    setFile(problem ? null : next);
  };

  const onSubmit = async () => {
    setFormError(null);
    const body = { type: type as StaffDocumentType, fileName: file?.name ?? '', size: file?.size ?? 0, issuedOn, validUntil, remarks };
    const parsed = staffDocumentSchema.safeParse(body);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]) as keyof Errors;
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    const input: StaffDocumentInput = { ...body, issuedOn: issuedOn || undefined, validUntil: validUntil || undefined, remarks: remarks || undefined };
    try {
      await add({ schoolId, staffId, body: input }).unwrap();
      toast(`${DOCUMENT_TYPE_LABELS[input.type]} added for ${staffName}`);
      onClose();
    } catch (e) {
      const fields = isApiError(e) ? e.data.fields : undefined;
      if (fields && Object.keys(fields).length > 0) setErrors(fields);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Add document"
      subtitle={staffName}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Add document
          </Button>
        </div>
      }
    >
      <Form
        id={FORM_ID}
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Select
          label="Document type"
          required
          placeholder="Choose a type"
          value={type}
          onChange={(e) => setType(e.target.value as StaffDocumentType)}
          options={DOCUMENT_TYPES.map((t) => ({ value: t, label: DOCUMENT_TYPE_LABELS[t] }))}
          error={errors.type}
        />
        <FileField label="File" required file={file ? { name: file.name, size: file.size } : null} onFile={onFile} accept={DOCUMENT_ACCEPT} helper="PDF, JPG or PNG, up to 5 MB." error={errors.fileName} />
        <div className={styles.pair}>
          <TextField label="Issued on" type="date" required={police} value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} error={errors.issuedOn} />
          <TextField
            label="Valid until"
            type="date"
            required={police}
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            helper={police ? 'We remind you 30 days before it ends.' : undefined}
            error={errors.validUntil}
          />
        </div>
        <TextField label="Remarks" value={remarks} maxLength={200} onChange={(e) => setRemarks(e.target.value)} error={errors.remarks} />
      </Form>
    </Drawer>
  );
}
