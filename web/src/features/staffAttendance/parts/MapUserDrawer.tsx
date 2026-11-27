import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { DeviceDto, DeviceUserDto, UnmappedDto } from '@/api/dto/staffAttendance';
import { useMapDeviceUserMutation } from '@/api/endpoints/staffAttendance';
import { Alert, Button, Drawer, Select, TextField, useToast } from '@/components/ui';
import { mapDeviceUserSchema } from '@/lib/validationStaffAtt';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../devices.module.css';

interface Props {
  schoolId: string;
  devices: DeviceDto[];
  users: DeviceUserDto[];
  staffOptions: { id: string; name: string; code: string }[];
  /** Opened from an unmapped row: the device and the device user ID are fixed. */
  preset: UnmappedDto | null;
  onClose: () => void;
}

const KEYS = ['deviceUserId', 'staffId'] as const;

/** Flow 13d, screen D8: say which staff member a device user ID is. From an unmapped row the waiting punches then belong to that person. */
export function MapUserDrawer({ schoolId, devices, users, staffOptions, preset, onClose }: Props) {
  const toast = useToast();
  const [map, { isLoading: saving }] = useMapDeviceUserMutation();
  const [deviceId, setDeviceId] = useState(preset?.deviceId ?? devices[0]?.id ?? '');
  const [userId, setUserId] = useState(preset?.deviceUserId ?? '');
  const [staffId, setStaffId] = useState('');
  const [find, setFind] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const clear = (...keys: string[]) => {
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));
    setFormError(null);
  };

  const taken = new Set(users.filter((u) => u.deviceId === deviceId).map((u) => u.staffId));
  const q = find.trim().toLowerCase();
  const options = staffOptions
    .filter((p) => p.id === staffId || q === '' || `${p.name} ${p.code}`.toLowerCase().includes(q))
    .map((p) => (taken.has(p.id) ? { value: p.id, label: `${p.name} (${p.code}) - already has an ID on this device`, disabled: true } : { value: p.id, label: `${p.name} (${p.code})` }));

  const send = async () => {
    setFormError(null);
    const e: FormErrors = {};
    if (!deviceId) e.deviceId = 'Required';
    const parsed = mapDeviceUserSchema.safeParse({ deviceUserId: userId, staffId });
    if (!parsed.success) Object.assign(e, zodErrors(parsed.error.issues));
    setErrors(e);
    if (Object.keys(e).length > 0 || !parsed.success) {
      focusFirstError();
      return;
    }
    try {
      await map({ schoolId, deviceId, body: parsed.data }).unwrap();
      toast('Mapped. Their days are recalculated.');
      onClose();
    } catch (err) {
      const fields = serverFields(err);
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
      } else setFormError(errorMessage(err));
    }
  };

  const fixed = 'Fixed: these punches came from this ID.';
  return (
    <Drawer
      open
      onClose={onClose}
      locked={saving}
      title="Map a user"
      subtitle="Say which staff member a device user ID is."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void send()}>
            Save mapping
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
        {preset && (
          <Alert tone="info">
            {`The ${preset.punches} ${preset.punches === 1 ? 'punch' : 'punches'} from this ID then belong to the person you choose, and their days are recalculated.`}
          </Alert>
        )}
        <Select
          label="Device"
          required
          value={deviceId}
          onChange={(e) => {
            setDeviceId(e.target.value);
            setStaffId('');
            clear('deviceId', 'staffId');
          }}
          disabled={saving || preset !== null}
          error={errors.deviceId}
          options={devices.map((d) => ({ value: d.id, label: d.name }))}
          {...(preset ? { helper: fixed } : {})}
        />
        <TextField
          label="Device user ID"
          required
          autoComplete="off"
          value={userId}
          onChange={(e) => {
            setUserId(e.target.value);
            clear('deviceUserId');
          }}
          disabled={saving || preset !== null}
          error={errors.deviceUserId}
          helper={preset ? fixed : 'The number the device shows for this person, up to 20 characters.'}
        />
        <TextField
          label="Search people"
          type="search"
          autoComplete="off"
          value={find}
          onChange={(e) => setFind(e.target.value)}
          disabled={saving}
          placeholder="Name or staff code"
        />
        <Select
          label="Person"
          required
          value={staffId}
          placeholder={options.length === 0 ? 'No one matches this search' : 'Choose a person'}
          onChange={(e) => {
            setStaffId(e.target.value);
            clear('staffId');
          }}
          disabled={saving}
          error={errors.staffId}
          options={options}
        />
      </form>
    </Drawer>
  );
}
