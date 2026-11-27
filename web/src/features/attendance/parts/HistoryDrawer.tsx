import { useMemo } from 'react';
import { useGetRegisterHistoryQuery } from '@/api/endpoints/attendance';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, Drawer, EmptyState, type BadgeTone } from '@/components/ui';
import { dateLabel, type HistoryKind } from '@/domain/attendance';
import styles from '../register.module.css';

interface Props {
  schoolId: string;
  divisionId: string;
  date: string;
  label: string;
  onClose: () => void;
}

const KIND_TONE: Record<HistoryKind, BadgeTone> = { first: 'success', edit: 'neutral', late_edit: 'warning', correction: 'info', leave: 'info' };

/** Flow 13b, screen B2: what changed on a register, newest first. A register and its history are never deleted. */
export function HistoryDrawer({ schoolId, divisionId, date, label, onClose }: Props) {
  const { data, isLoading, error, refetch } = useGetRegisterHistoryQuery({ schoolId, divisionId, date });
  const items = useMemo(() => [...(data?.items ?? [])].sort((a, b) => b.at - a.at), [data]);
  return (
    <Drawer open onClose={onClose} title="History" subtitle={`${label} · ${dateLabel(date)}`}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {items.length === 0 ? (
          <EmptyState title="No history yet">Changes to this register will be listed here.</EmptyState>
        ) : (
          <ol className={styles.history} aria-label="Changes, newest first">
            {items.map((h) => (
              <li key={h.id} className={styles.historyItem}>
                <div className={styles.historyHead}>
                  <span className={styles.historyTime}>{h.atText}</span>
                  <Badge tone={KIND_TONE[h.kind]}>{h.kindLabel}</Badge>
                  {h.requestNo && <Badge tone="accent">{h.requestNo}</Badge>}
                </div>
                <p className={styles.historyLine}>
                  <strong>{h.studentName}</strong>
                  {`: ${h.from} to ${h.to}`}
                </p>
                <p className={styles.small}>{`${h.byName} (${h.role})`}</p>
                {h.reason && <p className={styles.small}>{`Reason: ${h.reason}`}</p>}
              </li>
            ))}
          </ol>
        )}
      </QueryState>
    </Drawer>
  );
}
