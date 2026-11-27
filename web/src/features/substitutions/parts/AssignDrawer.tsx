import { Star } from 'lucide-react';
import { useId, useState } from 'react';
import { baseApi } from '@/api/baseApi';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import { useAssignSubstituteMutation, useGetSubstituteCandidatesQuery } from '@/api/endpoints/substitutions';
import { useAppDispatch } from '@/app/hooks';
import { Alert, Badge, Button, Drawer, Radio, RadioGroup, Skeleton, TextArea, useToast } from '@/components/ui';
import { OVERRIDE_REASON_MAX, OVERRIDE_REASON_MIN } from '@/domain/substitution';
import { cn } from '@/lib/cn';
import { overrideReasonProblem } from '@/lib/validationSubstitution';
import { focusFirstError, serverFields } from '../../students/forms';
import styles from '../assign.module.css';

/** Flow 13e, screen E2. Open while `needKey` (`date|divisionId|slot`) is set. */
export interface AssignDrawerProps {
  schoolId: string;
  needKey: string | null;
  onClose: () => void;
}

export function AssignDrawer({ schoolId, needKey, onClose }: AssignDrawerProps) {
  if (!needKey) return null;
  return <AssignBody key={needKey} schoolId={schoolId} needKey={needKey} onClose={onClose} />;
}

interface Notice {
  message: string;
  locked: boolean;
}

