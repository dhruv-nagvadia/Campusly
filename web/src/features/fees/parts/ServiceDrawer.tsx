import { Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ServiceDto, ServiceInput, ServicesDto } from '@/api/dto/services';
import { useCreateServiceMutation, useUpdateServiceMutation } from '@/api/endpoints/services';
import { Alert, Button, Drawer, IconButton, Select, Switch, TextArea, TextField, useToast } from '@/components/ui';
import { toPaise, toRupees } from '@/domain/fees';
import {
  FEES_FIXED,
  HEAD_LOCKED,
  OPTION_IN_USE,
  OPTIONS_MAX,
  OPTION_LABEL_MAX,
  serviceProblems,
  SERVICE_DESCRIPTION_MAX,
  SERVICE_NAME_MAX,
} from '@/domain/services';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';
import { BILLING_LABEL } from './serviceBits';

interface Props {
  schoolId: string;
  /** The service being edited, or null to add one. */
  service: ServiceDto | null;
  lookups: Pick<ServicesDto, 'departments' | 'feeHeads'>;
  onClose: () => void;
}

interface Row {
  key: number;
  id?: string;
  label: string;
  /** Rupees as typed. */
  fee: string;
  billed: boolean;
  enrolled: number;
}

/** Screen 23: define a service once for the school: who runs it, where the money goes, and the options with their fees. */
export function ServiceDrawer({ schoolId, service, lookups, onClose }: Props) {
  const toast = useToast();
  const [create, creating] = useCreateServiceMutation();
  const [update, updating] = useUpdateServiceMutation();
  const busy = creating.isLoading || updating.isLoading;
  const next = useRef(100);
  const [name, setName] = useState(service?.name ?? '');
  const [description, setDescription] = useState(service?.description ?? '');
  const [departmentId, setDepartmentId] = useState(service?.departmentId ?? '');
  const [headId, setHeadId] = useState(service?.feeHeadId ?? '');
  const [boarding, setBoarding] = useState(service?.boarding ?? false);
  const [rows, setRows] = useState<Row[]>(
    service ? service.options.map((o, n) => ({ key: n, id: o.id, label: o.label, fee: String(toRupees(o.fee)), billed: o.billed, enrolled: o.enrolled })) : [{ key: 0, label: '', fee: '', billed: false, enrolled: 0 }],
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const locked = !!service?.locked;
  const dept = lookups.departments.find((d) => d.id === departmentId);
  const head = lookups.feeHeads.find((h) => h.id === headId);

  const setRow = (key: number, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const submit = async () => {
    setFormError(null);
    const body: ServiceInput = {
      name: name.trim(),
      description: description.trim(),
      departmentId,
      headId,
      boarding,
      options: rows.map((r) => ({ ...(r.id ? { id: r.id } : {}), label: r.label.trim(), fee: toPaise(Number(r.fee || 0)) })),
    };
    const problems: FormErrors = serviceProblems(body);
    if (!departmentId) problems.departmentId = 'Pick a department';
    if (!headId) problems.headId = 'Pick a fee head';
    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      if (service) await update({ schoolId, serviceId: service.id, body }).unwrap();
      else await create({ schoolId, body }).unwrap();
      toast('Service saved');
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
      locked={busy}
      title={service ? 'Edit service' : 'Add service'}
      subtitle={service ? service.name : 'Something a family can choose, such as transport or lunch.'}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Save
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Name" required maxLength={SERVICE_NAME_MAX + 10} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} helper="For example, School transport" />
        <TextArea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} helper={`Optional, up to ${SERVICE_DESCRIPTION_MAX} characters`} />
        <Select
          label="Department"
          required
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          disabled={locked}
          placeholder="Pick a department"
          error={errors.departmentId}
          helper={locked ? HEAD_LOCKED : departmentId ? (dept?.headName ? `Head: ${dept.headName}` : 'No head set. Set one in Staff so they get a message for every change.') : undefined}
          options={lookups.departments.map((d) => ({ value: d.id, label: d.name }))}
        />
        <Select
          label="Fee head"
          required
          value={headId}
          onChange={(e) => setHeadId(e.target.value)}
          disabled={locked}
          placeholder="Pick a fee head"
          error={errors.headId}
          helper={locked ? HEAD_LOCKED : head ? `Paid into ${head.accountName}` : 'Heads of type Optional service'}
          options={lookups.feeHeads.map((h) => ({ value: h.id, label: h.name }))}
        />
        <TextField label="Billing" value={head ? BILLING_LABEL[head.billing] : '-'} readOnly disabled helper={head ? (head.billing === 'monthly' ? 'The fee is charged for each month used. It comes from the fee head.' : 'The fee is charged once. It comes from the fee head.') : 'It comes from the fee head.'} />
        <Switch label="Makes the child a boarder" checked={boarding} disabled={locked} onChange={(e) => setBoarding(e.target.checked)} helper={locked ? HEAD_LOCKED : 'While enrolled, the child pays the Boarder amounts of the fee structure.'} />

        <fieldset className={styles.checkRow} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={styles.sectionTitle}>Options</legend>
          {errors.options && (
            <p role="alert" style={{ margin: 0, color: 'var(--color-danger-text)', fontSize: 'var(--font-size-sm)' }}>
              {errors.options}
            </p>
          )}
          {rows.map((r, n) => (
            <div key={r.key} className={styles.optionRow}>
              <TextField label={`Option ${n + 1} label`} required maxLength={OPTION_LABEL_MAX + 10} value={r.label} onChange={(e) => setRow(r.key, { label: e.target.value })} error={errors[`options.${n}.label`]} helper={n === 0 ? 'For example, Zone A' : undefined} />
              <TextField
                label={`Option ${n + 1} fee`}
                required
                inputMode="numeric"
                prefixNode="₹"
                value={r.fee}
                disabled={r.billed}
                onChange={(e) => setRow(r.key, { fee: e.target.value.replace(/[^\d]/g, '') })}
                error={errors[`options.${n}.fee`]}
                helper={r.billed ? FEES_FIXED : service?.billing === 'monthly' || head?.billing === 'monthly' ? 'Rupees per month' : 'Rupees, once'}
              />
              <IconButton
                label={`Remove option ${n + 1}`}
                icon={<Trash2 size={18} />}
                size="sm"
                disabled={rows.length === 1 || r.enrolled > 0 || r.billed}
                title={r.enrolled > 0 || r.billed ? OPTION_IN_USE : undefined}
                onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}
              />
            </div>
          ))}
          <div>
            <Button
              size="sm"
              variant="secondary"
              iconLeft={<Plus size={16} />}
              disabled={rows.length >= OPTIONS_MAX}
              onClick={() => {
                next.current += 1;
                setRows((all) => [...all, { key: next.current, label: '', fee: '', billed: false, enrolled: 0 }]);
              }}
            >
              Add option
            </Button>
          </div>
        </fieldset>
      </div>
    </Drawer>
  );
}
