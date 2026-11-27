import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { AdjustResultDto, ImportCheckDto, ImportCheckRowDto, ImportRowInput } from '@/api/dto/leave';
import { useCheckLeaveImportMutation, useImportLeaveBalancesMutation } from '@/api/endpoints/leave';
import { Alert, Badge, Button, DataTable, Drawer, FileField, Spinner, type Column } from '@/components/ui';
import { IMPORT_MAX_ROWS } from '@/domain/leave';
import { cn } from '@/lib/cn';
import { downloadText, parseCsv } from '../../staff/importFile';
import styles from '../balances.module.css';
import shared from '../leave.module.css';

interface Props {
  schoolId: string;
  onClose: () => void;
}

const TEMPLATE = ['staffCode,typeCode,days', 'BOP-0001,CL,12', 'BOP-0002,SL,10'].join('\n');
const FILE_MAX_BYTES = 1024 * 1024;
const PAGE = 50;
const norm = (h: string): string => h.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Parsed {
  rows: ImportRowInput[];
  /** Problems found in the file itself (a blank line, a missing code, days that are not a number). Line 1 is the heading row. */
  problems: ImportCheckRowDto[];
}

/** Reads the text of the CSV into rows. Throws a plain message for a file that cannot be used at all. */
function readRows(text: string): Parsed {
  const table = parseCsv(text);
  const head = (table[0] ?? []).map(norm);
  const at = (name: string): number => head.indexOf(name);
  const [si, ti, di] = [at('staffcode'), at('typecode'), at('days')];
  if (si < 0 || ti < 0 || di < 0) throw new Error('The first row must have the columns staffCode, typeCode and days.');
  const body = table.slice(1);
  while (body.length > 0 && (body[body.length - 1] ?? []).every((c) => c.trim() === '')) body.pop();
  if (body.length === 0) throw new Error('The file has no rows.');
  if (body.length > IMPORT_MAX_ROWS) throw new Error(`Use up to ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} rows. Split the file and send it in parts.`);
  const rows: ImportRowInput[] = [];
  const problems: ImportCheckRowDto[] = [];
  body.forEach((cells, i) => {
    const staffCode = (cells[si] ?? '').trim();
    const typeCode = (cells[ti] ?? '').trim();
    const raw = (cells[di] ?? '').trim();
    const days = raw === '' ? Number.NaN : Number(raw);
    const blank = cells.every((c) => c.trim() === '');
    const message = blank ? 'This line is empty. Delete it.' : staffCode === '' ? 'Staff code is missing.' : typeCode === '' ? 'Type code is missing.' : !Number.isFinite(days) ? 'Days must be a number.' : null;
    if (message) problems.push({ line: i + 2, staffCode, staffName: null, typeCode, days, ok: false, message });
    rows.push({ staffCode, typeCode, days: Number.isFinite(days) ? days : 0 });
  });
  return { rows, problems };
}

