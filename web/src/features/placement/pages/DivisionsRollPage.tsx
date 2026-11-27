import { ArrowRightLeft, Layers, Scale, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { PlacementClassDetailDto, PlacementDto, RosterStudentDto, UnplacedStudentDto } from '@/api/dto/placement';
import {
  useApplyRollRuleMutation,
  useGetPlacementClassQuery,
  useGetPlacementQuery,
  useLockDivisionMutation,
  usePinStudentMutation,
  usePlaceStudentsMutation,
} from '@/api/endpoints/placement';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, Checkbox, DataTable, EmptyState, PageHeader, Select, Tabs, useToast, type Column } from '@/components/ui';
import { YearBadge } from '@/features/academic/parts/YearBadge';
import { YearPicker } from '@/features/academic/parts/YearPicker';
import { useYearChoice } from '@/features/academic/useYearChoice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { ROLL_RULES, ROLL_RULE_LABELS, STUDENT_GENDER_LABELS, type RollRule } from '@/domain/students';
import { useDocumentTitle } from '@/lib/hooks';
import { formatDate } from '@/lib/format';
import { BalanceModal, BulkModal, MoveModal, UnlockModal, type MoveTarget } from '../parts/PlacementDialogs';
import { DivisionCard } from '../parts/DivisionCard';
import styles from '../placement.module.css';

type Dialog = { kind: 'move'; target: MoveTarget } | { kind: 'bulk'; from: string } | { kind: 'balance' } | { kind: 'unlock'; divisionId: string } | null;

/** Flow 9, screen 16: Place every student in a division, balance, give roll numbers and lock them. */
export function DivisionsRollPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const choice = useYearChoice(schoolId);
  const yearId = choice.year?.id ?? '';
  const query = useGetPlacementQuery({ schoolId, yearId }, { skip: !yearId });
  useDocumentTitle('Divisions and roll numbers');
  const name = query.data?.schoolName ?? '';

  return (
    <div className={styles.page}>
      <PageHeader
        title="Divisions and roll numbers"
        subtitle={
          <span className={styles.inline}>
            {name}
            {choice.year && <YearBadge status={choice.year.status} reopened={choice.year.reopened} />}
          </span>
        }
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: name || 'School', to: `/schools/${schoolId}` }, { label: 'Divisions and roll numbers' }] : undefined}
      />
      <QueryState loading={choice.isLoading || (!!yearId && query.isLoading)} error={choice.error ?? query.error} retry={() => void (choice.refetch(), query.refetch())} lines={8}>
        {!yearId ? (
          <Card>
            <EmptyState icon={Layers} title="Add an academic year first." actions={<ButtonLink to={`/schools/${schoolId}/years`}>Academic years</ButtonLink>}>
              Students are placed in the divisions of a year.
            </EmptyState>
          </Card>
        ) : (
          query.data && (
            <>
              <YearPicker schoolId={schoolId} className={styles.toolbarField} />
              <Placement key={query.data.year.id} data={query.data} schoolId={schoolId} yearStart={choice.year?.start ?? null} yearEnd={choice.year?.end ?? null} />
            </>
          )
        )}
      </QueryState>
    </div>
  );
}

function Placement({ data, schoolId, yearStart, yearEnd }: { data: PlacementDto; schoolId: string; yearStart: string | null; yearEnd: string | null }) {
  const firstWithWork = data.classes.find((c) => c.unplaced > 0)?.classId ?? data.classes[0]?.classId ?? '';
  const [classId, setClassId] = useState(firstWithWork);
  const scope = { schoolId, yearId: data.year.id };

  if (data.classes.length === 0) {
    return (
      <Card>
        <EmptyState icon={Layers} title="This year has no classes yet." actions={<ButtonLink to={`/schools/${schoolId}/years/${data.year.id}/classes`}>Classes and divisions</ButtonLink>}>
          Add classes and divisions first, then place students in them.
        </EmptyState>
      </Card>
    );
  }

  return (
    <>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {data.unplaced > 0 && !data.readOnlyReason && (
        <Alert tone="warning">
          {data.unplaced} {data.unplaced === 1 ? 'student is' : 'students are'} not in a division yet.
        </Alert>
      )}
      <Tabs
        label="Classes"
        value={classId}
        onChange={setClassId}
        items={data.classes.map((c) => ({ id: c.classId, label: c.unplaced > 0 ? `${c.name} · ${c.unplaced} unplaced` : c.name }))}
      />
      <ClassPanel key={classId} scope={scope} classId={classId} schoolId={schoolId} yearStart={yearStart} yearEnd={yearEnd} />
    </>
  );
}

