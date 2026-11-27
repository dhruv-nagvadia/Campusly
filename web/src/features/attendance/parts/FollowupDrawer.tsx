import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { FollowupDto, FollowupGuardianDto } from '@/api/dto/attendanceLeave';
import {
  useCloseFollowupMutation,
  useLogFollowupCallMutation,
} from '@/api/endpoints/attendanceLeave';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Drawer,
  Modal,
  Radio,
  RadioGroup,
  Select,
  TextArea,
  useToast,
} from '@/components/ui';
import {
  CALL_OUTCOMES,
  FOLLOW_NOTE_MAX,
  FOLLOWUP_CLOSE_LABELS,
  MANUAL_CLOSE_REASONS,
  NOT_REACHABLE_HINT,
  OUTCOME_LABELS,
  type CallOutcome,
} from '@/domain/attendanceLeave';
import { closeFollowupSchema, logCallSchema } from '@/lib/validationLeaveStudent';
import { FollowupLevelBadge, followupLevelTone } from './FollowupBadges';
import styles from '../followups.module.css';

interface Props {
  schoolId: string;
  followup: FollowupDto;
  /** The follow-up as the server returned it after a change, so the drawer keeps showing it when it leaves the tab. */
  onChanged: (f: FollowupDto) => void;
  onClose: () => void;
}

type Errors = Partial<Record<'text' | 'outcome' | 'reason', string>>;

const NO_LOG_REASON = 'Your role cannot log calls for this child.';
const NO_CLOSE_REASON = 'Your role cannot close this follow-up.';

function Guardian({
  label,
  g,
  empty,
}: {
  label: string;
  g: FollowupGuardianDto | null;
  empty: string;
}) {
  return (
    <li className={styles.guardian}>
      <span className={styles.guardianLabel}>{label}</span>
      {g ? (
        <>
          <strong>{g.name}</strong>
          <span>{`${g.relation} · ${g.mobile}`}</span>
        </>
      ) : (
        <span className={styles.small}>{empty}</span>
      )}
    </li>
  );
}