function AssignBody({ schoolId, needKey, onClose }: { schoolId: string; needKey: string; onClose: () => void }) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const groupName = useId();
  const { data, isLoading, error, refetch } = useGetSubstituteCandidatesQuery({ schoolId, needKey }, { refetchOnMountOrArgChange: true });
  const [assign, { isLoading: sending }] = useAssignSubstituteMutation();

  const [picked, setPicked] = useState('');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [locked, setLocked] = useState(false);
  const [gone, setGone] = useState(false);
  /** People the server said are over a limit although the list did not mark them (the facts changed meanwhile). */
  const [forced, setForced] = useState<string[]>([]);

  const loadGone = isApiError(error) && error.data.code === 'NOT_AWAY';
  const current = data?.current ?? null;
  const period = data?.period;
  const chosen = data?.candidates.find((c) => c.staffId === picked);
  const needsReason = !!chosen && (chosen.needsOverride || forced.includes(chosen.staffId));
  const reasonProblem = needsReason ? overrideReasonProblem(reason) : null;
  const ready = !!chosen && !reasonProblem && !locked;

  const send = async (confirm: boolean) => {
    if (!chosen) return;
    setNotice(null);
    if (reasonProblem) {
      setReasonError(reasonProblem);
      focusFirstError();
      return;
    }
    try {
      const res = await assign({
        schoolId,
        body: { needKey, substituteId: chosen.staffId, ...(needsReason ? { overrideReason: reason.trim() } : {}), ...(confirm ? { confirm: true } : {}) },
      }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const code = errorCode(err);
      const message = errorMessage(err);
      if (code === 'CONFIRM_REPLACE') {
        setConfirming(true);
        return;
      }
      setConfirming(false);
      if (code === 'OVER_LIMIT') {
        setForced((f) => [...f, chosen.staffId]);
        setReasonError(serverFields(err)?.overrideReason ?? message);
        setNotice({ message, locked: false });
        focusFirstError();
        return;
      }
      if (code === 'MONTH_LOCKED') {
        setLocked(true);
        setNotice({ message, locked: true });
        return;
      }
      if (code === 'NOT_AWAY') {
        setGone(true);
        setNotice({ message, locked: false });
        dispatch(baseApi.util.invalidateTags(['Substitutions']));
        return;
      }
      setNotice({ message, locked: false });
      if (code === 'CANDIDATE_BUSY' || code === 'EXEMPT' || code === 'NOT_TEACHER' || code === 'ALREADY_ASSIGNED') {
        setPicked('');
        setReason('');
        void refetch();
      }
    }
  };

  const pick = (staffId: string) => {
    setPicked(staffId);
    setReasonError(undefined);
    setNotice(null);
    setConfirming(false);
  };

  const subtitle = period ? `${period.divisionLabel}${period.subject ? ` · ${period.subject}` : ''} · ${period.slotText} · ${period.timeText}${data ? ` · for ${data.absentName}` : ''}` : undefined;
  const title = current ? 'Change the substitute' : 'Assign a substitute';
  const done = gone || loadGone;

  const footer = done ? (
    <Button variant="secondary" onClick={onClose}>
      Close
    </Button>
  ) : confirming && chosen ? (
    <>
      <Button variant="secondary" onClick={() => setConfirming(false)} disabled={sending}>
        Back
      </Button>
      <Button loading={sending} onClick={() => void send(true)}>
        Replace
      </Button>
    </>
  ) : (
    <>
      <Button variant="secondary" onClick={onClose} disabled={sending}>
        Cancel
      </Button>
      <Button
        disabled={!ready}
        loading={sending}
        onClick={() => (current ? setConfirming(true) : void send(false))}
      >
        {chosen ? `${current ? 'Change to' : 'Assign'} ${chosen.name}` : current ? 'Change substitute' : 'Assign'}
      </Button>
    </>
  );

  return (
    <Drawer open onClose={onClose} size="md" locked={sending} title={title} subtitle={subtitle} footer={footer}>
      <div className={styles.body}>
        {isLoading && <Skeleton lines={8} />}

        {loadGone && <Alert tone="warning">{errorMessage(error)}</Alert>}
        {!data && !isLoading && error && !loadGone && (
          <Alert
            tone="danger"
            title="We could not load the teachers"
            action={
              <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                Try again
              </Button>
            }
          >
            {errorMessage(error)}
          </Alert>
        )}

        {notice && (
          <Alert tone={notice.locked ? 'warning' : 'danger'} title={notice.locked ? 'This month is closed' : undefined}>
            {notice.locked ? 'No change can be made on this day. Ask HR to reopen the month.' : notice.message}
          </Alert>
        )}

        {data && !loadGone && !gone && (
          <>
            <p className={styles.hint}>{`A teacher can take ${data.rules.maxPerDay} ${data.rules.maxPerDay === 1 ? 'proxy' : 'proxies'} a day and ${data.rules.maxPerWeek} a week.`}</p>
            {data.period.wholeDay && <p className={styles.hint}>This class has no period timetable. One teacher covers the whole day and it counts as 1 proxy.</p>}
            {current && (
              <Alert tone="info">
                {current.name
                  ? `Now covered by ${current.name}. Choosing someone else replaces them and tells both teachers.`
                  : 'Now covered another way. Choosing a teacher replaces that cover.'}
              </Alert>
            )}

            {confirming && chosen ? (
              <Alert tone="warning" title={`Replace ${current?.name ?? 'the cover now in place'} with ${chosen.name}?`}>
                {current?.name ? 'Both teachers are told.' : `${chosen.name} is told.`}
              </Alert>
            ) : data.candidates.length === 0 ? (
              <Alert tone="warning" title="No free teacher for this period.">
                Close this and use Choose another way: merge classes, library, PE or games, or supervised study.
              </Alert>
            ) : (
              <RadioGroup legend="Teachers who can take this period">
                <ul className={styles.list}>
                  {data.candidates.map((c) => {
                    const on = picked === c.staffId;
                    return (
                      <li key={c.staffId} className={cn(styles.option, on && styles.optionOn)}>
                        <Radio
                          name={groupName}
                          value={c.staffId}
                          checked={on}
                          disabled={sending || locked}
                          onChange={() => pick(c.staffId)}
                          label={
                            <span className={styles.who}>
                              <strong>{c.name}</strong>
                              <span className={styles.small}>{`${c.designation}${c.department ? `, ${c.department}` : ''}`}</span>
                              {c.starred && (
                                <Badge tone="success">
                                  <span className={styles.star}>
                                    <Star size={12} aria-hidden="true" />
                                    Suggested
                                  </span>
                                </Badge>
                              )}
                              {c.needsOverride && <Badge tone="warning">Over the limit</Badge>}
                              {c.warnings.map((w) => (
                                <Badge key={w} tone="warning">
                                  {w}
                                </Badge>
                              ))}
                            </span>
                          }
                          helper={c.needsOverride && c.overrideText ? `${c.reason}. ${c.overrideText}.` : c.reason}
                        />
                        {on && needsReason && (
                          <div className={styles.reasonBox}>
                            <TextArea
                              label={`Reason for passing the limit for ${c.name}`}
                              required
                              rows={3}
                              value={reason}
                              onChange={(e) => {
                                setReason(e.target.value);
                                setReasonError(undefined);
                              }}
                              error={reasonError}
                              helper={`${OVERRIDE_REASON_MIN} to ${OVERRIDE_REASON_MAX} characters (${reason.trim().length} written). It is logged.`}
                              disabled={sending || locked}
                            />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </RadioGroup>
            )}

            {!confirming && data.more > 0 && <p className={styles.small}>{`${data.more} more ${data.more === 1 ? 'teacher is' : 'teachers are'} free but not shown.`}</p>}

            {!confirming && data.unavailable.length > 0 && (
              <section className={styles.body} aria-label="Not free at this time">
                <h3 className={styles.sectionTitle}>Not free at this time</h3>
                <ul className={styles.busy}>
                  {data.unavailable.map((u) => (
                    <li key={u.staffId} className={styles.busyItem}>
                      <strong>{u.name}</strong>
                      <span className={styles.small}>{`${u.reason}. Cannot be picked.`}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {!confirming && data.candidates.length > 0 && !chosen && <p className={styles.hint}>Pick a teacher to continue.</p>}
            {!confirming && chosen && needsReason && reasonProblem && <p className={styles.hint}>{`Write a reason of ${OVERRIDE_REASON_MIN} to ${OVERRIDE_REASON_MAX} characters to choose ${chosen.name}.`}</p>}
            {locked && <p className={styles.hint}>This month is closed. Ask HR to reopen it.</p>}
          </>
        )}
      </div>
    </Drawer>
  );
}
