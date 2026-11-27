import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { DeviceDto } from '@/api/dto/staffAttendance';
import { useCreateDeviceMutation, useUpdateDeviceMutation } from '@/api/endpoints/staffAttendance';
import { Alert, Button, Drawer, Select, TextField, useToast } from '@/components/ui';
import { deviceSchema } from '@/lib/validationStaffAtt';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../devices.module.css';

interface Props {
  schoolId: string;
  /** The device to change, or null to add one. */
  device: DeviceDto | null;
  brands: string[];
  onClose: () => void;
}

interface Draft {
  name: string;
  brand: string;
  model: string;
  serial: string;
  location: string;
  status: 'Active' | 'Off';
}

const KEYS = ['name', 'brand', 'model', 'serial', 'location', 'status'] as const;

/** Flow 13d, screen D8: add a biometric device or change one. */
export function DeviceDrawer({ schoolId, device, brands, onClose }: Props) {
  const toast = useToast();
  const [create, { isLoading: creating }] = useCreateDeviceMutation();
  const [update, { isLoading: updating }] = useUpdateDeviceMutation();
  const saving = creating || updating;

  const [draft, setDraft] = useState<Draft>(() => ({
    name: device?.name ?? '',
    brand: device?.brand ?? '',
    model: device?.model ?? '',
    serial: device?.serial ?? '',
    location: device?.location ?? '',
    status: device?.status ?? 'Active',
  }));
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const change = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
    setFormError(null);
  };

  const send = async () => {
    setFormError(null);
    const parsed = deviceSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    const body = { ...parsed.data, status: draft.status };
    try {
      if (device) await update({ schoolId, deviceId: device.id, body }).unwrap();
      else await create({ schoolId, body }).unwrap();
      toast(device ? 'Device saved' : 'Device added');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [k, v] of Object.entries(fields)) {
          if ((KEYS as readonly string[]).includes(k)) mapped[k] = v;
          else rest.push(v);
        }
        setErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={saving}
      title={device ? 'Edit device' : 'Add device'}
      subtitle={device ? device.name : 'The fingerprint or face device whose file you import.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void send()}>
            Save device
          </Button>
        </>
      }
    >
      <form
        noValidate
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Device name" required autoComplete="off" value={draft.name} onChange={(e) => change({ name: e.target.value })} disabled={saving} error={errors.name} helper="3 to 40 characters, for example Main gate." />
        <Select
          label="Brand"
          required
          value={draft.brand}
          placeholder="Choose a brand"
          onChange={(e) => change({ brand: e.target.value })}
          disabled={saving}
          error={errors.brand}
          options={brands.map((b) => ({ value: b, label: b }))}
        />
        <TextField label="Model" autoComplete="off" value={draft.model} onChange={(e) => change({ model: e.target.value })} disabled={saving} error={errors.model} helper="Optional." />
        <TextField label="Serial number" required autoComplete="off" value={draft.serial} onChange={(e) => change({ serial: e.target.value })} disabled={saving} error={errors.serial} helper="It is printed on the device. Each device has its own." />
        <TextField label="Location" autoComplete="off" value={draft.location} onChange={(e) => change({ location: e.target.value })} disabled={saving} error={errors.location} helper="Optional, for example Staff room corridor." />
        {device && (
          <Select
            label="Status"
            value={draft.status}
            onChange={(e) => change({ status: e.target.value === 'Off' ? 'Off' : 'Active' })}
            disabled={saving}
            error={errors.status}
            options={[
              { value: 'Active', label: 'Active' },
              { value: 'Off', label: 'Off' },
            ]}
            helper="An Off device cannot import files."
          />
        )}
      </form>
    </Drawer>
  );
}
