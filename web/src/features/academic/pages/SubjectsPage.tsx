import { BookOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import type { PeriodColumnDto, PeriodSection, PeriodsDto, SubjectDto, SubjectsDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useDeleteSubjectMutation, useEditSubjectMutation, useGetPeriodsQuery, useGetSubjectsQuery, useSavePeriodsMutation } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, Select, Tabs, useToast, type Column } from '@/components/ui';
import type { PeriodCellInput } from '@/api/dto/academic';
import { BOARD_CODE_MAX, PERIODS_ERROR, PERIODS_MAX, STARTER_NOTE, SUBJECT_TYPE_LABELS } from '@/domain/boardPack';
import { ConfirmDeleteModal } from '@/features/staff/parts/ConfirmDeleteModal';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { ClassSyllabusLinks } from '@/features/syllabus/parts/ClassSyllabusLinks';
import { SubjectDrawer } from '../parts/SubjectDrawer';
import { YearBadge } from '../parts/YearBadge';
import { YearPicker } from '../parts/YearPicker';
import { useYearChoice } from '../useYearChoice';
import styles from '../academic.module.css';

const SECTION_LABELS: Record<PeriodSection, string> = {
  pre_primary: 'Pre-primary',
  primary: 'Primary 1-5',
  middle_secondary: 'Middle and Secondary 6-10',
  senior_secondary: 'Senior Secondary 11-12',
};

type Dialog = { kind: 'subject'; subject?: SubjectDto } | { kind: 'delete'; subject: SubjectDto } | null;

/** Flow 6, screens 13 and 14: Subjects of the school and the periods per week of each class. */
export function SubjectsPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const choice = useYearChoice(schoolId);
  const yearId = choice.year?.id ?? '';
  const periods = useGetPeriodsQuery({ schoolId, yearId }, { skip: !yearId });
  const subjects = useGetSubjectsQuery(schoolId);
  const [tab, setTab] = useState('periods');
  useDocumentTitle('Subjects and periods');

  const loading = choice.isLoading || subjects.isLoading || (!!yearId && periods.isLoading);
  const error = choice.error ?? subjects.error ?? periods.error;
  const name = subjects.data?.schoolName ?? periods.data?.schoolName ?? '';

  return (
    <div className={styles.page}>
      <PageHeader
        title="Subjects and periods"
        subtitle={
          <span className={styles.inline}>
            {name}
            {choice.year && <YearBadge status={choice.year.status} reopened={choice.year.reopened} />}
          </span>
        }
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: name || 'School', to: `/schools/${schoolId}` }, { label: 'Subjects and periods' }] : undefined}
      />
      <QueryState loading={loading} error={error} retry={() => void (subjects.refetch(), periods.refetch(), choice.refetch())} lines={8}>
        <Tabs
          label="Subjects and periods"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'periods', label: 'Periods by class' },
            { id: 'list', label: 'Subject list', count: subjects.data?.subjects.length },
          ]}
        />
        {tab === 'periods' ? (
          !yearId ? (
            <Card>
              <EmptyState icon={BookOpen} title="Add an academic year first." actions={<ButtonLink to={`/schools/${schoolId}/years`}>Academic years</ButtonLink>}>
                Periods belong to the classes of a year.
              </EmptyState>
            </Card>
          ) : (
            periods.data && <Periods key={periods.data.year.id} data={periods.data} />
          )
        ) : (
          subjects.data && <SubjectList data={subjects.data} />
        )}
      </QueryState>
    </div>
  );
}

/* ---------- periods by class ---------- */

const cellKey = (col: PeriodColumnDto, subjectId: string) => `${col.key}#${subjectId}`;

