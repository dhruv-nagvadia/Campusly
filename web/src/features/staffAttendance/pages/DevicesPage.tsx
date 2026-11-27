import { Fingerprint, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DeviceDto, DevicesDto, DeviceUserDto, PunchImportDto, UnmappedDto } from '@/api/dto/staffAttendance';
import { useGetBiometricDevicesQuery, useUnmapDeviceUserMutation } from '@/api/endpoints/staffAttendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, DataTable, EmptyState, Modal, PageHeader, TextField, useToast, type Column } from '@/components/ui';
import { dateText } from '@/domain/leave';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../devices.module.css';
import { DeviceDrawer } from '../parts/DeviceDrawer';
import { ImportPanel } from '../parts/ImportPanel';
import { MapUserDrawer } from '../parts/MapUserDrawer';
import { StaffAttNav } from '../parts/StaffAttNav';

const NO_SETTINGS = 'Only the HR Executive and the Administrative Officer can change devices, mapping and imports.';
const SEARCH_FROM = 8;

/** "2026-10-17 08:15" from the server as "17 Oct 2026 08:15". */
const stamp = (s: string): string => (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s) ? `${dateText(s.slice(0, 10))} ${s.slice(11, 16)}` : s);

/** Flow 13d, screen D8: devices, who is who on each device, punches nobody owns yet, the file import and its history. */
export function DevicesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Devices and import');
  const { data, isLoading, error, refetch } = useGetBiometricDevicesQuery({ schoolId });
  const [deviceDrawer, setDeviceDrawer] = useState<{ device: DeviceDto | null } | null>(null);
  const [mapping, setMapping] = useState<{ preset: UnmappedDto | null } | null>(null);
  const [removing, setRemoving] = useState<DeviceUserDto | null>(null);

  const denied = isApiError(error) && error.status === 403;
  const can = data?.can.settings ?? false;

  const header = <PageHeader title="Devices and import" subtitle="Bring in punches from the school's biometric device and say which device user is which staff member." />;

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <StaffAttNav schoolId={schoolId} />
        <EmptyState icon={Lock} title="You do not have access to staff attendance.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <StaffAttNav schoolId={schoolId} />
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <>
            {error && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            {!can && <p className={styles.reasonLine}>{NO_SETTINGS}</p>}

            <DeviceSection data={data} can={can} onAdd={() => setDeviceDrawer({ device: null })} onEdit={(device) => setDeviceDrawer({ device })} />
            <UserSection data={data} can={can} onMap={() => setMapping({ preset: null })} onRemove={setRemoving} />
            <UnmappedSection data={data} can={can} onMap={(preset) => setMapping({ preset })} />
            <ImportPanel schoolId={schoolId} data={data} reason={NO_SETTINGS} />
            <HistorySection imports={data.imports} />
          </>
        )}
      </QueryState>

      {deviceDrawer && data && <DeviceDrawer key={deviceDrawer.device?.id ?? 'new'} schoolId={schoolId} device={deviceDrawer.device} brands={data.brands} onClose={() => setDeviceDrawer(null)} />}
      {mapping && data && (
        <MapUserDrawer
          key={mapping.preset ? `${mapping.preset.deviceId}-${mapping.preset.deviceUserId}` : 'new'}
          schoolId={schoolId}
          devices={data.devices}
          users={data.users}
          staffOptions={data.staffOptions}
          preset={mapping.preset}
          onClose={() => setMapping(null)}
        />
      )}
      {removing && <RemoveDialog schoolId={schoolId} user={removing} onClose={() => setRemoving(null)} />}
    </div>
  );
}

