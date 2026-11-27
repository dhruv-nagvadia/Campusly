import { BellOff, ChevronLeft, ChevronRight, Send } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { AlertRunDto, AlertsDto } from '@/api/dto/attendanceLeave';
import { errorMessage } from '@/api/dto/common';
import { useGetAbsentAlertsQuery, useSendAlertsNowMutation } from '@/api/endpoints/attendanceLeave';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Button,
  Card,
  DataTable,
  EmptyState,
  IconButton,
  PageHeader,
  TextField,
  useToast,
  type Column,
} from '@/components/ui';
import { NOTHING_DUE_TEXT } from '@/domain/attendanceLeave';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { addDays, istDay } from '../../fees/parts/today';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { AlertList } from '../parts/AlertList';
import styles from '../alerts.module.css';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const RUN_COLUMNS: Column<AlertRunDto>[] = [
  { key: 'time', header: 'Time', cell: (r) => <span className={styles.num}>{r.atText}</span> },
  { key: 'by', header: 'By', cell: (r) => r.by },
  {
    key: 'sent',
    header: 'Sent',
    align: 'right',
    cell: (r) => <span className={styles.num}>{r.sent}</span>,
  },
  {
    key: 'whatsapp',
    header: 'WhatsApp',
    align: 'right',
    cell: (r) => <span className={styles.num}>{r.whatsapp}</span>,
  },
  {
    key: 'sms',
    header: 'SMS',
    align: 'right',
    cell: (r) => <span className={styles.num}>{r.sms}</span>,
  },
  {
    key: 'nd',
    header: 'Not delivered',
    align: 'right',
    cell: (r) => <span className={styles.num}>{r.notDelivered}</span>,
  },
];

/** Flow 13c, screen C5: which parents were told, which messages failed, and send the waiting ones now. */
export function AbsentAlertsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Absent alerts');
  const [params, setParams] = useSearchParams();
  const asked = params.get('date') ?? '';
  const date = DATE_RE.test(asked) ? asked : undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetAbsentAlertsQuery({
    schoolId,
    ...(date ? { date } : {}),
  });

  const goDate = (next: string | null) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        if (next) out.set('date', next);
        else out.delete('date');
        return out;
      },
      { replace: true },
    );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Absent alerts"
        subtitle="See which parents were told, which messages did not reach them, and send the waiting ones now."
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
            <DateBar data={data} picked={date !== undefined} onDate={goDate} />
            <SendNow schoolId={schoolId} data={data} />
            <Tiles data={data} />
            <Lists data={data} />
          </div>
        )}
      </QueryState>
    </div>
  );
}

/* ---------- date ---------- */

function DateBar({
  data,
  picked,
  onDate,
}: {
  data: AlertsDto;
  picked: boolean;
  onDate: (d: string | null) => void;
}) {
  const today = istDay();
  return (
    <Card>
      <div className={styles.dateRow}>
        <IconButton
          variant="secondary"
          label="Previous day"
          icon={<ChevronLeft size={20} />}
          onClick={() => onDate(addDays(data.date, -1))}
        />
        <TextField
          className={styles.dateField}
          label="Date"
          type="date"
          value={data.date}
          max={today}
          onChange={(e) => {
            const v = e.target.value;
            if (DATE_RE.test(v) && v <= today) onDate(v);
          }}
          helper={data.dateText}
        />
        <IconButton
          variant="secondary"
          label="Next day"
          icon={<ChevronRight size={20} />}
          disabled={data.date >= today}
          onClick={() => onDate(addDays(data.date, 1))}
        />
        <Button
          variant="secondary"
          disabled={!picked && data.date === today}
          onClick={() => onDate(null)}
        >
          Today
        </Button>
      </div>
    </Card>
  );
}

/* ---------- Send now (Administrative Officer, Principal) ---------- */

function SendNow({ schoolId, data }: { schoolId: string; data: AlertsDto }) {
  const toast = useToast();
  const [send, { isLoading }] = useSendAlertsNowMutation();
  const [failure, setFailure] = useState<string | null>(null);
  if (!data.canSend) return null;
  const nothing = data.dueNow === 0;

  const run = async () => {
    setFailure(null);
    try {
      const r = await send({ schoolId }).unwrap();
      toast(r.message);
    } catch (err) {
      setFailure(errorMessage(err));
    }
  };

  return (
    <Card>
      <div className={styles.stack}>
        <div className={styles.sendRow}>
          <p className={styles.sendText}>
            {nothing
              ? NOTHING_DUE_TEXT
              : `${data.dueNow} ${data.dueNow === 1 ? 'alert is' : 'alerts are'} due now. Alerts go out at ${data.alertTime} each school day; Send now releases them at once.`}
          </p>
          <Button
            iconLeft={<Send size={16} aria-hidden="true" />}
            loading={isLoading}
            disabled={nothing}
            title={nothing ? NOTHING_DUE_TEXT : undefined}
            onClick={() => void run()}
          >
            Send now
          </Button>
        </div>
        {failure && (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" onClick={() => void run()} disabled={isLoading}>
                Try again
              </Button>
            }
          >
            {failure}
          </Alert>
        )}
      </div>
    </Card>
  );
}

/* ---------- tiles ---------- */

function Tiles({ data }: { data: AlertsDto }) {
  const t = data.tiles;
  const tiles: [string, number, string][] = [
    ['Sent', t.sent, 'Messages that reached the guardian'],
    ['Waiting', t.waiting, `Go out at ${data.alertTime}`],
    ['Not delivered', t.notDelivered, 'A guardian needs a call'],
    ['Cancelled', t.cancelled, 'Corrected before the time'],
  ];
  return (
    <ul className={styles.tiles} aria-label={`Alerts on ${data.dateText}`}>
      {tiles.map(([label, n, hint]) => (
        <li key={label} className={styles.tile}>
          <span className={styles.tileLabel}>{label}</span>
          <span className={styles.tileValue}>{n}</span>
          <span className={styles.small}>{hint}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- runs, alerts, not delivered ---------- */

function Lists({ data }: { data: AlertsDto }) {
  return (
    <>
      {data.runs.length > 0 && (
        <Card padded={false} title="Runs">
          <DataTable
            caption={`Alert runs on ${data.dateText}`}
            columns={RUN_COLUMNS}
            rows={data.runs}
            rowKey={(r) => r.id}
          />
        </Card>
      )}
      {data.alerts.length === 0 ? (
        <EmptyState icon={BellOff} title="No absent alerts for this date.">
          An alert is made when a child is marked Absent. Pick another date above.
        </EmptyState>
      ) : (
        <AlertList title="Alerts" caption={`Alerts on ${data.dateText}`} rows={data.alerts} />
      )}
      {data.notDelivered.length > 0 && (
        <AlertList
          title="Not delivered"
          caption={`Not delivered on ${data.dateText}`}
          rows={data.notDelivered}
          withNote
          hint="Call these guardians: the message did not reach them."
        />
      )}
    </>
  );
}
