import { CalendarDays, History, Send, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import type { CellDto, DivisionTimetableDto, NeedDto } from '@/api/dto/timetable';
import { useClearTimetableMutation, useDiscardDraftMutation, useGetDivisionTimetableQuery } from '@/api/endpoints/timetable';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader, Select } from '@/components/ui';
import { YearBadge } from '@/features/academic/parts/YearBadge';
import { ConfirmDeleteModal } from '@/features/staff/parts/ConfirmDeleteModal';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { TT_DAY_LABELS, rangeText, type TtDay, type WeekKey } from '@/domain/timetable';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { AutoFillModal, PlaceModal, PublishModal, VersionsDrawer, type CellTarget } from '../parts/BuilderDialogs';
import { STATUS_LABEL, STATUS_TONE } from '../status';
import styles from '../timetable.module.css';
import { useYearChoice } from '@/features/academic/useYearChoice';

type Dialog = { kind: 'place'; target: CellTarget } | { kind: 'fill' } | { kind: 'publish' } | { kind: 'versions' } | { kind: 'clear' } | { kind: 'discard' } | null;

/** Flow 7, screens 11 to 14: The timetable of one division: the week as a grid, what is still to place, and publishing. */
export function DivisionTimetablePage() {
  const { schoolId, isTrust } = useSchoolArea();
  const { divisionId = '' } = useParams();
  const choice = useYearChoice(schoolId);
  const yearId = choice.year?.id ?? '';
  const query = useGetDivisionTimetableQuery({ schoolId, yearId, divisionId }, { skip: !yearId });
  const label = query.data?.division.label ?? 'Timetable';
  useDocumentTitle(`${label} timetable`);

  return (
    <div className={styles.page}>
      <PageHeader
        title={`${label} timetable`}
        subtitle={
          <span className={styles.inline}>
            {choice.year?.name}
            {choice.year && <YearBadge status={choice.year.status} reopened={choice.year.reopened} />}
            {query.data && <Badge tone={STATUS_TONE[query.data.status]}>{STATUS_LABEL[query.data.status]}</Badge>}
          </span>
        }
        breadcrumb={[...(isTrust ? [{ label: 'Schools', to: '/schools' }] : []), { label: 'Timetable', to: `/schools/${schoolId}/timetable` }, { label }]}
      />
      <QueryState loading={choice.isLoading || (!!yearId && query.isLoading)} error={choice.error ?? query.error} retry={() => void (choice.refetch(), query.refetch())} lines={8}>
        {!yearId ? (
          <Card>
            <EmptyState icon={CalendarDays} title="Add an academic year first." actions={<ButtonLink to={`/schools/${schoolId}/years`}>Academic years</ButtonLink>}>
              A timetable belongs to the classes of a year.
            </EmptyState>
          </Card>
        ) : (
          query.data && <Builder key={query.data.division.id} data={query.data} schoolId={schoolId} />
        )}
      </QueryState>
    </div>
  );
}