function Periods({ data }: { data: PeriodsDto }) {
  const { schoolId } = useSchoolArea();
  const toast = useToast();
  const [save, { isLoading }] = useSavePeriodsMutation();
  const sections = [...new Set(data.columns.map((c) => c.section))];
  const [section, setSection] = useState<PeriodSection>(sections[0] ?? 'primary');
  const active = sections.includes(section) ? section : (sections[0] ?? 'primary');
  const columns = data.columns.filter((c) => c.section === active);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [phoneColumn, setPhoneColumn] = useState('');
  // Board code of a subject for one class only, typed but not saved yet.
  const [codeDraft, setCodeDraft] = useState<Record<string, string>>({});
  const [codeColumn, setCodeColumn] = useState('');
  // Subjects the person added to the table to give them periods in this section.
  const [extra, setExtra] = useState<string[]>([]);

  const original = (col: PeriodColumnDto, subjectId: string): string => {
    const cell = data.rows.find((r) => r.subject.id === subjectId)?.cells[col.key];
    return cell ? String(cell.periods) : '';
  };
  const value = (col: PeriodColumnDto, subjectId: string): string => draft[cellKey(col, subjectId)] ?? original(col, subjectId);
  const changed = (col: PeriodColumnDto, subjectId: string): boolean => cellKey(col, subjectId) in draft && draft[cellKey(col, subjectId)] !== original(col, subjectId);
  const originalCode = (col: PeriodColumnDto, subjectId: string): string => data.rows.find((r) => r.subject.id === subjectId)?.cells[col.key]?.effectiveCode ?? '';
  const codeValue = (col: PeriodColumnDto, subjectId: string): string => codeDraft[cellKey(col, subjectId)] ?? originalCode(col, subjectId);
  const codeChanged = (col: PeriodColumnDto, subjectId: string): boolean => cellKey(col, subjectId) in codeDraft && codeDraft[cellKey(col, subjectId)] !== originalCode(col, subjectId);
  const changes = data.columns.flatMap((col) => data.rows.filter((r) => changed(col, r.subject.id) || codeChanged(col, r.subject.id)).map((r) => ({ col, subjectId: r.subject.id })));

  const total = (col: PeriodColumnDto): number => {
    let sum = col.total;
    for (const r of data.rows) {
      if (!changed(col, r.subject.id)) continue;
      const next = Number(value(col, r.subject.id));
      sum += (Number.isFinite(next) ? next : 0) - Number(original(col, r.subject.id) || 0);
    }
    return sum;
  };

  const edit = (col: PeriodColumnDto, subjectId: string, raw: string) => {
    setErrors((e) => {
      const { [cellKey(col, subjectId)]: _gone, ...rest } = e;
      return rest;
    });
    setDraft((d) => ({ ...d, [cellKey(col, subjectId)]: raw.trim() }));
  };

  const run = async () => {
    setFormError(null);
    const next: Record<string, string> = {};
    const cells = changes.map(({ col, subjectId }): PeriodCellInput => {
      const raw = value(col, subjectId);
      const row = data.rows.find((r) => r.subject.id === subjectId);
      const code = codeChanged(col, subjectId) ? { boardCode: codeValue(col, subjectId) === (row?.subject.boardCode ?? '') ? null : codeValue(col, subjectId) } : {};
      if (raw === '') return { classId: col.classId, stream: col.stream, subjectId, periods: null, ...code };
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > PERIODS_MAX) next[cellKey(col, subjectId)] = PERIODS_ERROR;
      return { classId: col.classId, stream: col.stream, subjectId, periods: n, ...code };
    });
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await save({ schoolId, yearId: data.year.id, body: { cells } }).unwrap();
      toast(`${cells.length} ${cells.length === 1 ? 'change' : 'changes'} saved`);
      setDraft({});
      setCodeDraft({});
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const phoneCol = columns.find((c) => c.key === phoneColumn) ?? columns[0];
  const codeColumns = columns.filter((c) => c.board !== 'NONE' && c.section !== 'pre_primary');
  const codeCol = codeColumns.find((c) => c.key === codeColumn) ?? codeColumns[0];
  const shown = (r: PeriodsDto['rows'][number], cols: PeriodColumnDto[]) => extra.includes(r.subject.id) || cols.some((c) => r.cells[c.key] || changed(c, r.subject.id));
  const rowsFor = (cols: PeriodColumnDto[]) => data.rows.filter((r) => shown(r, cols));
  const addable = data.rows.filter((r) => r.subject.active && !shown(r, columns));
  const canAdd = columns.some((c) => c.editable) && addable.length > 0;

  if (data.columns.length === 0) {
    return (
      <Card>
        <EmptyState icon={BookOpen} title={`No classes in ${data.year.name} yet.`} actions={<ButtonLink to={`/schools/${schoolId}/classes`}>Classes and divisions</ButtonLink>}>
          Create the classes first, then set the periods of each.
        </EmptyState>
      </Card>
    );
  }

  const invalid = Object.keys(errors).length > 0;

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <YearPicker schoolId={schoolId} className={styles.toolbarField} />
      </div>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}
      <Alert tone="info">{STARTER_NOTE}</Alert>
      {data.bellPeriods === null && <p className={styles.small}>The bell schedule comes with Flow 7. Until then the totals are not checked against the week.</p>}

      <div className={styles.sectionTabs}>
        <Tabs label="Section" value={active} onChange={(id) => setSection(id as PeriodSection)} items={sections.map((s) => ({ id: s, label: SECTION_LABELS[s] }))} />
      </div>
      <div className={styles.sectionSelect}>
        <Select label="Section" value={active} onChange={(e) => setSection(e.target.value as PeriodSection)} options={sections.map((s) => ({ value: s, label: SECTION_LABELS[s] }))} />
      </div>

      <div className={styles.matrixWrap}>
        <table className={styles.matrix}>
          <caption className="sr-only">Periods per week by subject and class, {SECTION_LABELS[active]}</caption>
          <thead>
            <tr>
              <th scope="col" className={styles.subjectCell}>
                Subject
              </th>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={styles.num}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowsFor(columns).map((r) => (
                <tr key={r.subject.id}>
                  <th scope="row" className={styles.subjectCell}>
                    <span className={styles.docName}>
                      <span>{r.subject.name}</span>
                      <span className={styles.docMeta}>{r.subject.code}</span>
                    </span>
                  </th>
                  {columns.map((c) => {
                    const k = cellKey(c, r.subject.id);
                    return (
                      <td key={c.key} className={styles.num}>
                        <input
                          className={cn(styles.periodInput, changed(c, r.subject.id) && styles.periodChanged)}
                          inputMode="numeric"
                          aria-label={`${r.subject.name}, ${c.label}, periods per week`}
                          aria-invalid={errors[k] ? true : undefined}
                          title={errors[k]}
                          value={value(c, r.subject.id)}
                          placeholder="-"
                          disabled={!c.editable || isLoading}
                          onChange={(e) => edit(c, r.subject.id, e.target.value)}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className={styles.subjectCell}>
                Periods per week
              </th>
              {columns.map((c) => (
                <td key={c.key} className={styles.num}>
                  <strong>{total(c)}</strong>
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      {rowsFor(columns).length === 0 && <p className={styles.muted}>No subjects in these classes yet.</p>}
      {canAdd && (
        <Select
          label="Add a subject to this section"
          value=""
          placeholder="Choose a subject"
          onChange={(e) => e.target.value && setExtra((x) => [...x, e.target.value])}
          options={addable.map((r) => ({ value: r.subject.id, label: `${r.subject.name} (${r.subject.code})` }))}
        />
      )}

      <div className={styles.phoneOnly}>
        {phoneCol && (
          <>
            <Select label="Class" value={phoneCol.key} onChange={(e) => setPhoneColumn(e.target.value)} options={columns.map((c) => ({ value: c.key, label: c.label }))} />
            <ul className={styles.plainList}>
              {rowsFor([phoneCol]).map((r) => {
                const k = cellKey(phoneCol, r.subject.id);
                return (
                  <li key={r.subject.id} className={styles.phoneRow}>
                    <span className={styles.docName}>
                      <span>{r.subject.name}</span>
                      <span className={styles.docMeta}>{errors[k] ?? r.subject.code}</span>
                    </span>
                    <input
                      className={cn(styles.periodInput, changed(phoneCol, r.subject.id) && styles.periodChanged)}
                      inputMode="numeric"
                      aria-label={`${r.subject.name}, ${phoneCol.label}, periods per week`}
                      aria-invalid={errors[k] ? true : undefined}
                      value={value(phoneCol, r.subject.id)}
                      placeholder="-"
                      disabled={!phoneCol.editable || isLoading}
                      onChange={(e) => edit(phoneCol, r.subject.id, e.target.value)}
                    />
                  </li>
                );
              })}
            </ul>
            <p className={styles.small}>
              <strong>{total(phoneCol)}</strong> periods per week in {phoneCol.label}
            </p>
          </>
        )}
      </div>

      {codeCol && (
        <section className={styles.stack} aria-labelledby="board-codes">
          <h3 id="board-codes" className={styles.formTitle}>
            Board codes for one class
          </h3>
          <p className={styles.small}>Each subject uses its own board code. Change it here only where this class has a different one (for example Class 12 English). Clear the field to keep no code.</p>
          <Select label="Class" value={codeCol.key} onChange={(e) => setCodeColumn(e.target.value)} options={codeColumns.map((c) => ({ value: c.key, label: c.label }))} />
          <ul className={styles.plainList}>
            {rowsFor([codeCol])
              .filter((r) => r.cells[codeCol.key])
              .map((r) => (
                <li key={r.subject.id} className={styles.phoneRow}>
                  <span className={styles.docName}>
                    <span>{r.subject.name}</span>
                    <span className={styles.docMeta}>{r.subject.boardCode ? `Subject default ${r.subject.boardCode}` : 'No default code'}</span>
                  </span>
                  <input
                    className={cn(styles.periodInput, codeChanged(codeCol, r.subject.id) && styles.periodChanged)}
                    aria-label={`${r.subject.name}, ${codeCol.label}, board code`}
                    maxLength={BOARD_CODE_MAX}
                    value={codeValue(codeCol, r.subject.id)}
                    placeholder="-"
                    disabled={!codeCol.editable || isLoading}
                    onChange={(e) => setCodeDraft((d) => ({ ...d, [cellKey(codeCol, r.subject.id)]: e.target.value.trim() }))}
                  />
                </li>
              ))}
          </ul>
        </section>
      )}

      {data.year.status === 'current' && <ClassSyllabusLinks schoolId={schoolId} classes={columns.map((c) => ({ key: c.key, classId: c.classId, stream: c.stream, label: c.label }))} />}

      {data.can.edit && (
        <div className={styles.saveBar} role="group" aria-label="Save periods">
          <span className={styles.docMeta}>
            {changes.length === 0 ? 'No unsaved changes.' : `${changes.length} unsaved ${changes.length === 1 ? 'change' : 'changes'}${invalid ? '. Fix the highlighted numbers.' : ''}`}
          </span>
          <span className={styles.inline}>
            <Button variant="secondary" onClick={() => (setDraft({}), setCodeDraft({}), setErrors({}))} disabled={changes.length === 0 || isLoading}>
              Discard
            </Button>
            <Button onClick={() => void run()} loading={isLoading} disabled={changes.length === 0}>
              Save changes
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}

/* ---------- subject list ---------- */

function SubjectList({ data }: { data: SubjectsDto }) {
  const { schoolId } = useSchoolArea();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit] = useEditSubjectMutation();
  const [remove] = useDeleteSubjectMutation();
  const close = () => setDialog(null);
  const canEdit = data.can.edit;

  const toggle = async (s: SubjectDto) => {
    setError(null);
    try {
      await edit({ schoolId, subjectId: s.id, body: { name: s.name, nameGu: s.nameGu || undefined, code: s.code, boardCode: s.boardCode, type: s.type, active: !s.active } }).unwrap();
      toast(`${s.name} is ${s.active ? 'inactive' : 'active'}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const actions = (s: SubjectDto) =>
    canEdit ? (
      <span className={styles.rowActions}>
        <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'subject', subject: s })} aria-label={`Edit ${s.name}`}>
          Edit
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void toggle(s)} aria-label={`${s.active ? 'Make inactive' : 'Make active'} ${s.name}`}>
          {s.active ? 'Make inactive' : 'Make active'}
        </Button>
        {!s.inUse && (
          <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'delete', subject: s })} aria-label={`Delete ${s.name}`}>
            Delete
          </Button>
        )}
      </span>
    ) : null;

  const columns: Column<SubjectDto>[] = [
    {
      key: 'name',
      header: 'Subject',
      cell: (s) => (
        <span className={styles.docName}>
          <strong>{s.name}</strong>
          {s.nameGu && <span className={styles.docMeta}>{s.nameGu}</span>}
        </span>
      ),
    },
    { key: 'code', header: 'Code', cell: (s) => s.code },
    { key: 'board', header: 'Board code', cell: (s) => s.boardCode || '-' },
    { key: 'type', header: 'Type', cell: (s) => SUBJECT_TYPE_LABELS[s.type] },
    { key: 'status', header: 'Status', cell: (s) => <Badge tone={s.active ? 'success' : 'neutral'}>{s.active ? 'Active' : 'Inactive'}</Badge> },
    { key: 'actions', header: 'Actions', align: 'right', cell: actions },
  ];

  return (
    <div className={styles.stack}>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      {canEdit && (
        <div className={styles.pageActions}>
          <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'subject' })}>
            Add subject
          </Button>
        </div>
      )}
      {data.subjects.length === 0 ? (
        <Card>
          <EmptyState icon={BookOpen} title="No subjects yet.">
            The subjects of the school's boards load when the school is created. Add the rest by hand.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className={styles.wideTableOnly}>
            <Card padded={false}>
              <DataTable caption="Subjects" columns={columns} rows={data.subjects} rowKey={(s) => s.id} />
            </Card>
          </div>
          <div className={styles.wideCardsOnly}>
            {data.subjects.map((s) => (
              <div key={s.id} className={styles.itemCard}>
                <div className={styles.itemHead}>
                  <span className={styles.docName}>
                    <strong>{s.name}</strong>
                    {s.nameGu && <span className={styles.docMeta}>{s.nameGu}</span>}
                  </span>
                  <Badge tone={s.active ? 'success' : 'neutral'}>{s.active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <span className={styles.docMeta}>
                  {s.code}
                  {s.boardCode ? ` · board code ${s.boardCode}` : ''} · {SUBJECT_TYPE_LABELS[s.type]}
                </span>
                {actions(s)}
              </div>
            ))}
          </div>
        </>
      )}
      {dialog?.kind === 'subject' && <SubjectDrawer schoolId={schoolId} schoolName={data.schoolName} subject={dialog.subject} onClose={close} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDeleteModal
          title={`Delete ${dialog.subject.name}?`}
          body={`${dialog.subject.name} is not used in any class. It is removed from the subject list.`}
          action="Delete subject"
          done={`${dialog.subject.name} deleted`}
          onConfirm={() => remove({ schoolId, subjectId: dialog.subject.id }).unwrap()}
          onClose={close}
        />
      )}
    </div>
  );
}