/** Flow 13c, screen C4: the notes of a follow-up, a new call note, and closing by hand. */
export function FollowupDrawer({ schoolId, followup: f, onChanged, onClose }: Props) {
  const toast = useToast();
  const [logCall, { isLoading: logging }] = useLogFollowupCallMutation();
  const [closeIt, { isLoading: closing }] = useCloseFollowupMutation();

  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<'' | CallOutcome>('');
  const [reason, setReason] = useState<string>('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const closed = f.status === 'closed';
  const busy = logging || closing;
  const logOff = !f.can.log || closed;
  const closeOff = !f.can.close || closed;

  const submitCall = async () => {
    setFormError(null);
    const parsed = logCallSchema.safeParse({ text, outcome });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === 'text' || key === 'outcome') && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setErrors({});
    try {
      const r = await logCall({ schoolId, followupId: f.id, body: parsed.data }).unwrap();
      onChanged(r);
      setText('');
      setOutcome('');
      toast(
        parsed.data.outcome === 'not_reachable'
          ? `Call logged. ${NOT_REACHABLE_HINT}`
          : 'Call logged.',
      );
    } catch (err) {
      const fields = isApiError(err) ? err.data.fields : undefined;
      if (fields && Object.keys(fields).length > 0) {
        const next: Errors = {};
        if (fields.text) next.text = fields.text;
        if (fields.outcome) next.outcome = fields.outcome;
        setErrors(next);
        if (Object.keys(next).length === 0) setFormError(errorMessage(err));
      } else setFormError(errorMessage(err));
    }
  };

  const askClose = () => {
    setCloseError(null);
    const parsed = closeFollowupSchema.safeParse({ reason });
    if (!parsed.success) {
      setErrors((e) => ({ ...e, reason: parsed.error.issues[0]?.message ?? 'Choose a reason' }));
      return;
    }
    setErrors((e) => ({ ...e, reason: undefined }));
    setConfirming(true);
  };

  const confirmClose = async () => {
    const parsed = closeFollowupSchema.safeParse({ reason });
    if (!parsed.success) return;
    try {
      const r = await closeIt({ schoolId, followupId: f.id, body: parsed.data }).unwrap();
      onChanged(r);
      setConfirming(false);
      setReason('');
      toast('Follow-up closed.');
    } catch (err) {
      setConfirming(false);
      setCloseError(errorMessage(err));
    }
  };

  const secondShown = outcome === 'not_reachable';

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        size="lg"
        locked={busy}
        title={f.studentName}
        subtitle={`${f.divisionLabel} · ${f.statusLabel}`}
      >
        <div className={styles.formStack}>
          <div className={styles.section}>
            <div className={styles.badges}>
              <FollowupLevelBadge followup={f} />
              {f.escalated && <Badge tone="danger">Escalated</Badge>}
              {closed && <Badge tone="neutral">{f.closedLabel ?? 'Closed'}</Badge>}
            </div>
            <dl className={styles.facts}>
              <div>
                <dt>Absent since</dt>
                <dd>{f.sinceText}</dd>
              </div>
              <div>
                <dt>Days in a row</dt>
                <dd>{f.days}</dd>
              </div>
              <div>
                <dt>Owner</dt>
                <dd>{f.ownerName ?? '-'}</dd>
              </div>
              <div>
                <dt>Opened</dt>
                <dd>{f.createdText}</dd>
              </div>
            </dl>
            <p className={styles.small}>Student, dates, level and owner cannot be changed here.</p>
            {f.level === 3 && (
              <Alert
                tone={followupLevelTone(f.level)}
                title="Review enrolment"
                action={
                  f.reviewHref ? (
                    <ButtonLink size="sm" variant="secondary" to={f.reviewHref}>
                      Review enrolment
                    </ButtonLink>
                  ) : undefined
                }
              >
                {f.reviewHref
                  ? 'This child has been absent for a long time. Open the profile to decide on Change status. Campusly never marks a child as left by itself.'
                  : 'This child has been absent for a long time. The Principal reviews the enrolment.'}
              </Alert>
            )}
          </div>

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Guardians</h3>
            <ul className={styles.guardians}>
              <Guardian label="Primary guardian" g={f.primary} empty="No guardian on record." />
              <Guardian label="Second contact" g={f.second} empty="No second contact on record." />
            </ul>
          </div>

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Calls</h3>
            {f.notes.length === 0 ? (
              <p className={styles.empty}>No calls logged yet.</p>
            ) : (
              <ol className={styles.timeline} aria-label="Calls in order">
                {f.notes.map((n) => (
                  <li key={n.id} className={styles.timelineItem}>
                    <div className={styles.timelineHead}>
                      <Badge tone={n.outcome === 'not_reachable' ? 'warning' : 'success'}>
                        {n.outcomeLabel}
                      </Badge>
                      <span className={styles.small}>{`${n.byName} · ${n.atText}`}</span>
                    </div>
                    <p className={styles.timelineText}>{n.text}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <form
            noValidate
            className={styles.section}
            aria-label="Log call"
            onSubmit={(e) => {
              e.preventDefault();
              void submitCall();
            }}
          >
            <h3 className={styles.sectionTitle}>Log call</h3>
            {closed && (
              <Alert tone="info">{`This follow-up is closed${f.closedLabel ? ` (${f.closedLabel})` : ''}. It is read only.`}</Alert>
            )}
            {!closed && !f.can.log && <Alert tone="warning">{NO_LOG_REASON}</Alert>}
            {formError && (
              <Alert
                tone="danger"
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void submitCall()}
                    disabled={logging}
                  >
                    Try again
                  </Button>
                }
              >
                {formError}
              </Alert>
            )}
            <RadioGroup
              legend="What happened"
              inline
              {...(errors.outcome ? { error: errors.outcome } : {})}
            >
              {CALL_OUTCOMES.map((o) => (
                <Radio
                  key={o}
                  name="outcome"
                  label={OUTCOME_LABELS[o]}
                  value={o}
                  checked={outcome === o}
                  disabled={logOff || logging}
                  onChange={() => {
                    setOutcome(o);
                    setErrors((er) => ({ ...er, outcome: undefined }));
                  }}
                />
              ))}
            </RadioGroup>
            {secondShown && !logOff && (
              <Alert tone="info">
                {NOT_REACHABLE_HINT}
                {f.second
                  ? ` ${f.second.name} (${f.second.relation}), ${f.second.mobile}.`
                  : ' There is no second contact on record.'}
              </Alert>
            )}
            <TextArea
              label="Note"
              required
              rows={3}
              maxLength={FOLLOW_NOTE_MAX}
              value={text}
              disabled={logOff || logging}
              onChange={(e) => {
                setText(e.target.value);
                setErrors((er) => ({ ...er, text: undefined }));
              }}
              error={errors.text}
              helper={
                logOff
                  ? closed
                    ? 'A closed follow-up is read only.'
                    : NO_LOG_REASON
                  : `1 to ${FOLLOW_NOTE_MAX} characters (${text.trim().length} written)`
              }
            />
            <div className={styles.actionsRow}>
              <Button
                type="submit"
                loading={logging}
                disabled={logOff || closing}
                title={
                  logOff ? (closed ? 'A closed follow-up is read only.' : NO_LOG_REASON) : undefined
                }
              >
                Log call
              </Button>
            </div>
          </form>

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Close follow-up</h3>
            {closeError && <Alert tone="danger">{closeError}</Alert>}
            {!closed && !f.can.close && <Alert tone="warning">{NO_CLOSE_REASON}</Alert>}
            <p className={styles.small}>
              It also closes by itself when the child returns or a leave starts.
            </p>
            <Select
              label="Reason"
              value={reason}
              disabled={closeOff || closing}
              placeholder="Choose a reason"
              onChange={(e) => {
                setReason(e.target.value);
                setErrors((er) => ({ ...er, reason: undefined }));
              }}
              options={MANUAL_CLOSE_REASONS.map((r) => ({
                value: r,
                label: FOLLOWUP_CLOSE_LABELS[r],
              }))}
              error={errors.reason}
              helper={
                closeOff
                  ? closed
                    ? 'A closed follow-up is read only.'
                    : NO_CLOSE_REASON
                  : undefined
              }
            />
            <div className={styles.actionsRow}>
              <Button
                variant="secondary"
                disabled={closeOff || logging}
                loading={closing}
                onClick={askClose}
                title={
                  closeOff
                    ? closed
                      ? 'A closed follow-up is read only.'
                      : NO_CLOSE_REASON
                    : undefined
                }
              >
                Close follow-up
              </Button>
            </div>
          </div>
        </div>
      </Drawer>
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        locked={closing}
        title="Close this follow-up?"
        description={`${f.studentName} will no longer show under To call or Parent contacted. The reason is ${FOLLOWUP_CLOSE_LABELS[reason as 'by_staff' | 'left_school']?.toLowerCase() ?? 'not chosen'}.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={closing}>
              Cancel
            </Button>
            <Button loading={closing} onClick={() => void confirmClose()}>
              Close follow-up
            </Button>
          </>
        }
      />
    </>
  );
}
