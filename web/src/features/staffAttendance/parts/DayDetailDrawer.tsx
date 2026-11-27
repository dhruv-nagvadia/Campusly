import { useId } from 'react';
import { Badge, Button, Drawer, KeyValueList, type KeyValueItem } from '@/components/ui';
import type { MyAttendanceDto, MyDayDto } from '@/api/dto/staffAttendance';
import { dateLabel } from '@/domain/attendance';
import { DayStatusChip, RegStatusChip, hoursText, missedPunchReason, timeText } from '../myAttendanceUi';
import styles from '../myAttendance.module.css';

interface Props {
  day: MyDayDto;
  my: MyAttendanceDto;
  onMissedPunch: (date: string) => void;
  onClose: () => void;
}

/** Flow 13d, screen D1: one day of the month in full, with the way to send a missed punch for it. */
export function DayDetailDrawer({ day, my, onMissedPunch, onClose }: Props) {
  const reasonId = useId();
  const today = my.today?.date ?? '';
  const reason = missedPunchReason(day, my, today);
  const working = day.kind === 'working';
  const items: KeyValueItem[] = [
    { label: 'Status', value: day.status ? <DayStatusChip status={day.status} text={day.statusText} /> : (day.note ?? 'No attendance for this day') },
    { label: 'In', value: timeText(day.inTime) },
    { label: 'Out', value: timeText(day.outTime) },
    { label: 'Hours worked', value: hoursText(day.hours) },
  ];
  if (day.lateMin > 0) items.push({ label: 'Late by', value: `${day.lateMin} min` });
  if (day.leaveCode) items.push({ label: 'Leave type', value: day.leaveCode });
  if (day.status && day.note) items.push({ label: 'Day', value: day.note });
  items.push({
    label: 'Flags',
    value:
      day.flags.length > 0 ? (
        <span className={styles.chipRow}>
          {day.flags.map((f) => (
            <Badge key={f} tone={f === 'Out missing' || f === 'Needs review' ? 'warning' : 'neutral'}>
              {f}
            </Badge>
          ))}
        </span>
      ) : (
        'None'
      ),
  });
  if (day.regularisation) items.push({ label: 'Missed punch request', value: <RegStatusChip status={day.regularisation} /> });

  return (
    <Drawer
      open
      onClose={onClose}
      title={dateLabel(day.date)}
      subtitle={day.note ?? undefined}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className={styles.stack}>
        <KeyValueList items={items} />
        {working && (
          <div className={styles.stackTight}>
            <div>
              <Button disabled={reason !== null} aria-describedby={reason ? reasonId : undefined} onClick={() => onMissedPunch(day.date)}>
                Missed punch
              </Button>
            </div>
            {reason && (
              <p id={reasonId} className={styles.reasonLine}>
                {reason}
              </p>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
}
