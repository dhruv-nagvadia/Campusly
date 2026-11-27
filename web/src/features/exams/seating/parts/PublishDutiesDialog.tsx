import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DutyDto, DutyRosterDto } from '@/api/dto/examSeating';
import { usePublishDutiesMutation } from '@/api/endpoints/examSeating';
import { Alert, Button, Checkbox, Modal, Select, useToast } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';
import { formatDate } from '@/lib/format';
import { dayText } from '../../sheet/sheetUi';
import { newKey, plural, unfilledOf } from '../seatingUi';
import styles from '../duties.module.css';

interface Props {
  schoolId: string;
  examId: string;
  roster: DutyRosterDto;
  open: boolean;
  /** The date tab that is open, if any: the dialog starts with it. */
  date: string | null;
  onClose: () => void;
}

/** a16 "Publish": the counts, the unfilled duties that need a "Publish anyway", what the teachers get and the proxy board line. */
export function PublishDutiesDialog({ schoolId, examId, roster, open, date, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Publish duties" size="md">
      <PublishBody schoolId={schoolId} examId={examId} roster={roster} date={date} onClose={onClose} />
    </Modal>
  );
}

/** Every duty of a sitting list, reserves too. */
const dutiesOf = (r: DutyRosterDto, date: string | 'all'): DutyDto[] =>
  r.sittings
    .filter((s) => date === 'all' || s.date === date)
    .flatMap((s) => [...s.rooms.flatMap((room) => room.duties), ...s.reserves])
    .filter((d) => d.status !== 'replaced');

function PublishBody({ schoolId, examId, roster, date, onClose }: Omit<Props, 'open'>) {
  const toast = useToast();
  const [publish, state] = usePublishDutiesMutation();
  const [scope, setScope] = useState<string>(date && roster.dates.some((d) => d.date === date) ? date : 'all');
  const [anyway, setAnyway] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(newKey);

  const duties = dutiesOf(roster, scope);
  const news = duties.filter((d) => d.status === 'assigned' && !d.published);
  const teachers = new Set(news.map((d) => d.staffId).filter(Boolean)).size;
  const unfilled = duties.filter((d) => d.status === 'unfilled').length;
  const first = news[0];
  const sample = first ? SEATING_TEXTS.dutyMessage(`${formatDate(first.date).replace(/ \d{4}$/, '')}, ${first.start} to ${first.end}`, first.roomName ?? 'reserve', first.classesText || 'all classes') : null;
  const why = !roster.can.publish ? (roster.readOnlyReason ?? 'You cannot publish duties.') : news.length === 0 ? SEATING_TEXTS.nothingToPublish : unfilled > 0 && !anyway ? 'Tick the box to publish with unfilled duties.' : null;

  const send = async (confirm: boolean) => {
    setProblem(null);
    try {
      const res = await publish({ schoolId, examId, body: { ...(scope === 'all' ? {} : { date: scope }), ...(confirm ? { confirm: true } : {}), clientRequestId: requestId } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setRequestId(newKey());
      const n = unfilledOf(e);
      if (n !== null) {
        setAnyway(false);
        setProblem(`${plural(n, 'duty', 'duties')} ${n === 1 ? 'is' : 'are'} still unfilled. Tick the box to publish anyway.`);
        return;
      }
      setProblem(isApiError(e) ? e.data.message : errorMessage(e));
    }
  };

  return (
    <div className={styles.dialog}>
      <Select
        label="What to publish"
        value={scope}
        options={[{ value: 'all', label: 'The whole exam' }, ...roster.dates.map((d) => ({ value: d.date, label: dayText(d.date) }))]}
        onChange={(e) => {
          setScope(e.target.value);
          setAnyway(false);
        }}
        disabled={state.isLoading}
      />
      <p className={styles.strong}>{`${plural(news.length, 'duty', 'duties')} to publish, for ${plural(teachers, 'teacher')}.`}</p>
      <p className={styles.small}>Each teacher gets one message that lists their new duties. A duty that was published before is not sent again.</p>
      {sample && (
        <p className={styles.sample} aria-label="An example of the message">
          {sample}
        </p>
      )}
      <p className={styles.small}>Their other periods appear on the proxy board as On duty.</p>
      {unfilled > 0 && (
        <>
          <Alert tone="warning">{`${plural(unfilled, 'duty', 'duties')} ${unfilled === 1 ? 'is' : 'are'} still unfilled. Publish anyway.`}</Alert>
          <Checkbox label="Publish with unfilled duties" checked={anyway} disabled={state.isLoading} onChange={(e) => setAnyway(e.target.checked)} />
        </>
      )}
      {problem && <Alert tone="danger">{problem}</Alert>}
      {why && !problem && <p className={styles.small}>{why}</p>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={state.isLoading}>
          Cancel
        </Button>
        <Button loading={state.isLoading} disabled={!!why} title={why ?? undefined} onClick={() => void send(unfilled > 0 && anyway)}>
          {`Publish ${plural(news.length, 'duty', 'duties')}`}
        </Button>
      </div>
    </div>
  );
}
