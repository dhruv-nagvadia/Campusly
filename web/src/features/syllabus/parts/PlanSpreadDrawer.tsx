import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PlanDto, SpreadDivisionDto, SpreadResultDto } from '@/api/dto/syllabus';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useSpreadPlanMutation } from '@/api/endpoints/syllabus';
import { Alert, Button, Checkbox, Drawer, Skeleton, TextField, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import { planDay, plural } from './planDraft';
import { usePlanSiblings } from './planSiblings';
import styles from './planDates.module.css';

interface Props {
  schoolId: string;
  plan: PlanDto;
  open: boolean;
  /** The page has unsaved date changes that saving a spread replaces. */
  unsaved: boolean;
  onClose: () => void;
}

/** "Spread evenly": a preview of dates in proportion to periods on teaching days, shown before anything is saved. */
export function PlanSpreadDrawer(props: Props) {
  if (!props.open) return null;
  return <SpreadBody {...props} />;
}

const needsConfirm = (d: SpreadDivisionDto): boolean => d.warnings.length > 0 || d.capacity.short || d.capacity.noPeriods;

function SpreadBody({ schoolId, plan, unsaved, onClose }: Props) {
  const toast = useToast();
  const [run, { isLoading }] = useSpreadPlanMutation();
  const siblings = usePlanSiblings(schoolId, plan, true);
  const [start, setStart] = useState('');
  const [finish, setFinish] = useState('');
  const [also, setAlso] = useState<string[]>([]);
  const [preview, setPreview] = useState<SpreadResultDto | null>(null);
  const [shownKey, setShownKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ start?: string; finish?: string }>({});
  const [confirmed, setConfirmed] = useState(false);
  const [applying, setApplying] = useState(false);

  const inputsKey = `${start}|${finish}|${[...also].sort().join(',')}`;
  const stale = preview !== null && shownKey !== inputsKey;
  const warned = (preview?.divisions ?? []).some(needsConfirm);
  const base = { divisionId: plan.divisionId, subjectId: plan.subjectId, schoolId };

  const load = async (s: string, f: string, ids: string[]) => {
    setError(null);
    setFieldErrors({});
    setConfirmed(false);
    try {
      const r = await run({ ...base, body: { apply: false, ...(s ? { start: s } : {}), ...(f ? { finish: f } : {}), ...(ids.length > 0 ? { alsoDivisionIds: ids } : {}), clientRequestId: id('spr') } }).unwrap();
      setPreview(r);
      setStart(r.start);
      setFinish(r.finish);
      setShownKey(`${r.start}|${r.finish}|${[...ids].sort().join(',')}`);
    } catch (e) {
      setPreview(null);
      const fields = serverFields(e);
      if (fields && (fields.start || fields.finish)) setFieldErrors({ ...(fields.start ? { start: fields.start } : {}), ...(fields.finish ? { finish: fields.finish } : {}) });
      else if (errorCode(e) === 'FINISH_BEFORE_START') setFieldErrors({ finish: errorMessage(e) });
      else setError(errorMessage(e));
    }
  };

  // The first preview uses the server's defaults. The ref keeps React's double effect from asking twice.
  const first = useRef(false);
  useEffect(() => {
    if (first.current) return;
    first.current = true;
    void load('', '', []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = async () => {
    if (!preview) return;
    setError(null);
    setApplying(true);
    try {
      const keys = preview.divisions.flatMap((d) => d.warnings.map((w) => w.key));
      const r = await run({
        ...base,
        body: { apply: true, start: preview.start, finish: preview.finish, acknowledged: keys, ...(also.length > 0 ? { alsoDivisionIds: also } : {}), clientRequestId: id('spr') },
      }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      // The checks changed since the preview (a holiday was added, a lock was set): read them again.
      if (errorCode(e) === 'CONFIRM_REQUIRED') void load(preview.start, preview.finish, also);
    } finally {
      setApplying(false);
    }
  };

  const toggle = (divisionId: string, on: boolean) => setAlso((list) => (on ? [...list, divisionId] : list.filter((x) => x !== divisionId)));
  const busy = isLoading || applying;

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      locked={applying}
      title="Spread evenly"
      subtitle={`${plan.divisionLabel} · ${plan.subjectName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={applying}>
            Cancel
          </Button>
          <Button loading={applying} disabled={!preview || stale || isLoading || (warned && !confirmed)} onClick={() => void apply()}>
            Save these dates
          </Button>
        </>
      }
    >
      <div className={styles.stack} aria-busy={busy}>
        <p className={styles.small}>Dates follow the planned periods of each chapter and use teaching days only. Completed chapters, chapters that are not for this division and dropped chapters keep their dates.</p>
        {unsaved && <Alert tone="warning">You have unsaved changes on the page. Saving a spread replaces them.</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}

        <div className={styles.twoCols}>
          <TextField label="Start" type="date" value={start} min={plan.yearStart} max={plan.yearEnd} error={fieldErrors.start} onChange={(e) => setStart(e.target.value)} />
          <TextField label="Finish" type="date" value={finish} min={start || plan.yearStart} max={plan.yearEnd} error={fieldErrors.finish} onChange={(e) => setFinish(e.target.value)} />
        </div>

        {siblings.items.length > 0 && (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Other divisions</legend>
            <p className={styles.small}>Spread these in the same step.</p>
            {siblings.items.map((s) => (
              <Checkbox key={s.id} label={s.locked ? `${s.label} (locked)` : s.label} checked={also.includes(s.id)} disabled={s.locked} onChange={(e) => toggle(s.id, e.target.checked)} />
            ))}
          </fieldset>
        )}

        <div>
          <Button variant="secondary" loading={isLoading && !applying} disabled={applying || (preview !== null && !stale)} onClick={() => void load(start, finish, also)}>
            Update preview
          </Button>
        </div>
        {stale && <p className={styles.small}>The dates or divisions changed. Update the preview before saving.</p>}

        {!preview && isLoading && <Skeleton lines={6} />}
        {preview && <p className={styles.small}>{plural(preview.divisions.length, 'division')}, {planDay(preview.start)} to {planDay(preview.finish)}. Nothing is saved yet.</p>}

        {preview?.divisions.map((d) => (
          <section key={d.divisionId} className={styles.previewBlock} aria-label={`Preview for ${d.divisionLabel}`}>
            <h3 className={styles.previewTitle}>{d.divisionLabel}</h3>
            <p className={styles.small}>
              {plural(d.teachingDates, 'teaching day')} in this range.{d.leftOut > 0 ? ` ${plural(d.leftOut, 'chapter')} left out.` : ''}
            </p>
            <Alert tone={d.capacity.short || d.capacity.noPeriods ? 'warning' : 'info'}>{d.capacity.message}</Alert>
            {d.warnings.length > 0 && (
              <ul className={styles.warningList} aria-label={`Warnings for ${d.divisionLabel}`}>
                {d.warnings.map((w) => (
                  <li key={w.key} className={styles.warningLine}>
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>{w.message}</span>
                  </li>
                ))}
              </ul>
            )}
            <ul className={styles.previewList}>
              {d.chapters.map((c) => (
                <li key={c.chapterId} className={styles.previewRow}>
                  <span className={styles.previewName}>
                    <strong>{c.name}</strong>
                    <span className={styles.muted}>{c.periods === null ? 'No periods set' : plural(c.periods, 'period')}</span>
                  </span>
                  <span className={styles.previewDates}>
                    <strong>
                      {planDay(c.start)} to {planDay(c.end)}
                    </strong>
                    <span className={styles.muted}>
                      {plural(c.teachingDays, 'teaching day')}
                      {c.previousStart && c.previousEnd ? `. Was ${planDay(c.previousStart)} to ${planDay(c.previousEnd)}` : '. No date before'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {preview && warned && !stale && <Checkbox label="I have read these warnings and want to save." checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />}
      </div>
    </Drawer>
  );
}
