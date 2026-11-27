import { CalendarOff, ChevronLeft, ChevronRight, Lock, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { AwayTeacherDto, BoardDto, PeriodDto } from '@/api/dto/substitutions';
import { useAutoAssignSubstitutesMutation, useGetSubstitutionBoardQuery } from '@/api/endpoints/substitutions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, IconButton, PageHeader, TextField, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { addDays } from '../../fees/parts/today';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../board.module.css';
import { AssignDrawer } from '../parts/AssignDrawer';
import { AwayTeacherCard } from '../parts/AwayTeacherCard';
import { ReleaseDialog, RemoveDialog, type RemoveTarget } from '../parts/BoardDialogs';
import { FallbackModal } from '../parts/FallbackModal';
import { OnDutyDrawer } from '../parts/OnDutyDrawer';
import { SubstitutionNav } from '../parts/SubstitutionNav';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface Release {
  teacher: AwayTeacherDto;
  count: number;
}

const RELEASABLE = ['Teacher has arrived', 'Leave cancelled'];

/** Flow 13e, screen E1: who is away on a day, which periods still need someone, and what the chart managers do about it. */
export function SubstitutionBoardPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Substitutions');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const asked = params.get('date') ?? '';
  const date = DATE_RE.test(asked) ? asked : undefined;

  const { data, isLoading, isFetching, error, refetch } = useGetSubstitutionBoardQuery({ schoolId, ...(date ? { date } : {}) });
  const [autoAssign, { isLoading: running }] = useAutoAssignSubstitutesMutation();

  const [assigning, setAssigning] = useState<string | null>(null);
  const [fallbackKey, setFallbackKey] = useState<string | null>(null);
  const [removing, setRemoving] = useState<RemoveTarget | null>(null);
  const [releasing, setReleasing] = useState<Release | null>(null);
  const [onDutyOpen, setOnDutyOpen] = useState(false);
  /** The day the server refused a change on because its month is closed. */
  const [lockedOn, setLockedOn] = useState<string | null>(null);
  const [run, setRun] = useState<{ date: string; details: string[] } | null>(null);

  const setDate = (d: string | null) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        if (d) out.set('date', d);
        else out.delete('date');
        return out;
      },
      { replace: true },
    );

  const denied = isApiError(error) && error.status === 403;
  const base = `/schools/${schoolId}/substitutions`;
  const locked = !!data && (data.locked || lockedOn === data.date);

  const autoRun = async (b: BoardDto) => {
    try {
      const res = await autoAssign({ schoolId, body: { date: b.date } }).unwrap();
      toast(res.message, res.assigned === 0 || res.noTeacher > 0 || res.skipped > 0 ? 'warning' : 'success');
      setRun(res.details.length > 0 ? { date: b.date, details: res.details } : null);
    } catch (err) {
      if (errorCode(err) === 'MONTH_LOCKED') setLockedOn(b.date);
      toast(errorMessage(err), 'danger');
    }
  };

  const header = (
    <PageHeader
      title="Substitutions"
      subtitle="Cover the periods of teachers who are away, before the periods start."
      actions={
        data && (
          <>
            {data.can.rules && (
              <ButtonLink variant="secondary" to={`${base}/rules`}>
                Proxy rules
              </ButtonLink>
            )}
            <Button variant="secondary" onClick={() => setOnDutyOpen(true)}>
              On duty
            </Button>
            <ButtonLink variant="secondary" to={`${base}/sheet?date=${data.date}`}>
              Print sheet
            </ButtonLink>
            {data.can.manage && (
              <Button iconLeft={<Sparkles size={16} aria-hidden="true" />} loading={running} disabled={locked || data.autoCount === 0} onClick={() => void autoRun(data)}>
                {`Auto-assign (${data.autoCount})`}
              </Button>
            )}
          </>
        )
      }
    />
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You do not have access to the substitution chart.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  const openRelease = (t: AwayTeacherDto) => setReleasing({ teacher: t, count: t.periods.filter((p) => p.canAct && p.substitutionId && p.attention !== null && RELEASABLE.includes(p.attention)).length });
  const openRemove = (p: PeriodDto) => {
    if (p.substitutionId) setRemoving({ substitutionId: p.substitutionId, label: `${p.divisionLabel}${p.subject ? ` ${p.subject}` : ''}, ${p.slotText}`, who: p.substituteName });
  };

  return (
    <div className={styles.page}>
      <div>
        {header}
        <SubstitutionNav schoolId={schoolId} can={data?.can} />
      </div>
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
            {error && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            <DateBar data={data} onDate={setDate} />
            {data.can.readOnlyReason && <Alert tone="info">{data.can.readOnlyReason}</Alert>}
            {!data.can.readOnlyReason && data.can.manage && <p className={styles.hint}>{`You see: ${data.scopeText}.`}</p>}
            {locked && (
              <Alert tone="warning" title="This month is closed">
                No change can be made on this day. Ask HR to reopen the month.
              </Alert>
            )}
            <Day
              data={data}
              locked={locked}
              run={run && run.date === data.date ? run : null}
              onCloseRun={() => setRun(null)}
              onAssign={(p) => setAssigning(p.key)}
              onFallback={(p) => setFallbackKey(p.key)}
              onRemove={openRemove}
              onRelease={openRelease}
            />
          </div>
        )}
      </QueryState>

      <AssignDrawer schoolId={schoolId} needKey={assigning} onClose={() => setAssigning(null)} />
      <FallbackModal schoolId={schoolId} needKey={fallbackKey} onClose={() => setFallbackKey(null)} />
      {removing && data && <RemoveDialog schoolId={schoolId} target={removing} onClose={() => setRemoving(null)} onLocked={() => setLockedOn(data.date)} />}
      {releasing && data && (
        <ReleaseDialog
          schoolId={schoolId}
          date={data.date}
          teacher={{ staffId: releasing.teacher.staffId, name: releasing.teacher.name, note: releasing.teacher.note }}
          count={releasing.count}
          onClose={() => setReleasing(null)}
          onLocked={() => setLockedOn(data.date)}
        />
      )}
      {data && <OnDutyDrawer schoolId={schoolId} open={onDutyOpen} onClose={() => setOnDutyOpen(false)} defaultDate={data.date} canChange={data.can.onDuty} />}
    </div>
  );
}

