import { Link } from 'react-router-dom';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { BlockerItemDto, MonthRowDto } from '@/api/dto/staffAttendance';
import { useGetMonthBlockersQuery } from '@/api/endpoints/staffAttendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, DataTable, Drawer, EmptyState, Select, type Column } from '@/components/ui';
import styles from '../months.module.css';

interface Props {
  schoolId: string;
  month: MonthRowDto;
  /** The kind whose chip was pressed, or '' for all. */
  kind: string;
  onClose: () => void;
}

const SHOWN_MAX = 300;

/** Flow 13d, screen D9: the staff, days and reasons that stop a month from closing, each with a link to that day on Today. */
export function BlockersDrawer({ schoolId, month, kind: first, onClose }: Props) {
  const { data, isLoading, error, refetch } = useGetMonthBlockersQuery({ schoolId, month: month.month });
  const [kind, setKind] = useState(first);

  const items = data?.items ?? [];
  const rows = kind === '' ? items : items.filter((i) => i.kind === kind);
  const total = month.blockers.reduce((n, b) => n + b.count, 0);

  const columns: Column<BlockerItemDto>[] = [
    {
      key: 'who',
      header: 'Staff',
      cell: (i) => (
        <span className={styles.cell}>
          <strong>{i.staffName}</strong>
        </span>
      ),
    },
    { key: 'date', header: 'Date', cell: (i) => i.dateText },
    { key: 'what', header: 'What', cell: (i) => <Badge tone="warning">{i.label}</Badge> },
    {
      key: 'open',
      header: 'Open',
      align: 'right',
      cell: (i) => (
        <Link className={styles.link} to={`/schools/${schoolId}/staff-attendance?date=${i.date}`}>
          Open this day
          <span className="sr-only">{` for ${i.staffName}, ${i.dateText}`}</span>
        </Link>
      ),
    },
  ];

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      title={`${month.label}: things to fix`}
      subtitle="Each of these stops the month from closing. Fix them on Today, then close the month."
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className={styles.stack}>
        <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
          {error && data && <Alert tone="danger">{errorMessage(error)}</Alert>}
          {data && items.length === 0 && <EmptyState title="Nothing to fix in this month." />}
          {data && items.length > 0 && (
            <>
              <Select
                label="Show"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                options={[{ value: '', label: `All (${total})` }, ...month.blockers.map((b) => ({ value: b.kind, label: `${b.label} (${b.count})` }))]}
              />
              <DataTable
                caption={`Things to fix in ${month.label}`}
                columns={columns}
                rows={rows}
                rowKey={(i) => `${i.kind}|${i.staffId ?? i.staffName}|${i.date}`}
                empty={<EmptyState title="Nothing of this kind to fix." />}
              />
              {items.length >= SHOWN_MAX && <p className={styles.small}>{`Showing the first ${SHOWN_MAX}. Fix these and look again.`}</p>}
            </>
          )}
        </QueryState>
      </div>
    </Drawer>
  );
}
