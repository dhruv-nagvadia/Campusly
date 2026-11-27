import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { DevicesDto, ImportCheckDto, ImportResultDto, ImportSampleDto } from '@/api/dto/staffAttendance';
import { useCheckPunchImportMutation, useImportPunchesMutation } from '@/api/endpoints/staffAttendance';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, FileField, Modal, Select, Spinner, type Column } from '@/components/ui';
import { IMPORT_MAX_ROWS } from '@/domain/staffAttendance';
import { downloadText } from '../../staff/importFile';
import { addDays, istDay } from '../../fees/parts/today';
import { serverFields } from '../../students/forms';
import styles from '../devices.module.css';

interface Props {
  schoolId: string;
  data: DevicesDto;
  reason: string;
}

const FILE_MAX_BYTES = 2 * 1024 * 1024;
const FORMAT = 'Device user ID, Date time dd/mm/yyyy HH:mm:ss, Direction (optional)';
const OFF_REASON = 'This device is switched off. Switch it on in Edit to import.';
const DIRECTION_TEXT: Record<ImportSampleDto['direction'], string> = { in: 'In', out: 'Out', unknown: 'Not given' };

const plural = (n: number, one: string, many: string): string => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const dmy = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function stateBadge(s: ImportSampleDto['state']) {
  if (s === 'ok') return <Badge tone="success">OK</Badge>;
  if (s === 'unmapped') return <Badge tone="warning">Unmapped</Badge>;
  return <Badge tone="neutral">Duplicate</Badge>;
}

/** A small file the person can open to see the format: ids of mapped people when there are some. */
function sampleCsv(data: DevicesDto, deviceId: string): string {
  const ids = data.users.filter((u) => u.deviceId === deviceId).map((u) => u.deviceUserId);
  const a = ids[0] ?? '101';
  const b = ids[1] ?? '102';
  const day = dmy(addDays(istDay(), -1));
  return ['Device user ID,Date time,Direction', `${a},${day} 07:28:41,In`, `${a},${day} 14:05:10,Out`, `${b},${day} 09:24:03,In`, `${b},${day} 17:36:55,Out`].join('\n') + '\n';
}

