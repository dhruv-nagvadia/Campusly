import { LogIn, LogOut, MapPin, WifiOff } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router-dom';
import type { PunchCardDto } from '@/api/dto/staffAttendance';
import { Alert, Badge, Button, Modal, type BadgeTone } from '@/components/ui';
import { PHONE_LOCATION_LABELS, type PhoneLocation } from '@/domain/staffAttendance';
import { DayStatusChip, NONE, timeText } from '../myAttendanceUi';
import { usePunch } from '../usePunch';
import styles from '../punchCard.module.css';

const PHONE_LINE: Record<PhoneLocation, { text: string; tone: BadgeTone }> = {
  inside: { text: 'You are inside the school campus', tone: 'success' },
  outside: { text: 'You are outside the school campus', tone: 'warning' },
  off: { text: 'Location is off. Turn it on to punch.', tone: 'warning' },
  fake: { text: 'A fake location is on.', tone: 'danger' },
};

interface Props {
  schoolId: string;
  card: PunchCardDto;
  /** On Home: when the day is blocked the buttons are not drawn and this link opens My attendance instead. */
  openTo?: string;
}

/**
 * The punch card of the person: status, In and Out, the phone line, Punch in and Punch out, and every message that goes with a press.
 * One component for My attendance (D1) and the Home card (D3), so they behave the same.
 */
export function PunchCardBody({ schoolId, card, openTo }: Props) {
  const p = usePunch(schoolId, card);
  const reasonId = useId();
  const blocked = card.blocked;
  const hideButtons = !!blocked && !!openTo;

  const reasons: string[] = [];
  if (blocked) {
    reasons.push(blocked);
  } else {
    if (!p.canIn && card.inTime) reasons.push(`You punched in at ${card.inTime}.`);
    else if (!p.canIn && p.queuedIn) reasons.push('Your punch in is saved on your phone.');
    if (!p.canOut && p.canIn) reasons.push('Punch in first.');
    if (!p.canOut && !p.canIn && !card.inTime && !p.queuedIn && !card.dayNote) reasons.push('Punch is not open for this day.');
  }

  const line = PHONE_LINE[p.phone.location];

  return (
    <div className={styles.stack}>
      <div className={styles.summary}>
        <div className={styles.chips}>
          <DayStatusChip status={card.status} text={card.statusText} />
          {card.lateMin > 0 && card.status !== 'Late' && <span className={styles.small}>{`Late by ${card.lateMin} min`}</span>}
          {card.flags.map((f) => (
            <Badge key={f} tone={f === 'Out missing' || f === 'Needs review' ? 'warning' : 'neutral'}>
              {f}
            </Badge>
          ))}
        </div>
        <dl className={styles.times}>
          <div className={styles.time}>
            <dt>In</dt>
            <dd>{timeText(card.inTime)}</dd>
          </div>
          <div className={styles.time}>
            <dt>Out</dt>
            <dd>{timeText(card.outTime)}</dd>
          </div>
          <div className={styles.time}>
            <dt>Shift</dt>
            <dd>{card.shiftName ? `${card.shiftName}, ${card.shiftText ?? NONE}` : 'No shift'}</dd>
          </div>
        </dl>
      </div>

      {card.dayNote && <p className={styles.note}>{card.dayNote}</p>}

      {card.appPunch && (
        <div className={styles.phone}>
          <MapPin size={16} aria-hidden="true" />
          <span>{line.text}</span>
          <Badge tone={line.tone}>{PHONE_LOCATION_LABELS[p.phone.location]}</Badge>
          {!p.phone.online && (
            <Badge tone="warning">
              <WifiOff size={12} aria-hidden="true" /> No network
            </Badge>
          )}
        </div>
      )}

      {hideButtons ? (
        <div className={styles.stack}>
          <p className={styles.reason}>{blocked}</p>
          {openTo && (
            <div>
              <Link to={openTo} className={styles.link}>
                Open my attendance
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.stack}>
          <div className={styles.buttons}>
            <Button
              size="lg"
              iconLeft={<LogIn size={18} aria-hidden="true" />}
              loading={p.pending === 'in'}
              disabled={!p.canIn || p.busy}
              aria-describedby={reasons.length > 0 ? reasonId : undefined}
              onClick={() => p.press('in')}
            >
              Punch in
            </Button>
            <Button
              size="lg"
              variant="secondary"
              iconLeft={<LogOut size={18} aria-hidden="true" />}
              loading={p.pending === 'out'}
              disabled={!p.canOut || p.busy}
              aria-describedby={reasons.length > 0 ? reasonId : undefined}
              onClick={() => p.press('out')}
            >
              Punch out
            </Button>
          </div>
          {reasons.length > 0 && (
            <ul id={reasonId} className={styles.reasons}>
              {reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {p.error && (
        <Alert
          tone="danger"
          action={
            <Button size="sm" variant="secondary" onClick={p.dismissError}>
              Dismiss
            </Button>
          }
        >
          {p.error}
        </Alert>
      )}

      {p.notice && <Alert tone="info">{p.notice}</Alert>}
      {p.queued > 0 && (
        <p className={styles.queue} role="status">
          {`${p.queued} waiting to send`}
        </p>
      )}
      {p.sendError && (
        <Alert
          tone="danger"
          title="The waiting punches were not sent"
          action={
            <Button size="sm" variant="secondary" onClick={p.retrySend}>
              Try again
            </Button>
          }
        >
          {p.sendError}
        </Alert>
      )}

      <Modal
        open={p.confirmAction !== null}
        onClose={p.cancelConfirm}
        locked={p.busy}
        title="Punch again?"
        description="You punched a moment ago. Punch again?"
        footer={
          <>
            <Button variant="secondary" onClick={p.cancelConfirm} disabled={p.busy}>
              Cancel
            </Button>
            <Button loading={p.busy} onClick={p.confirmPunch}>
              Punch again
            </Button>
          </>
        }
      />
    </div>
  );
}
