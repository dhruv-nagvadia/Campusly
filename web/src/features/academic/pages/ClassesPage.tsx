import { Layers, Plus, Settings2 } from 'lucide-react';
import { useState } from 'react';
import type { ClassDto, ClassesDto, DivisionDto } from '@/api/dto/academic';
import { useDeleteClassMutation, useDeleteDivisionMutation, useGetClassesQuery } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, type Column } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { ConfirmDeleteModal } from '@/features/staff/parts/ConfirmDeleteModal';
import { useDocumentTitle } from '@/lib/hooks';
import { AddClassModal, CreateClassesModal, DefaultsModal } from '../parts/ClassDialogs';
import { DivisionDrawer } from '../parts/DivisionDrawer';
import { OverrideDrawer } from '../parts/OverrideDrawer';
import { YearBadge } from '../parts/YearBadge';
import { YearPicker } from '../parts/YearPicker';
import { useYearChoice } from '../useYearChoice';
import styles from '../academic.module.css';

type Dialog =
  | { kind: 'add-class' }
  | { kind: 'create' }
  | { kind: 'defaults' }
  | { kind: 'division'; cls: ClassDto; division?: DivisionDto }
  | { kind: 'override'; division: DivisionDto }
  | { kind: 'delete-class'; cls: ClassDto }
  | { kind: 'delete-division'; cls: ClassDto; division: DivisionDto }
  | null;

/** Flow 6, screens 9 and 10: Classes and divisions of one academic year. */
export function ClassesPage() {
  const { schoolId } = useSchoolArea();
  const choice = useYearChoice(schoolId);
  const yearId = choice.year?.id ?? '';
  const classes = useGetClassesQuery({ schoolId, yearId }, { skip: !yearId });
  useDocumentTitle('Classes and divisions');

  return (
    <div className={styles.page}>
      <QueryState loading={choice.isLoading || (!!yearId && classes.isLoading)} error={choice.error ?? classes.error} retry={() => void (choice.error ? choice.refetch() : classes.refetch())} lines={8}>
        {!yearId ? <NoYear schoolId={schoolId} /> : classes.data && <Classes data={classes.data} />}
      </QueryState>
    </div>
  );
}

function NoYear({ schoolId }: { schoolId: string }) {
  const { isTrust } = useSchoolArea();
  return (
    <>
      <PageHeader title="Classes and divisions" breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: 'Classes and divisions' }] : undefined} />
      <Card>
        <EmptyState
          icon={Layers}
          title="Add an academic year first."
          actions={
            <ButtonLink to={`/schools/${schoolId}/years`} iconLeft={<Plus size={16} aria-hidden="true" />}>
              Academic years
            </ButtonLink>
          }
        >
          Classes belong to an academic year.
        </EmptyState>
      </Card>
    </>
  );
}