/** Flow 13d, screen D8: choose a device and a CSV file, check it (nothing is saved), then import. */
export function ImportPanel({ schoolId, data, reason }: Props) {
  const can = data.can.settings;
  const [checkFile, { isLoading: checking }] = useCheckPunchImportMutation();
  const [send, { isLoading: importing }] = useImportPunchesMutation();

  const firstOn = data.devices.find((d) => d.status === 'Active');
  const [chosen, setChosen] = useState('');
  // A device switched off after it was chosen falls back to the first one that is on.
  const device = data.devices.find((d) => d.id === chosen && d.status === 'Active') ?? firstOn ?? null;
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [csv, setCsv] = useState('');
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<string | undefined>();
  const [check, setCheck] = useState<ImportCheckDto | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [done, setDone] = useState<ImportResultDto | null>(null);

  const clearCheck = () => {
    setCheck(null);
    setCheckError(null);
    setImportError(null);
  };

  const onFile = async (f: File | null) => {
    clearCheck();
    setDone(null);
    setFileError(undefined);
    if (!f) {
      setFile(null);
      setCsv('');
      return;
    }
    if (!/\.csv$/i.test(f.name)) {
      setFile(null);
      setCsv('');
      return setFileError('Choose a CSV file (.csv). In Excel use File, Save as, CSV.');
    }
    if (f.size > FILE_MAX_BYTES) {
      setFile(null);
      setCsv('');
      return setFileError('The file is bigger than 2 MB.');
    }
    setReading(true);
    try {
      setCsv(await f.text());
      setFile({ name: f.name, size: f.size });
    } catch {
      setFile(null);
      setCsv('');
      setFileError('This file could not be read. Choose it again.');
    } finally {
      setReading(false);
    }
  };

  const runCheck = async () => {
    if (!device || !file) return;
    clearCheck();
    setDone(null);
    setFileError(undefined);
    try {
      setCheck(await checkFile({ schoolId, deviceId: device.id, body: { csv, fileName: file.name } }).unwrap());
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.csv) setFileError(fields.csv);
      else setCheckError(errorMessage(e));
    }
  };

  const runImport = async () => {
    if (!device || !file) return;
    setImportError(null);
    try {
      const result = await send({ schoolId, deviceId: device.id, body: { csv, fileName: file.name } }).unwrap();
      setDone(result);
      setConfirming(false);
      setFile(null);
      setCsv('');
      setCheck(null);
    } catch (e) {
      const fields = serverFields(e);
      setImportError(fields?.csv ?? errorMessage(e));
    }
  };

  const toSave = check ? check.ok + check.unmapped : 0;
  const busy = reading || checking || importing;
  const off = data.devices.length > 0 && !firstOn;
  const importReason = !check ? null : toSave === 0 ? 'Nothing in this file can be saved.' : null;

  const columns: Column<ImportSampleDto>[] = [
    { key: 'line', header: 'Line', cell: (r) => <span className={styles.num}>{r.line}</span> },
    { key: 'uid', header: 'Device user ID', cell: (r) => <span className={styles.code}>{r.deviceUserId}</span> },
    { key: 'who', header: 'Person', cell: (r) => r.staffName ?? 'Not mapped' },
    { key: 'date', header: 'Date', cell: (r) => r.dateText },
    { key: 'time', header: 'Time', cell: (r) => <span className={styles.num}>{r.time}</span> },
    { key: 'dir', header: 'Direction', cell: (r) => DIRECTION_TEXT[r.direction] },
    { key: 'state', header: 'Check', cell: (r) => stateBadge(r.state) },
  ];

  return (
    <Card title="Import punches">
      <div className={styles.stack}>
        <p className={styles.muted}>Export the punches from the device as a CSV file and choose it here. Nothing is saved until you check the file and then import it.</p>
        {!can && <Alert tone="info">{reason}</Alert>}
        {data.devices.length === 0 && <Alert tone="info">Add a device first. Then you can import its file.</Alert>}
        {off && <Alert tone="warning">{`No device is switched on. ${OFF_REASON}`}</Alert>}
        {done && (
          <Alert
            tone="success"
            title={done.message}
            action={
              <ButtonLink size="sm" variant="secondary" to={`/schools/${schoolId}/staff-attendance`}>
                Open Today
              </ButtonLink>
            }
          >
            {`${plural(done.affectedDays, 'staff day was', 'staff days were')} recalculated.${done.duplicates > 0 ? ` ${plural(done.duplicates, 'duplicate was', 'duplicates were')} skipped.` : ''}`}
          </Alert>
        )}

        <Select
          label="Device"
          required
          value={device?.id ?? ''}
          placeholder="Choose a device"
          onChange={(e) => {
            setChosen(e.target.value);
            clearCheck();
          }}
          disabled={!can || busy || data.devices.length === 0}
          options={data.devices.map((d) => ({ value: d.id, label: d.status === 'Off' ? `${d.name} (off)` : d.name, disabled: d.status === 'Off' }))}
          helper={data.devices.some((d) => d.status === 'Off') ? 'A device that is off cannot be chosen. Switch it on in Edit to import.' : 'The device the file came from.'}
        />

        <div className={styles.stack}>
          <p className={styles.small}>{`Each row is one punch. The file can have up to ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} rows. Expected columns:`}</p>
          <p className={styles.formatLine}>{FORMAT}</p>
          <div className={styles.inline}>
            <Button variant="secondary" disabled={!can || !device} onClick={() => downloadText('device-punches-sample.csv', sampleCsv(data, device?.id ?? ''))}>
              Download sample file
            </Button>
          </div>
        </div>

        <FileField
          label="CSV file"
          required
          file={file}
          onFile={(f) => void onFile(f)}
          accept=".csv"
          disabled={!can || !device || busy}
          error={fileError}
          helper="Nothing is saved when you choose the file. It is only read here."
        />

        <div className={styles.buttons}>
          <Button loading={checking} disabled={!can || !device || !file || reading || importing} onClick={() => void runCheck()}>
            Check file
          </Button>
          {reading && (
            <span className={styles.inline}>
              <Spinner size="sm" /> Reading the file...
            </span>
          )}
        </div>

        {checkError && (
          <Alert
            tone="danger"
            title="We could not check the file"
            action={
              <Button size="sm" variant="secondary" onClick={() => void runCheck()} disabled={checking}>
                Check again
              </Button>
            }
          >
            {checkError}
          </Alert>
        )}

        {check && (
          <div className={styles.stack} aria-live="polite">
            <ul className={styles.tiles} aria-label="Result of the check">
              <Tile label="Rows in the file" value={check.rows} />
              <Tile label="OK" value={check.ok} />
              <Tile label="Unmapped" value={check.unmapped} />
              <Tile label="Duplicate" value={check.duplicates} />
              <Tile label="In a closed month" value={check.lockedRows} />
            </ul>
            {check.rows === 0 && <Alert tone="warning">The file has no punches to import.</Alert>}
            {check.problems.length > 0 && (
              <Alert tone="warning" title={`${plural(check.problems.length, 'line has a problem', 'lines have a problem')} and will be skipped`}>
                <ul className={styles.problemList}>
                  {check.problems.map((p) => (
                    <li key={`${p.line}-${p.message}`}>{`Line ${p.line}: ${p.message}`}</li>
                  ))}
                </ul>
              </Alert>
            )}
            {check.warnings.map((w) => (
              <Alert key={w} tone="warning">
                {w}
              </Alert>
            ))}
            {check.unmapped > 0 && <Alert tone="info">{`${plural(check.unmapped, 'punch has', 'punches have')} a device user ID that is not mapped. They are kept under Unmapped punches until you map the ID.`}</Alert>}
            {check.lockedRows > 0 && <Alert tone="info">{`${plural(check.lockedRows, 'row falls', 'rows fall')} in a closed month, before attendance started or in the future. They are not saved.`}</Alert>}
            {check.sample.length > 0 && (
              <div className={styles.stack}>
                <p className={styles.small}>{`The first ${check.sample.length} of ${plural(check.rows, 'row', 'rows')}.`}</p>
                <DataTable caption="First rows of the punch file" columns={columns} rows={check.sample} rowKey={(r) => String(r.line)} />
              </div>
            )}
            <div className={styles.buttons}>
              <Button disabled={!can || toSave === 0 || busy} onClick={() => setConfirming(true)}>
                {`Import ${plural(toSave, 'punch', 'punches')}`}
              </Button>
              {importReason && <span className={styles.small}>{importReason}</span>}
            </div>
          </div>
        )}
      </div>

      <Modal
        open={confirming && check !== null && device !== null && file !== null}
        onClose={() => !importing && setConfirming(false)}
        locked={importing}
        title={`Import ${plural(toSave, 'punch', 'punches')}?`}
        description={
          check && device && file
            ? `From ${file.name} into ${device.name}. ${plural(check.ok, 'punch goes', 'punches go')} to staff days. ${plural(check.unmapped, 'punch is', 'punches are')} kept under Unmapped punches until you map the ID. ${plural(check.duplicates, 'duplicate', 'duplicates')}, ${plural(check.lockedRows, 'row', 'rows')} in closed months and ${plural(check.problems.length, 'problem line', 'problem lines')} are skipped. Punches are never edited or deleted after this.`
            : undefined
        }
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" disabled={importing} onClick={() => setConfirming(false)}>
              Not now
            </Button>
            <Button loading={importing} onClick={() => void runImport()}>
              {`Import ${plural(toSave, 'punch', 'punches')}`}
            </Button>
          </div>
        }
      >
        {importError && <Alert tone="danger">{importError}</Alert>}
      </Modal>
    </Card>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <li className={styles.tile}>
      <span className={styles.tileLabel}>{label}</span>
      <span className={styles.tileValue}>{value.toLocaleString('en-IN')}</span>
    </li>
  );
}