function ClassPanel({ scope, classId, schoolId, yearStart, yearEnd }: { scope: { schoolId: string; yearId: string }; classId: string; schoolId: string; yearStart: string | null; yearEnd: string | null }) {
  const query = useGetPlacementClassQuery({ ...scope, classId });
  return (
    <div role="tabpanel" className={styles.stack}>
      <QueryState loading={query.isLoading} error={query.error} retry={() => void query.refetch()} lines={8}>
        {query.data && <ClassView data={query.data} scope={scope} schoolId={schoolId} yearStart={yearStart} yearEnd={yearEnd} />}
      </QueryState>
    </div>
  );
}

function ClassView({ data, scope, schoolId, yearStart, yearEnd }: { data: PlacementClassDetailDto; scope: { schoolId: string; yearId: string }; schoolId: string; yearStart: string | null; yearEnd: string | null }) {
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [rule, setRule] = useState<RollRule>(data.rule);
  const [makeDefault, setMakeDefault] = useState(false);
  const [placeAll, placing] = usePlaceStudentsMutation();
  const [applyRule, applying] = useApplyRollRuleMutation();
  const [lock, locking] = useLockDivisionMutation();
  const [pin, pinning] = usePinStudentMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const canEdit = data.can.edit;
  const firstWithStudents = data.divisions.find((d) => d.students.length > 0)?.id ?? data.divisions[0]?.id ?? '';

  const guard = async (run: () => Promise<{ message: string }>) => {
    setFormError(null);
    try {
      toast((await run()).message);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const reasons = [
    data.reasons.place && `Place them automatically: ${data.reasons.place}`,
    data.reasons.balance && `Balance divisions: ${data.reasons.balance}`,
    data.reasons.apply && `Apply: ${data.reasons.apply}`,
    data.reasons.bulk && `Bulk division change: ${data.reasons.bulk}`,
  ].filter((r): r is string => !!r);

  const unplacedColumns: Column<UnplacedStudentDto>[] = [
    { key: 'name', header: 'Name', cell: (s) => s.name },
    { key: 'adm', header: 'Admission number', cell: (s) => s.admissionNo },
    { key: 'gender', header: 'Gender', cell: (s) => STUDENT_GENDER_LABELS[s.gender] },
    { key: 'dob', header: 'Date of birth', cell: (s) => formatDate(s.dob) },
    {
      key: 'act',
      header: '',
      align: 'right',
      cell: (s) => (
        <Button variant="secondary" size="sm" disabled={!canEdit} onClick={() => setDialog({ kind: 'move', target: { kind: 'unplaced', student: s } })}>
          Place one
        </Button>
      ),
    },
  ];

  const onMove = (divisionId: string) => (student: RosterStudentDto) => {
    const from = data.divisions.find((d) => d.id === divisionId);
    if (from) setDialog({ kind: 'move', target: { kind: 'placed', student, from } });
  };

  return (
    <>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <Card title="Roll numbers and balance">
        <div className={styles.stack}>
          <div className={styles.toolbar}>
            <Select
              className={styles.toolbarField}
              label="Roll number rule"
              value={rule}
              onChange={(e) => setRule(e.target.value as RollRule)}
              options={ROLL_RULES.map((r) => ({ value: r, label: ROLL_RULE_LABELS[r] + (r === data.rule ? ' (school rule)' : '') }))}
              disabled={!canEdit}
            />
            <Button
              iconLeft={<Wand2 size={16} aria-hidden="true" />}
              loading={applying.isLoading}
              disabled={!canEdit || !!data.reasons.apply}
              onClick={() => void guard(() => applyRule({ ...scope, body: { classId: data.classId, rule, makeDefault: makeDefault || undefined } }).unwrap())}
            >
              Apply to {data.name}
            </Button>
          </div>
          {data.can.setDefaultRule && (
            <Checkbox label="Use this rule for all classes from now on" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} disabled={!canEdit} />
          )}
          <div className={styles.actionRow}>
            <Button variant="secondary" iconLeft={<Scale size={16} aria-hidden="true" />} disabled={!canEdit || !!data.reasons.balance} onClick={() => setDialog({ kind: 'balance' })}>
              Balance divisions
            </Button>
            <Button variant="secondary" iconLeft={<ArrowRightLeft size={16} aria-hidden="true" />} disabled={!canEdit || !!data.reasons.bulk} onClick={() => setDialog({ kind: 'bulk', from: firstWithStudents })}>
              Bulk division change
            </Button>
          </div>
          {reasons.length > 0 && canEdit && (
            <ul className={styles.reasons}>
              {reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {data.unplaced.length > 0 && (
        <Card
          title="Not in a division yet"
          actions={
            <Button
              iconLeft={<Wand2 size={16} aria-hidden="true" />}
              loading={placing.isLoading}
              disabled={!canEdit || !!data.reasons.place}
              onClick={() => void guard(() => placeAll({ ...scope, body: { classId: data.classId } }).unwrap())}
            >
              Place them automatically
            </Button>
          }
        >
          <div className={styles.stack}>
            <p className={styles.muted}>
              {data.unplaced.length} {data.unplaced.length === 1 ? 'student' : 'students'} of {data.name} {data.unplaced.length === 1 ? 'has' : 'have'} no division. Automatic placement fills the least-full division first and keeps boys and girls even.
            </p>
            <div className={styles.tableOnly}>
              <DataTable caption="Students not in a division yet" columns={unplacedColumns} rows={data.unplaced} rowKey={(s) => s.enrolmentId} />
            </div>
            <div className={styles.cardsOnly}>
              {data.unplaced.map((s) => (
                <div key={s.enrolmentId} className={styles.itemCard}>
                  <div className={styles.itemHead}>
                    <strong>{s.name}</strong>
                    <Button variant="secondary" size="sm" disabled={!canEdit} onClick={() => setDialog({ kind: 'move', target: { kind: 'unplaced', student: s } })}>
                      Place one
                    </Button>
                  </div>
                  <span className={styles.small}>
                    {s.admissionNo} · {STUDENT_GENDER_LABELS[s.gender]} · born {formatDate(s.dob)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {data.divisions.length === 0 ? (
        <Card>
          <EmptyState icon={Layers} title={`${data.name} has no divisions yet.`}>
            Add divisions to this class on the Classes and divisions page.
          </EmptyState>
        </Card>
      ) : (
        <div className={styles.cards}>
          {data.divisions.map((d) => (
            <DivisionCard
              key={d.id}
              schoolId={schoolId}
              division={d}
              canEdit={canEdit}
              busy={locking.isLoading || pinning.isLoading}
              onMove={onMove(d.id)}
              onPin={(s) => void guard(() => pin({ ...scope, body: { enrolmentId: s.enrolmentId, pinned: !s.pinned } }).unwrap())}
              onLock={() => void guard(() => lock({ ...scope, divisionId: d.id }).unwrap())}
              onUnlock={() => setDialog({ kind: 'unlock', divisionId: d.id })}
            />
          ))}
        </div>
      )}

      {dialog?.kind === 'move' && <MoveModal scope={scope} target={dialog.target} divisions={data.divisions} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'bulk' && <BulkModal scope={scope} divisions={data.divisions} yearStart={yearStart} yearEnd={yearEnd} initialFrom={dialog.from} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'balance' && <BalanceModal scope={scope} classId={data.classId} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'unlock' &&
        (() => {
          const division = data.divisions.find((d) => d.id === dialog.divisionId);
          return division ? <UnlockModal scope={scope} division={division} onClose={() => setDialog(null)} /> : null;
        })()}
    </>
  );
}