function Section({ id, title, text, action, children }: { id: string; title: string; text?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.stack} aria-labelledby={id}>
      <div className={styles.sectionHead}>
        <div className={styles.sectionText}>
          <h2 id={id} className={styles.sectionTitle}>
            {title}
          </h2>
          {text && <p className={styles.muted}>{text}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/* ---------- devices ---------- */

function DeviceSection({ data, can, onAdd, onEdit }: { data: DevicesDto; can: boolean; onAdd: () => void; onEdit: (d: DeviceDto) => void }) {
  const add = (
    <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled={!can} title={can ? undefined : NO_SETTINGS} onClick={onAdd}>
      Add device
    </Button>
  );
  return (
    <Section id="devices-title" title="Devices" action={data.devices.length > 0 ? add : undefined}>
      {data.devices.length === 0 ? (
        <EmptyState icon={Fingerprint} title="No device added yet." actions={add}>
          Add your device to import its punches.
        </EmptyState>
      ) : (
        <ul className={styles.cards} aria-label="Devices">
          {data.devices.map((d) => (
            <li key={d.id}>
              <article className={styles.deviceCard}>
                <div className={styles.deviceHead}>
                  <h3 className={styles.deviceTitle}>{d.name}</h3>
                  <Badge tone={d.status === 'Active' ? 'success' : 'neutral'}>{d.status}</Badge>
                </div>
                <dl className={styles.facts}>
                  <Fact label="Brand and model" value={d.model ? `${d.brand} ${d.model}` : d.brand} />
                  <Fact label="Serial number" value={d.serial} />
                  <Fact label="Location" value={d.location || 'Not given'} />
                  <Fact label="Last import" value={d.lastImportText ? stamp(d.lastImportText) : 'No file imported yet'} />
                  <Fact label="People mapped" value={String(d.mappedCount)} />
                </dl>
                <div className={styles.cardActions}>
                  <Button variant="secondary" size="sm" iconLeft={<Pencil size={14} aria-hidden="true" />} disabled={!can} title={can ? undefined : NO_SETTINGS} onClick={() => onEdit(d)}>
                    Edit
                    <span className="sr-only">{` ${d.name}`}</span>
                  </Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd className={styles.factValue}>{value}</dd>
    </div>
  );
}

/* ---------- user mapping ---------- */

function UserSection({ data, can, onMap, onRemove }: { data: DevicesDto; can: boolean; onMap: () => void; onRemove: (u: DeviceUserDto) => void }) {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const rows = data.users.filter((u) => q === '' || `${u.staffName} ${u.code} ${u.deviceUserId} ${u.deviceName}`.toLowerCase().includes(q));
  const columns: Column<DeviceUserDto>[] = [
    { key: 'device', header: 'Device', cell: (u) => u.deviceName },
    { key: 'uid', header: 'Device user ID', cell: (u) => <span className={styles.code}>{u.deviceUserId}</span> },
    {
      key: 'who',
      header: 'Person',
      cell: (u) => (
        <span className={styles.cell}>
          <strong>{u.staffName}</strong>
          <span className={styles.small}>{u.code}</span>
        </span>
      ),
    },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      cell: (u) => (
        <Button variant="dangerSoft" size="sm" iconLeft={<Trash2 size={14} aria-hidden="true" />} disabled={!can} title={can ? undefined : NO_SETTINGS} onClick={() => onRemove(u)}>
          Remove
          <span className="sr-only">{` ${u.staffName} on ${u.deviceName}`}</span>
        </Button>
      ),
    },
  ];
  return (
    <Section
      id="users-title"
      title="User mapping"
      text="Each person has a number on the device. Map it so their punches reach their attendance."
      action={
        <Button variant="secondary" iconLeft={<Plus size={16} aria-hidden="true" />} disabled={!can || data.devices.length === 0} title={can ? (data.devices.length === 0 ? 'Add a device first.' : undefined) : NO_SETTINGS} onClick={onMap}>
          Map a user
        </Button>
      }
    >
      {data.users.length > SEARCH_FROM && <TextField label="Search mapped users" type="search" autoComplete="off" className={styles.search} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, staff code or device user ID" />}
      <DataTable
        caption="Device users mapped to staff"
        columns={columns}
        rows={rows}
        rowKey={(u) => u.id}
        empty={<EmptyState title={data.users.length === 0 ? 'No device user is mapped yet.' : 'No one matches this search.'} />}
      />
    </Section>
  );
}

/* ---------- unmapped punches ---------- */

function UnmappedSection({ data, can, onMap }: { data: DevicesDto; can: boolean; onMap: (u: UnmappedDto) => void }) {
  const columns: Column<UnmappedDto>[] = [
    { key: 'device', header: 'Device', cell: (u) => u.deviceName },
    { key: 'uid', header: 'Device user ID', cell: (u) => <span className={styles.code}>{u.deviceUserId}</span> },
    { key: 'n', header: 'Punches', align: 'right', cell: (u) => <span className={styles.num}>{u.punches}</span> },
    { key: 'first', header: 'First', cell: (u) => stamp(u.firstText) },
    { key: 'last', header: 'Last', cell: (u) => stamp(u.lastText) },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      cell: (u) => (
        <Button size="sm" disabled={!can} title={can ? undefined : NO_SETTINGS} onClick={() => onMap(u)}>
          Map to a person
          <span className="sr-only">{` for ID ${u.deviceUserId} on ${u.deviceName}`}</span>
        </Button>
      ),
    },
  ];
  return (
    <Section id="unmapped-title" title="Unmapped punches" text="These punches came from a device user ID that is not mapped. They are kept, never lost. Map the ID and they belong to that person at once.">
      <DataTable caption="Punches from device user IDs that are not mapped" columns={columns} rows={data.unmapped} rowKey={(u) => `${u.deviceId}|${u.deviceUserId}`} empty={<EmptyState title="No unmapped punches." />} />
    </Section>
  );
}

/* ---------- import history ---------- */

function HistorySection({ imports }: { imports: PunchImportDto[] }) {
  const columns: Column<PunchImportDto>[] = [
    { key: 'device', header: 'Device', cell: (i) => i.deviceName },
    { key: 'file', header: 'File', cell: (i) => <span className={styles.cell}>{i.fileName}</span> },
    { key: 'at', header: 'Imported', cell: (i) => stamp(i.atText) },
    { key: 'rows', header: 'Rows', align: 'right', cell: (i) => <span className={styles.num}>{i.rows}</span> },
    { key: 'saved', header: 'Saved', align: 'right', cell: (i) => <span className={styles.num}>{i.saved}</span> },
    { key: 'unm', header: 'Unmapped', align: 'right', cell: (i) => <span className={styles.num}>{i.unmapped}</span> },
    { key: 'dup', header: 'Duplicates', align: 'right', cell: (i) => <span className={styles.num}>{i.duplicates}</span> },
    { key: 'by', header: 'By', cell: (i) => i.by },
  ];
  return (
    <Section id="history-title" title="Import history" text="The last 10 files.">
      <DataTable caption="Files imported earlier" columns={columns} rows={imports} rowKey={(i) => i.id} empty={<EmptyState title="No file imported yet." />} />
    </Section>
  );
}

/* ---------- remove a mapping ---------- */

function RemoveDialog({ schoolId, user, onClose }: { schoolId: string; user: DeviceUserDto; onClose: () => void }) {
  const toast = useToast();
  const [unmap, { isLoading }] = useUnmapDeviceUserMutation();
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    setError(null);
    try {
      await unmap({ schoolId, userId: user.id }).unwrap();
      toast('Mapping removed');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      locked={isLoading}
      title="Remove this mapping?"
      description={`Remove ID ${user.deviceUserId} on ${user.deviceName} from ${user.staffName}? Punches already saved stay with ${user.staffName}. New punches with this ID go to Unmapped punches.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" disabled={isLoading} onClick={onClose}>
            Keep mapping
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void remove()}>
            Remove mapping
          </Button>
        </div>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}
    </Modal>
  );
}
