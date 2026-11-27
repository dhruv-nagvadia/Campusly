import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DepartmentDto } from '@/api/dto/staff';
import { useGetHeadOptionsQuery, useSetDepartmentHeadMutation } from '@/api/endpoints/staff';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Drawer, Form, Select, useToast } from '@/components/ui';
import styles from '../staff.module.css';

const FORM_ID = 'head-form';

interface HeadDrawerProps {
  schoolId: string;
  department: DepartmentDto;
  onClose: () => void;
}

/** Flow 5, screen 4: Set or clear the head of a department. Only its own staff, the Principal, a Vice Principal and the Administrative Officer are offered. */
export function HeadDrawer({ schoolId, department, onClose }: HeadDrawerProps) {
  const toast = useToast();
  const options = useGetHeadOptionsQuery({ schoolId, departmentId: department.id });
  const [save, { isLoading }] = useSetDepartmentHeadMutation();
  const [staffId, setStaffId] = useState(department.head?.staffId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    setFormError(null);
    try {
      await save({ schoolId, departmentId: department.id, staffId: staffId || null }).unwrap();
      const name = options.data?.find((o) => o.staffId === staffId)?.name;
      toast(name ? `${name} is now head of ${department.name}` : `${department.name} has no head now`);
      onClose();
    } catch (e) {
      const field = isApiError(e) ? e.data.fields?.staffId : undefined;
      if (field) setError(field);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title={`Head of ${department.name}`}
      subtitle="The head approves requests for this department."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading} disabled={options.isLoading || !!options.error}>
            Save
          </Button>
        </div>
      }
    >
      <QueryState loading={options.isLoading} error={options.error} retry={() => void options.refetch()} lines={3}>
        <Form
          id={FORM_ID}
          onSubmit={(e) => {
            e.preventDefault();
            void onSubmit();
          }}
        >
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Select
            label="Head"
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            options={[{ value: '', label: 'No head' }, ...(options.data ?? []).map((o) => ({ value: o.staffId, label: `${o.name} (${o.designation})` }))]}
            error={error ?? undefined}
          />
        </Form>
      </QueryState>
    </Drawer>
  );
}