function Classes({ data }: { data: ClassesDto }) {
  const { schoolId, isTrust } = useSchoolArea();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [deleteClass] = useDeleteClassMutation();
  const [deleteDivision] = useDeleteDivisionMutation();
  const close = () => setDialog(null);
  const { can, year } = data;

  const divisionChip = (cls: ClassDto, d: DivisionDto) => {
    const full = d.enrolled >= d.capacity;
    const text = (
      <>
        <strong>{d.label}</strong>
        <span className={full ? styles.full : undefined}>
          {d.enrolled}/{d.capacity}
        </span>
        {d.stream && <span className={styles.docMeta}>{d.streamLabel}</span>}
        {d.roomName && <span className={styles.docMeta}>{d.roomName}</span>}
        {d.hasOverride && <Badge tone="info">Own periods</Badge>}
      </>
    );
    return cls.canEdit ? (
      <button key={d.id} type="button" className={styles.chip} onClick={() => setDialog({ kind: 'division', cls, division: d })} aria-label={`Edit division ${d.label}`}>
        {text}
      </button>
    ) : (
      <span key={d.id} className={`${styles.chip} ${styles.chipStatic}`}>
        {text}
      </span>
    );
  };

  const rowActions = (c: ClassDto) => (
    <span className={styles.rowActions}>
      {c.canEdit && (
        <Button size="sm" variant="ghost" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'division', cls: c })}>
          Add division
        </Button>
      )}
      {c.hasStreams && (
        <ButtonLink size="sm" variant="ghost" to={`/schools/${schoolId}/classes/${c.id}/streams`}>
          Streams and electives
        </ButtonLink>
      )}
      {can.structure && (
        <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'delete-class', cls: c })} aria-label={`Delete ${c.name}`}>
          Delete
        </Button>
      )}
    </span>
  );

  const columns: Column<ClassDto>[] = [
    {
      key: 'name',
      header: 'Class',
      cell: (c) => (
        <span className={styles.docName}>
          <strong>{c.name}</strong>
          <span className={styles.docMeta}>
            {c.activity ? 'Activity based' : `${c.board} · ${c.medium}`}
          </span>
        </span>
      ),
    },
    { key: 'divisions', header: 'Divisions', cell: (c) => <div className={styles.divisionChips}>{c.divisions.map((d) => divisionChip(c, d))}</div> },
    { key: 'students', header: 'Students', align: 'right', cell: (c) => `${c.enrolled}/${c.capacity}` },
    { key: 'teachers', header: 'Class teachers', align: 'right', cell: (c) => `${c.teachersSet}/${c.divisions.length}` },
    { key: 'actions', header: 'Actions', align: 'right', cell: rowActions },
  ];

  return (
    <>
      <PageHeader
        title="Classes and divisions"
        subtitle={
          <span className={styles.inline}>
            {data.schoolName}
            {year && <YearBadge status={year.status} reopened={year.reopened} />}
          </span>
        }
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Classes and divisions' }] : undefined}
        actions={
          <div className={styles.pageActions}>
            <ButtonLink variant="secondary" to={`/schools/${schoolId}/subjects`}>
              Subjects and periods
            </ButtonLink>
            {can.structure && (
              <Button variant="secondary" iconLeft={<Settings2 size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'defaults' })}>
                Default capacity
              </Button>
            )}
            {can.structure && data.addable.length > 0 && data.classes.length > 0 && (
              <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'add-class' })}>
                Add class
              </Button>
            )}
          </div>
        }
      />
      <div className={styles.toolbar}>
        <YearPicker schoolId={schoolId} className={styles.toolbarField} />
      </div>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      {data.classes.length === 0 ? (
        <Card>
          <EmptyState
            icon={Layers}
            title={`No classes in ${year?.name ?? 'this year'} yet.`}
            actions={
              can.structure ? (
                <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'create' })}>
                  Create classes
                </Button>
              ) : undefined
            }
          >
            Create the classes of the school profile in one step, or copy another year.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className={styles.summary}>
            <Stat label="Classes" value={data.summary.classes} />
            <Stat label="Divisions" value={data.summary.divisions} />
            <Stat label="Seats" value={data.summary.capacity} />
          </div>

          <div className={styles.wideTableOnly}>
            <Card padded={false}>
              <DataTable caption="Classes and divisions" columns={columns} rows={data.classes} rowKey={(c) => c.id} />
            </Card>
          </div>
          <div className={styles.wideCardsOnly}>
            {data.classes.map((c) => (
              <div key={c.id} className={styles.itemCard}>
                <div className={styles.itemHead}>
                  <span className={styles.docName}>
                    <strong>{c.name}</strong>
                    <span className={styles.docMeta}>{c.activity ? 'Activity based' : `${c.board} · ${c.medium}`}</span>
                  </span>
                  <span className={styles.docMeta}>
                    {c.enrolled}/{c.capacity} students
                  </span>
                </div>
                <div className={styles.divisionChips}>{c.divisions.map((d) => divisionChip(c, d))}</div>
                {rowActions(c)}
              </div>
            ))}
          </div>
        </>
      )}

      {dialog?.kind === 'add-class' && <AddClassModal data={data} onClose={close} />}
      {dialog?.kind === 'create' && <CreateClassesModal data={data} onClose={close} />}
      {dialog?.kind === 'defaults' && <DefaultsModal data={data} onClose={close} />}
      {dialog?.kind === 'division' && (
        <DivisionDrawer
          data={data}
          cls={dialog.cls}
          division={dialog.division}
          onClose={close}
          onOverride={(d) => setDialog({ kind: 'override', division: d })}
          onDelete={(d) => setDialog({ kind: 'delete-division', cls: dialog.cls, division: d })}
        />
      )}
      {dialog?.kind === 'override' && <OverrideDrawer schoolId={schoolId} divisionId={dialog.division.id} onClose={close} />}
      {dialog?.kind === 'delete-class' && (
        <ConfirmDeleteModal
          title={`Delete ${dialog.cls.name}?`}
          body={`${dialog.cls.name} and its ${dialog.cls.divisions.length} ${dialog.cls.divisions.length === 1 ? 'division' : 'divisions'}, subjects and periods are removed from ${year?.name ?? 'this year'}. A class with students cannot be deleted.`}
          action="Delete class"
          done={`${dialog.cls.name} deleted`}
          onConfirm={() => deleteClass({ schoolId, classId: dialog.cls.id }).unwrap()}
          onClose={close}
        />
      )}
      {dialog?.kind === 'delete-division' && (
        <ConfirmDeleteModal
          title={`Delete ${dialog.division.label}?`}
          body={`Division ${dialog.division.label} is removed from ${year?.name ?? 'this year'}. A division with students cannot be deleted.`}
          action="Delete division"
          done={`${dialog.division.label} deleted`}
          onConfirm={() => deleteDivision({ schoolId, divisionId: dialog.division.id }).unwrap()}
          onClose={close}
        />
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statNumber}>{value}</span>
      <span className={styles.docMeta}>{label}</span>
    </div>
  );
}