/** Screen 8, opening balances from a file: choose a CSV, check every row, then send one request for the whole file. */
export function ImportBalancesDrawer({ schoolId, onClose }: Props) {
  const [check, { isLoading: checking }] = useCheckLeaveImportMutation();
  const [send, { isLoading: sending }] = useImportLeaveBalancesMutation();
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRowInput[]>([]);
  const [local, setLocal] = useState<ImportCheckRowDto[]>([]);
  const [result, setResult] = useState<ImportCheckDto | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [checkError, setCheckError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [view, setView] = useState<'problems' | 'all'>('problems');
  const [shown, setShown] = useState(PAGE);
  const [done, setDone] = useState<AdjustResultDto | null>(null);

  const reset = () => {
    setFileName(null);
    setRows([]);
    setLocal([]);
    setResult(null);
    setFileError(undefined);
    setCheckError(null);
    setSendError(null);
    setShown(PAGE);
  };

  const runCheck = async (list: ImportRowInput[]) => {
    setCheckError(null);
    try {
      const r = await check({ schoolId, rows: list }).unwrap();
      setResult(r);
      setView(r.errorCount > 0 ? 'problems' : 'all');
      setShown(PAGE);
    } catch (e) {
      setCheckError(errorMessage(e));
    }
  };

  const onFile = async (f: File | null) => {
    reset();
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) return setFileError('Choose a CSV file (.csv). In Excel use File, Save as, CSV.');
    if (f.size > FILE_MAX_BYTES) return setFileError('The file is bigger than 1 MB.');
    setReading(true);
    try {
      const parsed = readRows(await f.text());
      setFileName(f.name);
      setRows(parsed.rows);
      setLocal(parsed.problems);
      if (parsed.problems.length === 0) await runCheck(parsed.rows);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : 'This file could not be read.');
    } finally {
      setReading(false);
    }
  };

  const commit = async () => {
    setSendError(null);
    try {
      setDone(await send({ schoolId, rows }).unwrap());
    } catch (e) {
      setSendError(errorMessage(e));
    }
  };

  const busy = reading || checking;
  const list = local.length > 0 ? local : (result?.rows ?? []);
  const problemCount = local.length > 0 ? local.length : (result?.errorCount ?? 0);
  const visible = (view === 'problems' && problemCount > 0 ? list.filter((r) => !r.ok) : list).slice(0, shown);
  const total = view === 'problems' && problemCount > 0 ? problemCount : list.length;
  const canSend = !!result && local.length === 0 && result.errorCount === 0 && result.okCount > 0 && !busy;

  const footer = done ? (
    <div className={styles.footerButtons}>
      <Button onClick={onClose}>Close</Button>
    </div>
  ) : (
    <div className={styles.footerButtons}>
      <Button variant="secondary" onClick={onClose} disabled={sending}>
        Cancel
      </Button>
      <Button loading={sending} disabled={!canSend} onClick={() => void commit()}>
        Send for approval
      </Button>
    </div>
  );

  return (
    <Drawer open onClose={onClose} locked={sending} size="lg" title="Import opening balances" subtitle="Starting balances for this leave year, from a CSV file" footer={footer}>
      {done ? (
        <Alert tone="success" title={`Sent for approval: ${done.requestNo}`}>
          {`${result?.okCount ?? rows.length} opening balance lines wait for the Principal in one request. Balances change only after it is approved.`}
        </Alert>
      ) : (
        <div className={shared.stack}>
          {sendError && <Alert tone="danger">{sendError}</Alert>}
          <p className={shared.muted}>{`One row for each person and leave type: staffCode, typeCode, days (0 to 365, steps of 0.5). Up to ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} rows. An opening balance can be set once for each person and type in a year.`}</p>
          <div className={shared.inline}>
            <Button variant="secondary" onClick={() => downloadText('opening-leave-balances-sample.csv', `${TEMPLATE}\n`)}>
              Download sample file
            </Button>
          </div>
          <FileField label="CSV file" file={fileName ? { name: fileName } : null} onFile={(f) => void onFile(f)} accept=".csv" disabled={busy || sending} error={fileError} helper="Nothing is saved when you choose the file. It is only checked." />
          {busy && (
            <span className={shared.inline}>
              <Spinner size="sm" /> Checking the file...
            </span>
          )}
          {checkError && (
            <Alert
              tone="danger"
              title="We could not check the file"
              action={
                <Button size="sm" variant="secondary" onClick={() => void runCheck(rows)} disabled={checking}>
                  Check again
                </Button>
              }
            >
              {checkError}
            </Alert>
          )}
          {fileName && !busy && list.length > 0 && (
            <>
              <div className={styles.kpis}>
                <div className={styles.kpi}>
                  <span className={styles.kpiLabel}>Rows that are fine</span>
                  <span className={styles.kpiValue}>{local.length > 0 ? rows.length - local.length : (result?.okCount ?? 0)}</span>
                </div>
                <div className={styles.kpi}>
                  <span className={styles.kpiLabel}>Rows with a problem</span>
                  <span className={styles.kpiValue}>{problemCount}</span>
                </div>
              </div>
              {problemCount > 0 ? (
                <Alert tone="warning">{local.length > 0 ? 'Fix these rows in your file and choose it again. The file is not checked against the school until the rows below are fixed.' : 'Nothing is sent while a row has a problem. Fix the rows in your file and choose it again.'}</Alert>
              ) : (
                <Alert tone="info">All rows are fine. Sending creates one request for the Principal with every line in it. Balances change only after approval.</Alert>
              )}
              {local.length === 0 && problemCount > 0 && (
                <ul className={shared.chips} aria-label="Rows to show">
                  <li>
                    <button type="button" aria-pressed={view === 'problems'} className={cn(shared.chip, view === 'problems' && shared.chipOn)} onClick={() => { setView('problems'); setShown(PAGE); }}>
                      {`Problems (${problemCount})`}
                    </button>
                  </li>
                  <li>
                    <button type="button" aria-pressed={view === 'all'} className={cn(shared.chip, view === 'all' && shared.chipOn)} onClick={() => { setView('all'); setShown(PAGE); }}>
                      {`All rows (${list.length})`}
                    </button>
                  </li>
                </ul>
              )}
              <CheckRows rows={visible} />
              {total > visible.length && (
                <div>
                  <Button variant="secondary" onClick={() => setShown((s) => s + PAGE)}>
                    {`Show ${Math.min(PAGE, total - visible.length)} more`}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Drawer>
  );
}

function Check({ r }: { r: ImportCheckRowDto }) {
  return r.ok ? <Badge tone="success">OK</Badge> : <Badge tone="danger">{r.message ?? 'Problem'}</Badge>;
}

function CheckRows({ rows }: { rows: ImportCheckRowDto[] }) {
  const columns: Column<ImportCheckRowDto>[] = [
    { key: 'line', header: 'Line', cell: (r) => <span className={styles.num}>{r.line}</span> },
    { key: 'code', header: 'Staff code', cell: (r) => <span className={styles.num}>{r.staffCode || '-'}</span> },
    { key: 'name', header: 'Staff', cell: (r) => r.staffName ?? '-' },
    { key: 'type', header: 'Type', cell: (r) => r.typeCode || '-' },
    { key: 'days', header: 'Days', align: 'right', cell: (r) => <span className={styles.num}>{Number.isFinite(r.days) ? r.days : '-'}</span> },
    { key: 'check', header: 'Check', cell: (r) => <Check r={r} /> },
  ];
  return (
    <>
      <div className={styles.checkTable}>
        <DataTable caption="Check of the opening balances file" columns={columns} rows={rows} rowKey={(r) => String(r.line)} />
      </div>
      <div className={styles.checkCards}>
        {rows.map((r) => (
          <div key={r.line} className={styles.checkCard}>
            <div className={styles.itemHead}>
              <strong>{`Line ${r.line}`}</strong>
              {r.ok && <Badge tone="success">OK</Badge>}
            </div>
            <span>{`${r.staffName ?? 'Unknown staff'} (${r.staffCode || 'no code'})`}</span>
            <span className={styles.small}>{`${r.typeCode || 'No type'} · ${Number.isFinite(r.days) ? `${r.days} days` : 'no days'}`}</span>
            {!r.ok && <span className={styles.checkMsg}>{r.message}</span>}
          </div>
        ))}
      </div>
    </>
  );
}
