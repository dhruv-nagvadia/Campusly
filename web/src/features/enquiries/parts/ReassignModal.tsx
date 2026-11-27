import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { OwnerOptionDto } from '@/api/dto/enquiries';
import { useReassignEnquiriesMutation } from '@/api/endpoints/enquiries';
import { Alert, Button, Form, Modal, Select, useToast } from '@/components/ui';
import styles from '../enquiries.module.css';

const FORM_ID = 'reassign-form';

interface ReassignModalProps {
  schoolId: string;
  enquiryIds: string[];
  owners: OwnerOptionDto[];
  onDone: () => void;
  onClose: () => void;
}

/** Flow 10, screen 6: move the selected enquiries to another owner. The new owner is told. */
export function ReassignModal({ schoolId, enquiryIds, owners, onDone, onClose }: ReassignModalProps) {
  const toast = useToast();
  const [reassign, { isLoading }] = useReassignEnquiriesMutation();
  const [owner, setOwner] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    if (!owner) {
      setError('Choose who takes over');
      return;
    }
    setError(undefined);
    try {
      const result = await reassign({ schoolId, body: { enquiryIds, ownerStaffId: owner } }).unwrap();
      toast(result.message);
      onDone();
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Reassign"
      description={`${enquiryIds.length} ${enquiryIds.length === 1 ? 'enquiry' : 'enquiries'} selected. The new owner gets a notice.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Reassign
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
        <Select
          label="New owner"
          required
          placeholder="Choose a person"
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
          options={owners.map((o) => ({ value: o.staffId, label: `${o.name} (${o.roleLabel})` }))}
          error={error}
        />
      </Form>
    </Modal>
  );
}
