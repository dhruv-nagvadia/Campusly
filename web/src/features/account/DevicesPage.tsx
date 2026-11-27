import { Laptop, LogOut, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { useGetDevicesQuery, useSignOutDeviceMutation, useSignOutOtherDevicesMutation } from '@/api/endpoints/auth';
import type { DeviceDto } from '@/api/dto/auth';
import { errorMessage } from '@/api/dto/common';
import { Alert, Badge, Button, Card, DataTable, EmptyState, Modal, PageHeader, useToast, type Column } from '@/components/ui';
import { formatRelative } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import styles from './account.module.css';

/** Flow 1, screen 11: Devices. Where the person is signed in, with sign out per device and "log out everywhere". */
export function DevicesPage() {
  useDocumentTitle('Devices');
  const toast = useToast();
  const { data, isLoading, isError, refetch } = useGetDevicesQuery();
  const [signOutDevice, { isLoading: endingOne }] = useSignOutDeviceMutation();
  const [signOutOthers, { isLoading: endingAll }] = useSignOutOtherDevicesMutation();
  const [target, setTarget] = useState<DeviceDto | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const devices = data ?? [];
  const others = devices.filter((d) => !d.current);

  const endOne = async () => {
    if (!target) return;
    setError(null);
    try {
      await signOutDevice(target.id).unwrap();
      toast(`${target.name} was signed out`);
      setTarget(null);
    } catch (e) {
      setError(errorMessage(e));
      setTarget(null);
    }
  };

  const endAll = async () => {
    setError(null);
    try {
      const res = await signOutOthers().unwrap();
      toast(res.ended === 1 ? 'Signed out of 1 other device' : `Signed out of ${res.ended} other devices`);
    } catch (e) {
      setError(errorMessage(e));
    }
    setConfirmAll(false);
  };

  const columns: Column<DeviceDto>[] = [
    {
      key: 'device',
      header: 'Device',
      cell: (d) => (
        <span className={styles.device}>
          {/phone|android|ios|iphone/i.test(d.platform) ? <Smartphone size={20} aria-hidden="true" /> : <Laptop size={20} aria-hidden="true" />}
          <span className={styles.deviceText}>
            <strong>{d.name}</strong>
            <span className={styles.muted}>{d.platform}</span>
          </span>
          {d.current && <Badge tone="accent">This device</Badge>}
        </span>
      ),
    },
    { key: 'city', header: 'Place', cell: (d) => d.city },
    { key: 'first', header: 'First seen', cell: (d) => formatRelative(d.firstSeenAt) },
    { key: 'last', header: 'Last active', cell: (d) => (d.current ? 'Now' : formatRelative(d.lastActiveAt)) },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      cell: (d) =>
        d.current ? null : (
          <Button size="sm" variant="secondary" onClick={() => setTarget(d)}>
            Sign out
          </Button>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Devices"
        subtitle="Places where your account is signed in. Sign out of any you do not recognise."
        actions={
          <Button variant="danger" iconLeft={<LogOut size={16} />} disabled={others.length === 0} onClick={() => setConfirmAll(true)}>
            Log out everywhere
          </Button>
        }
      />
      {error && <Alert tone="danger">{error}</Alert>}
      {isError ? (
        <Card>
          <EmptyState title="Could not load your devices" actions={<Button onClick={() => void refetch()}>Try again</Button>}>
            Check your connection and try again.
          </EmptyState>
        </Card>
      ) : (
        <Card padded={false}>
          <DataTable caption="Signed-in devices" columns={columns} rows={devices} rowKey={(d) => d.id} loading={isLoading} />
        </Card>
      )}

      <Modal
        open={target !== null}
        onClose={() => setTarget(null)}
        title={`Sign out ${target?.name ?? 'this device'}?`}
        description="That device is signed out within 1 minute. Signing in again needs a new code."
        locked={endingOne}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)} disabled={endingOne}>
              Cancel
            </Button>
            <Button variant="danger" loading={endingOne} onClick={endOne}>
              Sign out device
            </Button>
          </>
        }
      />
      <Modal
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        title="Log out everywhere?"
        description={`${others.length === 1 ? 'The other device is' : `All ${others.length} other devices are`} signed out within 1 minute. This device stays signed in.`}
        locked={endingAll}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmAll(false)} disabled={endingAll}>
              Cancel
            </Button>
            <Button variant="danger" loading={endingAll} onClick={endAll}>
              Log out everywhere
            </Button>
          </>
        }
      />
    </>
  );
}