/* ---------- date ---------- */

function DateBar({ data, onDate }: { data: BoardDto; onDate: (d: string | null) => void }) {
  return (
    <Card>
      <div className={styles.dateRow}>
        <IconButton variant="secondary" label="Previous day" icon={<ChevronLeft size={20} />} disabled={data.date <= data.firstDate} onClick={() => onDate(addDays(data.date, -1))} />
        <TextField
          className={styles.dateField}
          label="Date"
          type="date"
          value={data.date}
          min={data.firstDate}
          max={data.lastDate}
          onChange={(e) => {
            const v = e.target.value;
            if (DATE_RE.test(v) && v >= data.firstDate && v <= data.lastDate) onDate(v);
          }}
          helper={data.dateText}
        />
        <IconButton variant="secondary" label="Next day" icon={<ChevronRight size={20} />} disabled={data.date >= data.lastDate} onClick={() => onDate(addDays(data.date, 1))} />
        <Button variant="secondary" disabled={data.date === data.firstDate} onClick={() => onDate(null)}>
          Today
        </Button>
      </div>
      <p className={cn(styles.hint, styles.dateNote)}>You can plan today and the next 14 days.</p>
    </Card>
  );
}

/* ---------- the day ---------- */

interface DayProps {
  data: BoardDto;
  locked: boolean;
  run: { date: string; details: string[] } | null;
  onCloseRun: () => void;
  onAssign: (p: PeriodDto) => void;
  onFallback: (p: PeriodDto) => void;
  onRemove: (p: PeriodDto) => void;
  onRelease: (t: AwayTeacherDto) => void;
}

function Day({ data, locked, run, onCloseRun, onAssign, onFallback, onRemove, onRelease }: DayProps) {
  if (data.dayNote) {
    return (
      <EmptyState icon={CalendarOff} title={data.dayNote}>
        Pick another day above.
      </EmptyState>
    );
  }

  const t = data.tiles;
  const tiles = [
    { label: 'Teachers away', value: t.away },
    { label: 'Periods to cover', value: t.toCover },
    { label: 'Assigned', value: t.covered },
    { label: 'Still open', value: t.open },
  ];
  const autoNote =
    !data.can.manage || data.teachers.length === 0 || data.autoCount > 0
      ? null
      : locked
        ? 'Auto-assign is off: this month is closed.'
        : t.open === 0
          ? 'Auto-assign is off: every period is covered.'
          : 'Auto-assign is off: whole-day classes and classes outside your scope are assigned by hand.';
  const soon = data.banners.filter((b) => b.kind === 'openSoon' || b.kind === 'info');

  return (
    <>
      <ul className={styles.tiles} aria-label={`Substitutions on ${data.dateText}`}>
        {tiles.map((tile) => (
          <li key={tile.label} className={styles.tile}>
            <span className={styles.tileLabel}>{tile.label}</span>
            <span className={styles.tileValue}>{tile.value}</span>
          </li>
        ))}
      </ul>
      <p className={styles.hint}>{`Proxy limits: ${t.limitText}.`}</p>
      {autoNote && <p className={styles.hint}>{autoNote}</p>}

      {soon.map((b) => (
        <Alert key={b.text} tone={b.kind === 'openSoon' ? 'warning' : 'info'} title={b.kind === 'openSoon' ? 'A period is about to start with no teacher' : undefined}>
          {b.text}
        </Alert>
      ))}

      {run && (
        <Alert
          tone="warning"
          title="Auto-assign could not cover these"
          action={
            <Button size="sm" variant="secondary" onClick={onCloseRun}>
              Close
              <span className="sr-only"> the Auto-assign summary</span>
            </Button>
          }
        >
          <ul className={styles.noteList}>
            {run.details.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </Alert>
      )}

      {data.warnings.length > 0 && (
        <Alert tone="warning" title="Check these before the day starts">
          <ul className={styles.noteList}>
            {data.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      {data.teachers.length === 0 ? (
        <Alert tone="success" title={`Nothing to cover on ${data.dateText}`}>
          No teacher has a period that needs cover on this day.
        </Alert>
      ) : (
        <ul className={styles.cards} aria-label={`Away teachers on ${data.dateText}`}>
          {data.teachers.map((teacher) => (
            <li key={teacher.staffId}>
              <AwayTeacherCard teacher={teacher} can={data.can} locked={locked} onAssign={onAssign} onFallback={onFallback} onRemove={onRemove} onRelease={onRelease} />
            </li>
          ))}
        </ul>
      )}

      {data.noPeriods.length > 0 && (
        <Card title="Away with no period to cover">
          <ul className={styles.noteList}>
            {data.noPeriods.map((n) => (
              <li key={n.staffId}>{`${n.name}: ${n.sourceText}`}</li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
