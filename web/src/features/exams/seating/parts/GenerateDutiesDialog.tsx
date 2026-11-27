import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DutyGenerateMode, DutyGenerateResultDto, DutyRosterDto } from '@/api/dto/examSeating';
import { useGenerateDutiesMutation } from '@/api/endpoints/examSeating';
import { Alert, Button, Checkbox, Modal, Radio, RadioGroup, Select } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';
import { dayText } from '../../sheet/sheetUi';
import { newKey, plural } from '../seatingUi';
import styles from '../duties.module.css';

interface Props {
  schoolId: string;
  examId: string;
  roster: DutyRosterDto;
  open: boolean;
  onClose: () => void;
}

/** a16 "Make duties": all sittings or chosen ones, Fill or Make them all again, reserves per sitting. The result line says what was made. */
export function GenerateDutiesDialog({ schoolId, examId, roster, open, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Make duties" size="md">
      <GenerateBody schoolId={schoolId} examId={examId} roster={roster} onClose={onClose} />
    </Modal>
  );
}

function GenerateBody({ schoolId, examId, roster, onClose }: Omit<Props, 'open'>) {
  const [generate, state] = useGenerateDutiesMutation();
  const open = roster.sittings.filter((s) => !s.over);
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [mode, setMode] = useState<DutyGenerateMode>('fill');
  const [reserves, setReserves] = useState(String(roster.limits.reservesDefault));
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<DutyGenerateResultDto | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(newKey);

  const chosen = all ? open : open.filter((s) => picked.includes(s.key));
  const publishedInside = chosen.reduce((n, s) => n + s.summary.published, 0);
  const needsConfirm = mode === 'redo' && publishedInside > 0;
  const why = !roster.can.generate
    ? (roster.readOnlyReason ?? 'You cannot make duties.')
    : open.length === 0
      ? 'Every sitting is over.'
      : chosen.length === 0
        ? 'Choose at least one sitting.'
        : needsConfirm && !confirm
          ? 'Tick the box to replace the published duties.'
          : null;

  const send = async () => {
    setProblem(null);
    try {
      const res = await generate({
        schoolId,
        examId,
        body: { ...(all ? {} : { sittingKeys: chosen.map((s) => s.key) }), mode, reserves: Number(reserves), ...(needsConfirm ? { confirm: true } : {}), clientRequestId: requestId },
      }).unwrap();
      setResult(res);
    } catch (e) {
      setRequestId(newKey());
      setProblem(isApiError(e) ? e.data.message : errorMessage(e));
    }
  };

  if (result) {
    return (
      <div className={styles.dialog}>
        <Alert tone={result.unfilled > 0 ? 'warning' : 'success'}>{result.message}</Alert>
        <ul className={styles.plainList} aria-label="Result">
          <li>{`${plural(result.created, 'new duty', 'new duties')} made, ${result.filled} filled, ${result.kept} kept as they were.`}</li>
          <li>{`${plural(result.unfilled, 'duty', 'duties')} unfilled. ${plural(result.teachers, 'teacher')} on duty.`}</li>
          <li>{SEATING_TEXTS.spreadLine(result.spread.min, result.spread.max)}</li>
        </ul>
        {result.warnings.length > 0 && (
          <ul className={styles.plainList} aria-label="Things to check">
            {result.warnings.map((w) => (
              <li key={`${w.code}-${w.message}`}>
                <Alert tone="warning">{w.message}</Alert>
              </li>
            ))}
          </ul>
        )}
        <p className={styles.small}>The duties are drafts. Teachers are told only when you press Publish.</p>
        <div className={styles.saveButtons}>
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.dialog}>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Sittings</legend>
        <Checkbox label={`All sittings that are not over (${open.length})`} checked={all} disabled={state.isLoading} onChange={(e) => setAll(e.target.checked)} />
        {!all &&
          open.map((s) => (
            <Checkbox
              key={s.key}
              label={`${dayText(s.date)}, ${s.timeText}: ${s.classes.join(', ')}`}
              checked={picked.includes(s.key)}
              disabled={state.isLoading}
              onChange={(e) => setPicked(e.target.checked ? [...picked, s.key] : picked.filter((k) => k !== s.key))}
            />
          ))}
      </fieldset>
      <RadioGroup legend="What to do">
        <Radio name="duty-mode" label="Fill" checked={mode === 'fill'} disabled={state.isLoading} onChange={() => setMode('fill')} helper="Keep what is assigned and fill the gaps." />
        <Radio name="duty-mode" label="Make them all again" checked={mode === 'redo'} disabled={state.isLoading} onChange={() => setMode('redo')} helper="Replaces every duty of the chosen sittings." />
      </RadioGroup>
      <Select
        label="Reserves per sitting"
        value={reserves}
        options={Array.from({ length: roster.limits.reservesMax - roster.limits.reservesMin + 1 }, (_, i) => ({ value: String(roster.limits.reservesMin + i), label: String(roster.limits.reservesMin + i) }))}
        onChange={(e) => setReserves(e.target.value)}
        disabled={state.isLoading}
        helper={`${plural(roster.settings.invigilators, 'invigilator')} in each room, from Exam settings.`}
      />
      {needsConfirm && (
        <>
          <Alert tone="warning">{`${plural(publishedInside, 'duty', 'duties')} of the chosen sittings ${publishedInside === 1 ? 'is' : 'are'} published. Making them again tells the teachers of the changes.`}</Alert>
          <Checkbox label="Replace the published duties too" checked={confirm} disabled={state.isLoading} onChange={(e) => setConfirm(e.target.checked)} />
        </>
      )}
      {problem && <Alert tone="danger">{problem}</Alert>}
      {why && !problem && <p className={styles.small}>{why}</p>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={state.isLoading}>
          Cancel
        </Button>
        <Button loading={state.isLoading} disabled={!!why} title={why ?? undefined} onClick={() => void send()}>
          {mode === 'fill' ? 'Make duties' : 'Make them all again'}
        </Button>
      </div>
    </div>
  );
}
