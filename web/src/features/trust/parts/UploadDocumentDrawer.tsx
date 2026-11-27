import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { DocumentDto } from '@/api/dto/trust';
import { useUploadTrustDocumentMutation } from '@/api/endpoints/trust';
import { Alert, Button, Checkbox, Drawer, FileField, Form, KeyValueList, useToast } from '@/components/ui';
import { checkDocumentFile, DOCUMENT_ACCEPT } from '@/domain/documents';
import { formatDateTime } from '@/lib/format';
import { formatFileSize } from '@/lib/format';
import { applyServerFields } from '../serverFields';
import styles from '../trust.module.css';

const FORM_ID = 'upload-document-form';

interface UploadDocumentDrawerProps {
  doc: DocumentDto;
  onClose: () => void;
}

/** Flow 3, screen 5: Upload or replace one document. The consent box must be ticked first. */
export function UploadDocumentDrawer({ doc, onClose }: UploadDocumentDrawerProps) {
  const toast = useToast();
  const [upload, { isLoading }] = useUploadTrustDocumentMutation();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const replacing = doc.versions > 0;

  const onFile = (next: File | null) => {
    setFormError(null);
    const problem = next ? checkDocumentFile(next.name, next.size) : null;
    setFileError(problem ?? undefined);
    setFile(problem ? null : next);
  };

  const onSubmit = async () => {
    setFormError(null);
    if (!file) {
      setFileError('Choose a file');
      return;
    }
    try {
      await upload({ typeKey: doc.typeKey, fileName: file.name, size: file.size, consent }).unwrap();
      toast(`${doc.label} uploaded. It is now in review.`);
      onClose();
    } catch (e) {
      const fields = applyServerFields(e);
      if (fields.file) setFileError(fields.file);
      else if (fields.consent) setConsentError(fields.consent);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title={replacing ? `Replace ${doc.label}` : `Upload ${doc.label}`}
      subtitle="PDF, JPG or PNG, up to 5 MB."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading} disabled={!consent || !file}>
            {replacing ? 'Replace document' : 'Upload document'}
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
        {doc.hint && <p className={styles.muted}>{doc.hint}</p>}
        {replacing && doc.fileName && (
          <>
            <KeyValueList
              items={[
                { label: 'Current file', value: doc.fileName },
                { label: 'Size', value: doc.size ? formatFileSize(doc.size) : '' },
                { label: 'Uploaded', value: doc.uploadedAt ? `${formatDateTime(doc.uploadedAt)} by ${doc.uploadedBy ?? ''}` : '' },
              ]}
            />
            <p className={styles.muted}>The old file is kept in History.</p>
          </>
        )}
        <FileField label={replacing ? 'New file' : 'File'} required file={file} onFile={onFile} accept={DOCUMENT_ACCEPT} error={fileError} />
        <Checkbox
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            setConsentError(undefined);
          }}
          label="Our verification team can open this file to check it. Every view is logged."
          error={consentError}
        />
      </Form>
    </Drawer>
  );
}
