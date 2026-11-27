import { useId, useState } from 'react';
import { baseApi } from '@/api/baseApi';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { MergeChoiceDto } from '@/api/dto/substitutions';
import { useChooseFallbackMutation, useGetFallbackOptionsQuery } from '@/api/endpoints/substitutions';
import { useAppDispatch } from '@/app/hooks';
import { Alert, Button, Checkbox, Modal, Radio, RadioGroup, Select, Skeleton, useToast } from '@/components/ui';
import type { FallbackType } from '@/domain/substitution';
import { cn } from '@/lib/cn';
import styles from '../fallback.module.css';

/** Flow 13e, screen E3. Open while `needKey` (`date|divisionId|slot`) is set. */
export interface FallbackModalProps {
  schoolId: string;
  needKey: string | null;
  onClose: () => void;
}

export function FallbackModal({ schoolId, needKey, onClose }: FallbackModalProps) {
  if (!needKey) return null;
  return <FallbackBody key={needKey} schoolId={schoolId} needKey={needKey} onClose={onClose} />;
}

const studentsText = (n: number): string => `${n} ${n === 1 ? 'student' : 'students'}`;

function mergeLabel(m: MergeChoiceDto, limit: number): string {
  const teacher = m.teacherName ? `, teacher ${m.teacherName}` : '';
  return `${m.label}${teacher} · ${studentsText(m.students)}, ${m.combined} together${m.combined > limit ? `, above the limit of ${limit}` : ''}`;
}

function FallbackBody({ schoolId, needKey, onClose }: { schoolId: string; needKey: string; onClose: () => void }) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const groupName = useId();
  const { data, isLoading, error, refetch } = useGetFallbackOptionsQuery({ schoolId, needKey }, { refetchOnMountOrArgChange: true });
  const [choose, { isLoading: sending }] = useChooseFallbackMutation();

  const [type, setType] = useState<FallbackType | ''>('');
  const [mergeId, setMergeId] = useState('');
  const [supervisorId, setSupervisorId] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  /** The division the server said is too large although the list did not (the numbers changed meanwhile). */
  const [serverLarge, setServerLarge] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [gone, setGone] = useState(false);

  const loadGone = isApiError(error) && error.data.code === 'NOT_AWAY';
  const option = data?.options.find((o) => o.type === type);
  const choice = option?.merges.find((m) => m.divisionId === mergeId);
  const limit = data?.mergeLimit ?? 0;
  const tooLarge = !!choice && (choice.combined > limit || serverLarge === choice.divisionId);
  const noWay = !!data && data.options.every((o) => !o.available);

  const missing = locked
    ? 'This month is closed. Ask HR to reopen it.'
    : type === ''
      ? 'Pick an option to continue.'
      : type === 'Merge' && mergeId === ''
        ? 'Pick the division that will take the class.'
        : tooLarge && !confirmed
          ? 'Tick the box to confirm the merge.'
          : null;

  const reset = () => {
    setMergeId('');
    setSupervisorId('');
    setConfirmed(false);
    setNotice(null);
  };

  const send = async () => {
    if (type === '' || missing) return;
    setNotice(null);
    try {
      const res = await choose({
        schoolId,
        body: {
          needKey,
          type,
          ...(type === 'Merge' ? { receivingDivisionId: mergeId } : supervisorId ? { supervisorId } : {}),
          ...(tooLarge ? { confirm: true } : {}),
        },
      }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const code = errorCode(err);
      const message = errorMessage(err);
      if (code === 'TOO_LARGE') {
        setServerLarge(mergeId);
        setConfirmed(false);
        return;
      }
      if (code === 'MONTH_LOCKED') {
        setLocked(true);
        setNotice(message);
        return;
      }
      if (code === 'NOT_AWAY') {
        setGone(true);
        setNotice(message);
        dispatch(baseApi.util.invalidateTags(['Substitutions']));
        return;
      }
      setNotice(message);
      if (code === 'NO_FALLBACK' || code === 'CANDIDATE_BUSY') {
        setMergeId('');
        setSupervisorId('');
        void refetch();
      }
    }
  };

  const period = data?.period;
  const description = period ? `${period.divisionLabel} · ${period.slotText} · ${period.timeText}. These options need no substitute teacher.` : undefined;
  const done = gone || loadGone || noWay;

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      locked={sending}
      title="Choose another way to cover this period"
      description={description}
      footer={
        done ? (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={sending}>
              Cancel
            </Button>
            <Button disabled={missing !== null} loading={sending} onClick={() => void send()}>
              Use this option
            </Button>
          </>
        )
      }
    >
      <div className={styles.body}>
        {isLoading && <Skeleton lines={8} />}

        {loadGone && <Alert tone="warning">{errorMessage(error)}</Alert>}
        {!data && !isLoading && error && !loadGone && (
          <Alert
            tone="danger"
            title="We could not load the options"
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
          <Alert tone={locked ? 'warning' : 'danger'} title={locked ? 'This month is closed' : undefined}>
            {locked ? 'No change can be made on this day. Ask HR to reopen the month.' : notice}
          </Alert>
        )}

        {data && !loadGone && !gone && (
          <>
            {data.period.state !== 'Open' && data.period.coverText && <Alert tone="info">{`Now: ${data.period.coverText}. Choosing an option here replaces it.`}</Alert>}

            {noWay ? (
              <Alert tone="warning" title="No other way to cover this period.">
                Close this and assign a teacher, or ask the Principal.
              </Alert>
            ) : (
              <RadioGroup legend="How will the class be covered?">
                <ul className={styles.list}>
                  {data.options.map((o) => {
                    const on = type === o.type;
                    return (
                      <li key={o.type} className={cn(styles.option, on && styles.optionOn, !o.available && styles.optionOff)}>
                        <Radio
                          name={groupName}
                          value={o.type}
                          label={o.label}
                          helper={o.hint}
                          checked={on}
                          disabled={!o.available || sending || locked}
                          onChange={() => {
                            setType(o.type);
                            reset();
                          }}
                        />
                        {o.warning && <p className={styles.note}>{o.available ? `Note: ${o.warning}` : `Not available: ${o.warning}`}</p>}
                      </li>
                    );
                  })}
                </ul>
              </RadioGroup>
            )}

            {option?.type === 'Merge' && option.available && (
              <>
                <Select
                  label="Which division will take the class?"
                  required
                  placeholder="Choose a division"
                  value={mergeId}
                  options={option.merges.map((m) => ({ value: m.divisionId, label: mergeLabel(m, limit) }))}
                  onChange={(e) => {
                    setMergeId(e.target.value);
                    setConfirmed(false);
                    setNotice(null);
                  }}
                  disabled={sending || locked}
                />
                {tooLarge && choice && (
                  <Alert tone="warning" title="This is a large class">
                    {`Together that is ${choice.combined} students, above the limit of ${limit}.`}
                  </Alert>
                )}
                {tooLarge && <Checkbox label="I understand and want to merge anyway" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={sending || locked} />}
              </>
            )}

            {option && option.type !== 'Merge' && (
              <Select
                label="Who will look after the class? (optional)"
                value={supervisorId}
                options={[{ value: '', label: 'Decide later' }, ...option.supervisors.map((s) => ({ value: s.id, label: `${s.name}, ${s.designation}` }))]}
                onChange={(e) => setSupervisorId(e.target.value)}
                disabled={sending || locked}
              />
            )}

            {!noWay && missing && <p className={styles.hint}>{missing}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
