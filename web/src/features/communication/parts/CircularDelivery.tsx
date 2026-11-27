import { Link } from 'react-router-dom';
import type { CircularDetailDto } from '@/api/dto/communication';
import { Card, ProgressBar } from '@/components/ui';
import { timeText } from '@/domain/communication';
import { formatDate } from '@/lib/format';
import styles from '../circularDetail.module.css';

const dayTime = (at: number): string => `${formatDate(at)}, ${timeText(at)}`;

/** The delivery summary, the split by channel and the steps with their due times. */
export function CircularDelivery({ data, schoolId }: { data: CircularDetailDto; schoolId: string }) {
  const { delivery } = data;
  const split: { label: string; value: number }[] = [
    { label: 'App', value: delivery.byChannel.app },
    { label: 'WhatsApp', value: delivery.byChannel.whatsapp },
    { label: 'SMS', value: delivery.byChannel.sms },
    { label: 'Email', value: delivery.byChannel.email },
    { label: 'Not yet read', value: delivery.byChannel.notRead },
  ];
  const percent = delivery.families > 0 ? Math.floor((delivery.read * 100) / delivery.families) : null;
  return (
    <Card title="Delivery">
      <div className={styles.stack}>
        <p className={styles.summary}>{delivery.summary}</p>
        {percent !== null && <ProgressBar value={percent} max={100} label="Families who have read it" tone="success" />}
        <ul className={styles.split} aria-label="Read by channel">
          {split.map((s) => (
            <li key={s.label} className={styles.splitItem}>
              <span className={styles.small}>{s.label}</span>
              <span className={styles.splitValue}>{s.value}</span>
            </li>
          ))}
        </ul>
        {delivery.notDelivered > 0 && (
          <p className={styles.body}>
            {`${delivery.notDelivered} ${delivery.notDelivered === 1 ? 'family' : 'families'} could not be reached. `}
            <Link to={`/schools/${schoolId}/communication/undelivered?circularId=${data.id}`}>See who</Link>
          </p>
        )}
        <p className={styles.small}>
          {`Reminders: ${delivery.reminders.sent} of ${delivery.reminders.max} sent.`}
          {delivery.reminders.nextAt ? ` The next one can go at ${timeText(delivery.reminders.nextAt)}.` : ''}
        </p>
      </div>
    </Card>
  );
}

export function CircularSteps({ data }: { data: CircularDetailDto }) {
  if (data.steps.length === 0) return null;
  return (
    <Card title="Steps">
      <ol className={styles.steps} aria-label="Delivery steps">
        {data.steps.map((s, i) => (
          <li key={`${s.key}-${i}`} className={`${styles.step} ${s.doneAt ? styles.stepDone : s.held ? styles.stepHeld : ''}`}>
            <span className={styles.stepHead}>{s.label}</span>
            {s.doneAt ? (
              <span className={styles.small}>{`Done ${dayTime(s.doneAt)}: ${s.sent} sent${s.failed > 0 ? `, ${s.failed} failed` : ''}`}</span>
            ) : (
              <span className={styles.small}>{`Due ${dayTime(s.dueAt)}`}</span>
            )}
            {s.held && !s.doneAt && <span className={styles.small}>Held until quiet hours end.</span>}
          </li>
        ))}
      </ol>
    </Card>
  );
}
