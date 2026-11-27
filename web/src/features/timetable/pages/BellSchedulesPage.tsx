import { Clock, Copy, Plus, Wand2 } from 'lucide-react';
import { useState } from 'react';
import type { BellListDto, BellScheduleDto } from '@/api/dto/timetable';
import { errorMessage } from '@/api/dto/common';
import { useCopyBellSchedulesMutation, useCreateStandardBellsMutation, useDeleteBellScheduleMutation, useGetBellSchedulesQuery } from '@/api/endpoints/timetable';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader, useToast } from '@/components/ui';
import { YearBadge } from '@/features/academic/parts/YearBadge';
import { YearPicker } from '@/features/academic/parts/YearPicker';
import { useYearChoice } from '@/features/academic/useYearChoice';
import { ConfirmDeleteModal } from '@/features/staff/parts/ConfirmDeleteModal';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { APPLIES_TO_LABELS, daysText, rangeText, SLOT_TYPE_LABELS } from '@/domain/timetable';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { BellDrawer } from '../parts/BellDrawer';
import styles from '../timetable.module.css';

type Dialog = { kind: 'edit'; schedule?: BellScheduleDto } | { kind: 'delete'; schedule: BellScheduleDto } | null;

/** Flow 7, screens 7 to 10: The bell schedules of a school's year: periods, breaks and assembly per class group, day and date range. */
export function BellSchedulesPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const choice = useYearChoice(schoolId);
  const yearId = choice.year?.id ?? '';
  const query = useGetBellSchedulesQuery({ schoolId, yearId }, { skip: !yearId });
  useDocumentTitle('Bell schedules');
  const name = query.data?.schoolName ?? '';

  return (
    <div className={styles.page}>
      <PageHeader
        title="Bell schedules"
        subtitle={
          <span className={styles.inline}>
            {name}
            {choice.year && <YearBadge status={choice.year.status} reopened={choice.year.reopened} />}
          </span>
        }
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: name || 'School', to: `/schools/${schoolId}` }, { label: 'Bell schedules' }] : undefined}
      />
      <QueryState loading={choice.isLoading || (!!yearId && query.isLoading)} error={choice.error ?? query.error} retry={() => void (choice.refetch(), query.refetch())} lines={6}>
        {!yearId ? (
          <Card>
            <EmptyState icon={Clock} title="Add an academic year first." actions={<ButtonLink to={`/schools/${schoolId}/years`}>Academic years</ButtonLink>}>
              Bell schedules belong to a year.
            </EmptyState>
          </Card>
        ) : (
          query.data && <Bells key={query.data.year.id} data={query.data} schoolId={schoolId} />
        )}
      </QueryState>
    </div>
  );
}

const validText = (s: BellScheduleDto): string | null =>
  s.seasonal ? `${s.validFrom ? `From ${formatDate(s.validFrom)}` : ''}${s.validUntil ? ` to ${formatDate(s.validUntil)}` : ''}` : null;

function Bells({ data, schoolId }: { data: BellListDto; schoolId: string }) {
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [standard, standardState] = useCreateStandardBellsMutation();
  const [copy, copyState] = useCopyBellSchedulesMutation();
  const [remove] = useDeleteBellScheduleMutation();
  const [error, setError] = useState<string | null>(null);
  const canChange = data.can.change;
  const close = () => setDialog(null);
  const source = data.copySources[0];

  const makeStandard = async () => {
    setError(null);
    try {
      await standard({ schoolId, yearId: data.year.id }).unwrap();
      toast('Standard schedules added');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const copyFrom = async () => {
    if (!source) return;
    setError(null);
    try {
      await copy({ schoolId, yearId: data.year.id, fromYearId: source.id }).unwrap();
      toast(`Schedules copied from ${source.name}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <>
      <div className={styles.toolbar}>
        <YearPicker schoolId={schoolId} className={styles.toolbarField} />
        {canChange && data.schedules.length > 0 && (
          <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'edit' })}>
            Add schedule
          </Button>
        )}
      </div>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      {data.gaps.map((g) => (
        <Alert key={g.group} tone="warning">
          {g.message}
        </Alert>
      ))}

      {data.schedules.length === 0 ? (
        <Card>
          <EmptyState
            icon={Clock}
            title="No bell schedule yet."
            actions={
              canChange ? (
                <span className={styles.pageActions}>
                  {source && (
                    <Button variant="secondary" iconLeft={<Copy size={16} aria-hidden="true" />} loading={copyState.isLoading} onClick={() => void copyFrom()}>
                      Copy from {source.name}
                    </Button>
                  )}
                  <Button variant="secondary" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'edit' })}>
                    Add one by hand
                  </Button>
                  <Button iconLeft={<Wand2 size={16} aria-hidden="true" />} loading={standardState.isLoading} onClick={() => void makeStandard()}>
                    Create standard schedules
                  </Button>
                </span>
              ) : undefined
            }
          >
            A timetable needs the periods of the day. The standard schedules are starter times for Primary, Middle and Secondary, and Saturday. Change them to match your school.
          </EmptyState>
        </Card>
      ) : (
        <div className={styles.bellCards}>
          {data.schedules.map((s) => (
            <Card
              key={s.id}
              title={s.name}
              actions={
                canChange ? (
                  <span className={styles.rowActions}>
                    <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'edit', schedule: s })} aria-label={`Edit ${s.name}`}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'delete', schedule: s })} aria-label={`Delete ${s.name}`}>
                      Delete
                    </Button>
                  </span>
                ) : undefined
              }
            >
              <div className={styles.stack}>
                <span className={styles.inline}>
                  <Badge tone="accent">{APPLIES_TO_LABELS[s.appliesTo]}</Badge>
                  <Badge>{daysText(s.days)}</Badge>
                  {validText(s) && <Badge tone="info">{validText(s)}</Badge>}
                  <span className={styles.small}>
                    {s.teachingCount} teaching {s.teachingCount === 1 ? 'slot' : 'slots'}
                    {s.span ? ` · ${rangeText(s.span.start, s.span.end)}` : ''}
                  </span>
                </span>
                <table className={styles.slotTable}>
                  <caption className="sr-only">{s.name}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Slot</th>
                      <th scope="col">Type</th>
                      <th scope="col">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.slots.map((slot, i) => (
                      <tr key={`${slot.label}-${i}`} className={slot.type === 'period' || slot.type === 'zero' || slot.type === 'extra' ? undefined : styles.slotBreak}>
                        <th scope="row">{slot.label}</th>
                        <td>{SLOT_TYPE_LABELS[slot.type]}</td>
                        <td>{rangeText(slot.start, slot.end)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      {dialog?.kind === 'edit' && <BellDrawer schoolId={schoolId} list={data} schedule={dialog.schedule} onClose={close} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDeleteModal
          title={`Delete ${dialog.schedule.name}?`}
          body={`${dialog.schedule.name} is removed. If a timetable uses it the server will say which, and nothing is deleted.`}
          action="Delete schedule"
          done={`${dialog.schedule.name} deleted`}
          onConfirm={() => remove({ schoolId, yearId: data.year.id, bellId: dialog.schedule.id }).unwrap()}
          onClose={close}
        />
      )}
    </>
  );
}