function Builder({ data, schoolId }: { data: DivisionTimetableDto; schoolId: string }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [week, setWeek] = useState<'A' | 'B'>('A');
  const [day, setDay] = useState<TtDay>(data.days.find((d) => d.working)?.day ?? 'Mon');
  const [clear] = useClearTimetableMutation();
  const [discard] = useDiscardDraftMutation();
  const close = () => setDialog(null);
  const edit = data.can.edit;
  const draft = data.versions.some((v) => v.status === 'draft');
  const published = data.versions.some((v) => v.status === 'published');
  const shownWeek: WeekKey = data.alternate ? week : 'both';

  if (data.division.pre) {
    return (
      <Card>
        <EmptyState icon={CalendarDays} title="No period timetable." actions={<ButtonLink to={`/schools/${schoolId}/allocation`}>Teacher allocation</ButtonLink>}>
          {data.lockReason}
        </EmptyState>
      </Card>
    );
  }

  const cellsAt = (d: TtDay, slot: string): CellDto[] => data.cells.filter((c) => c.day === d && c.slot === slot && (c.week === 'both' || c.week === shownWeek || !data.alternate));
  const issueAt = (d: TtDay, slot: string) => data.issues.find((i) => i.day === d && i.slot === slot);
  const open = (d: TtDay, slot: string) => {
    const idx = data.rows.findIndex((r) => r.label === slot);
    const nextRow = data.rows[idx + 1];
    const dayInfo = data.days.find((x) => x.day === d);
    const canDouble = !!nextRow && nextRow.teaching && !!dayInfo?.slots.includes(nextRow.label);
    setDialog({ kind: 'place', target: { day: d, slot, week: shownWeek, existing: cellsAt(d, slot), canDouble } });
  };

  const renderCell = (d: TtDay, slot: string, dayInfo: DivisionTimetableDto['days'][number]) => {
    if (!dayInfo.working) {
      return (
        <button type="button" className={cn(styles.cell, styles.cellOff)} disabled aria-label={`${TT_DAY_LABELS[d]} is not a working day`}>
          <span className={styles.cellEmptyText}>Off</span>
        </button>
      );
    }
    if (!dayInfo.slots.includes(slot)) {
      return (
        <button type="button" className={cn(styles.cell, styles.cellOff)} disabled aria-label={`No ${slot} on ${TT_DAY_LABELS[d]}`}>
          <span className={styles.cellEmptyText}>-</span>
        </button>
      );
    }
    const here = cellsAt(d, slot);
    const first = here[0];
    const issue = issueAt(d, slot);
    const text = first ? `${first.subject}${here.length > 1 ? ' + ' + (first.blockWith.length > 0 ? first.blockWith.join(', ') : 'electives') : ''}` : '';
    return (
      <button
        type="button"
        className={cn(styles.cell, first ? styles.cellFilled : undefined, first?.double && styles.cellDouble, first?.teacherChanged && styles.cellChanged, issue && styles.cellIssue)}
        disabled={!edit && !first}
        onClick={() => (edit ? open(d, slot) : undefined)}
        aria-label={first ? `${TT_DAY_LABELS[d]} ${slot}: ${text}${edit ? '. Change' : ''}` : `${TT_DAY_LABELS[d]} ${slot}: empty. Place a subject`}
      >
        {first ? (
          <>
            <span className={styles.cellSubject}>{text}</span>
            <span className={styles.cellSub}>
              {first.part !== 'whole' ? `${first.part === 'theory' ? 'Theory' : 'Practical'} · ` : ''}
              {here.length > 1 ? `${here.length} teachers` : (first.staff?.name ?? 'No teacher')}
            </span>
            {first.room && <span className={styles.cellSub}>{first.room.name}</span>}
          </>
        ) : (
          <span className={styles.cellEmptyText}>{edit ? 'Add' : '-'}</span>
        )}
      </button>
    );
  };

  const workingDays = data.days.filter((d) => d.working);
  const needsDone = (n: NeedDto) => n.placed === n.periods;

  return (
    <>
      <Card>
        <div className={styles.summary}>
          <div className={styles.stat}>
            <span className={styles.statNumber}>{data.needs.reduce((n, x) => n + Math.min(x.placed, x.periods), 0)} / {data.needs.reduce((n, x) => n + x.periods, 0)}</span>
            <span className={styles.small}>periods placed</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statNumber}>{data.versions.find((v) => v.inForce)?.version ?? '-'}</span>
            <span className={styles.small}>{data.versions.find((v) => v.inForce)?.effectiveFrom ? `version in force, from ${formatDate(data.versions.find((v) => v.inForce)?.effectiveFrom ?? '')}` : 'version in force'}</span>
          </div>
        </div>
      </Card>

      <div className={styles.toolbar}>
        {data.alternate && (
          <div className={styles.weekTabs} role="group" aria-label="Week">
            {(['A', 'B'] as const).map((w) => (
              <Button key={w} size="sm" variant={week === w ? 'primary' : 'secondary'} onClick={() => setWeek(w)} aria-pressed={week === w}>
                Week {w}
              </Button>
            ))}
          </div>
        )}
        <span className={styles.pageActions}>
          <Button variant="secondary" iconLeft={<History size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'versions' })}>
            Versions
          </Button>
          {edit && data.cells.length > 0 && (
            <Button variant="secondary" onClick={() => setDialog({ kind: 'clear' })}>
              Clear all
            </Button>
          )}
          {edit && draft && published && (
            <Button variant="secondary" onClick={() => setDialog({ kind: 'discard' })}>
              Discard draft
            </Button>
          )}
          {edit && data.missingPeriods > 0 && !data.lockReason && (
            <Button variant="secondary" iconLeft={<Wand2 size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'fill' })}>
              Auto-fill
            </Button>
          )}
          {data.can.publish && (
            <Button iconLeft={<Send size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'publish' })}>
              Publish
            </Button>
          )}
        </span>
      </div>

      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {data.lockReason && data.cells.length > 0 && <Alert tone="warning">{data.lockReason}</Alert>}
      {data.teacherChanges > 0 && (
        <Alert tone="warning" title="Changes not published">
          {data.teacherChanges} {data.teacherChanges === 1 ? 'period has' : 'periods have'} a new teacher in Teacher allocation. Publish a new version from the date they start so teachers and students see it.
        </Alert>
      )}
      {data.issues.length > 0 && (
        <Alert tone="danger" title={`${data.issues.length} ${data.issues.length === 1 ? 'period breaks' : 'periods break'} a rule`}>
          <ul className={styles.issueList}>
            {data.issues.slice(0, 6).map((i, k) => (
              <li key={k}>
                {TT_DAY_LABELS[i.day]} {i.slot}: {i.message}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {data.extraPeriods > 0 && <Alert tone="warning">{data.extraPeriods} {data.extraPeriods === 1 ? 'period is' : 'periods are'} more than the subjects need.</Alert>}

      {data.lockReason && data.cells.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarDays} title="This timetable cannot be started yet." tone="warning" actions={<ButtonLink to={`/schools/${schoolId}/allocation`}>Teacher allocation</ButtonLink>}>
            {data.lockReason}
          </EmptyState>
        </Card>
      ) : (
        <div className={styles.builder}>
          <div className={styles.stack}>
            <div className={styles.gridOnly}>
              <table className={styles.grid}>
                <caption className="sr-only">{data.division.label} week</caption>
                <thead>
                  <tr>
                    <th scope="col" className={styles.gridHead}>
                      Period
                    </th>
                    {workingDays.map((d) => (
                      <th key={d.day} scope="col">
                        {TT_DAY_LABELS[d.day]}
                        {d.scheduleName && <small className={styles.small}>{d.scheduleName.replace(/^.*· /, '')}</small>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) =>
                    r.teaching ? (
                      <tr key={r.label}>
                        <th scope="row" className={styles.gridHead}>
                          {r.label}
                          <small>{r.start}</small>
                        </th>
                        {workingDays.map((d) => (
                          <td key={d.day}>{renderCell(d.day, r.label, d)}</td>
                        ))}
                      </tr>
                    ) : (
                      <tr key={r.label} className={styles.gridBreak}>
                        <td colSpan={workingDays.length + 1}>
                          {r.label} · {rangeText(r.start, r.end)}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>

            <div className={styles.dayOnly}>
              <Select label="Day" value={day} onChange={(e) => setDay(e.target.value as TtDay)} options={workingDays.map((d) => ({ value: d.day, label: TT_DAY_LABELS[d.day] }))} />
              {workingDays
                .filter((d) => d.day === day)
                .map((d) =>
                  data.rows.map((r) =>
                    r.teaching ? (
                      <div key={r.label} className={styles.daySlot}>
                        <span className={styles.daySlotHead}>
                          <strong>{r.label}</strong>
                          {r.start}
                        </span>
                        {renderCell(d.day, r.label, d)}
                      </div>
                    ) : (
                      <div key={r.label} className={styles.dayBreak}>
                        {r.label} · {rangeText(r.start, r.end)}
                      </div>
                    ),
                  ),
                )}
            </div>

            <div className={styles.legend} aria-label="Legend">
              <span className={styles.legendItem}>
                <span className={cn(styles.swatch, styles.swatchFilled)} aria-hidden="true" /> Placed
              </span>
              <span className={styles.legendItem}>
                <span className={cn(styles.swatch, styles.swatchChanged)} aria-hidden="true" /> Teacher changed
              </span>
              <span className={styles.legendItem}>
                <span className={cn(styles.swatch, styles.swatchIssue)} aria-hidden="true" /> Breaks a rule
              </span>
            </div>
          </div>

          <Card title="Subjects">
            <ul className={styles.needList}>
              {data.needs.map((n) => (
                <li key={`${n.subjectId}-${n.part}`} className={cn(styles.need, needsDone(n) && styles.needDone, n.placed > n.periods && styles.needOver)}>
                  <span className={styles.needLine}>
                    <strong>
                      {n.part === 'theory' ? 'Theory of ' : n.part === 'practical' ? 'Practical of ' : ''}
                      {n.name}
                    </strong>
                    <span>
                      {n.placed} / {n.periods}
                    </span>
                  </span>
                  <span className={styles.small}>
                    {n.staff?.name ?? 'No teacher yet'}
                    {n.electiveGroupId ? ' · elective' : ''}
                    {n.needsRoom ? ' · special room' : ''}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {dialog?.kind === 'place' && <PlaceModal schoolId={schoolId} data={data} target={dialog.target} onClose={close} />}
      {dialog?.kind === 'fill' && <AutoFillModal schoolId={schoolId} data={data} onClose={close} />}
      {dialog?.kind === 'publish' && <PublishModal schoolId={schoolId} data={data} onClose={close} />}
      {dialog?.kind === 'versions' && <VersionsDrawer data={data} onClose={close} />}
      {dialog?.kind === 'clear' && (
        <ConfirmDeleteModal
          title={`Clear the timetable of ${data.division.label}?`}
          body={published ? 'Every period is removed from the draft. The published version keeps running until you publish a new one.' : 'Every placed period is removed. Nothing has been published yet.'}
          action="Clear all periods"
          done="Timetable cleared"
          onConfirm={() => clear({ schoolId, yearId: data.year.id, divisionId: data.division.id }).unwrap()}
          onClose={close}
        />
      )}
      {dialog?.kind === 'discard' && (
        <ConfirmDeleteModal
          title="Discard the draft?"
          body="The changes you made since the last publish are lost. The published version stays as it is."
          action="Discard draft"
          done="Draft discarded"
          onConfirm={() => discard({ schoolId, yearId: data.year.id, divisionId: data.division.id }).unwrap()}
          onClose={close}
        />
      )}
    </>
  );
}
