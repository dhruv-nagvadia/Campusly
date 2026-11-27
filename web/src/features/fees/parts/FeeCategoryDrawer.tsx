import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { FeeCategoryDto } from '@/api/dto/fees';
import { useGetFeeCategoryQuery, useSaveFeeCategoryMutation } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Checkbox, Drawer, KeyValueList, Select, useToast } from '@/components/ui';
import { PICK_STAFF } from '@/lib/validationFees';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  studentId: string;
  onClose: () => void;
}

/** Screen 20: which fee category a child belongs to, so the right amounts and concession rules apply. Fee roles only. */
export function FeeCategoryDrawer({ schoolId, studentId, onClose }: Props) {
  const { data, isLoading, error, refetch } = useGetFeeCategoryQuery({ schoolId, studentId });
  return (
    <Drawer open onClose={onClose} title="Fee category" subtitle="Visible to fee roles only. It decides which amounts apply to this child.">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <Form data={data} schoolId={schoolId} studentId={studentId} onClose={onClose} />}
      </QueryState>
    </Drawer>
  );
}

function Form({ data, schoolId, studentId, onClose }: { data: FeeCategoryDto; schoolId: string; studentId: string; onClose: () => void }) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveFeeCategoryMutation();
  const [staffWard, setStaffWard] = useState(data.staffWard);
  const [staffId, setStaffId] = useState(data.staffId ?? '');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const locked = !data.can.edit;

  const submit = async () => {
    setFormError(null);
    if (staffWard && !staffId) {
      setErrors({ staffId: PICK_STAFF });
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await save({ schoolId, studentId, body: { staffWard, ...(staffWard ? { staffId } : {}) } }).unwrap();
      toast('Fee category saved. Unpaid dues were recalculated.');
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
    <div className={styles.stack}>
      {formError && <Alert tone="danger">{formError}</Alert>}
      {locked && <Alert tone="info">Your role can read the fee category but not change it.</Alert>}
      <Checkbox label="Staff ward" checked={staffWard} disabled={locked} onChange={(e) => setStaffWard(e.target.checked)} helper="The child's parent works at one of the Trust's schools." />
      {staffWard && (
        <Select
          label="Staff member"
          required
          value={staffId}
          disabled={locked}
          placeholder="Pick the staff member"
          error={errors.staffId}
          onChange={(e) => setStaffId(e.target.value)}
          options={data.staff.map((s) => ({ value: s.id, label: s.name }))}
        />
      )}
      <KeyValueList
        items={[
          { label: 'Day scholar or boarder', value: `${data.dayScholar}. Set by the Hostel service.` },
          { label: 'New or existing', value: `${data.newOrExisting}. From the date of joining.` },
          { label: 'Management quota', value: `${data.managementQuota ? 'Yes' : 'No'}. From the admission.` },
        ]}
      />
      <p className={styles.small}>Saving recalculates unpaid items only. Paid amounts and receipts never change.</p>
      <div className={styles.footerButtons}>
        <Button variant="secondary" onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button loading={isLoading} disabled={locked} onClick={() => void submit()}>
          Save
        </Button>
      </div>
    </div>
  );
}
