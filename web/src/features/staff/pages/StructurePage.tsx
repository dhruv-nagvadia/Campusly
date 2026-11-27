import { Building2, Network, Plus, UserRoundCog } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { DepartmentDto, DesignationDto, StructureDto } from '@/api/dto/staff';
import { useDeleteDepartmentMutation, useDeleteDesignationMutation, useEditDepartmentMutation, useGetStructureQuery } from '@/api/endpoints/staff';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, PageHeader, Select, Switch, useToast, type Column } from '@/components/ui';
import { ACCESS_ROLE_LABELS } from '@/domain/staff';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { ConfirmDeleteModal } from '../parts/ConfirmDeleteModal';
import { DepartmentDrawer } from '../parts/DepartmentDrawer';
import { DesignationDrawer } from '../parts/DesignationDrawer';
import { HeadDrawer } from '../parts/HeadDrawer';
import { ReportingLinesModal } from '../parts/ReportingLinesModal';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../staff.module.css';

type Dialog =
  | { kind: 'department'; department?: DepartmentDto }
  | { kind: 'head'; department: DepartmentDto }
  | { kind: 'designation'; designation?: DesignationDto }
  | { kind: 'delete-department'; department: DepartmentDto }
  | { kind: 'delete-designation'; designation: DesignationDto }
  | { kind: 'lines' }
  | null;

/** Flow 5, screens 1 and 2: Departments and designations of one school. */
export function StructurePage() {
  const { schoolId } = useSchoolArea();
  const { data, isLoading, error, refetch } = useGetStructureQuery(schoolId);
  useDocumentTitle('Departments and designations');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <Structure data={data} />}
      </QueryState>
    </div>
  );
}

function Structure({ data }: { data: StructureDto }) {
  const { isTrust } = useSchoolArea();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [editDepartment, switching] = useEditDepartmentMutation();
  const [deleteDepartment] = useDeleteDepartmentMutation();
  const [deleteDesignation] = useDeleteDesignationMutation();
  const close = () => setDialog(null);

  const { departments, can } = data;
  const selected = departments.find((d) => d.id === selectedId) ?? departments[0];
  const designations = data.designations.filter((d) => d.departmentId === selected?.id);

  const toggle = async (d: DepartmentDto, on: boolean) => {
    setSwitchError(null);
    try {
      await editDepartment({
        schoolId: data.schoolId,
        id: d.id,
        body: { name: d.name, scope: d.scope, schools: d.schools, on },
      }).unwrap();
      toast(`${d.name} is ${on ? 'on' : 'off'}`);
    } catch (e) {
      setSwitchError(errorMessage(e));
    }
  };

  const columns: Column<DesignationDto>[] = [
    {
      key: 'name',
      header: 'Designation',
      cell: (d) => (
        <span className={styles.docName}>
          <strong>{d.name}</strong>
          <span className={styles.inline}>
            {d.teaching && <Badge tone="accent">Teaching</Badge>}
            {d.police && <Badge tone="neutral">Police check</Badge>}
            {!d.appLogin && <Badge tone="neutral">No app login</Badge>}
          </span>
        </span>
      ),
    },
    { key: 'level', header: 'Level', cell: (d) => d.level },
    {
      key: 'reports',
      header: 'Reports to',
      cell: (d) => (
        <span className={styles.docName}>
          <span>{d.reportsToName ?? 'Nobody'}</span>
          {d.juniorWarning && <Badge tone="warning">More junior level</Badge>}
        </span>
      ),
    },
    { key: 'role', header: 'Default access', cell: (d) => ACCESS_ROLE_LABELS[d.role] },
    { key: 'people', header: 'People', align: 'right', cell: (d) => d.staffCount },
    { key: 'actions', header: 'Actions', align: 'right', cell: (d) => designationActions(d) },
  ];

  function designationActions(d: DesignationDto) {
    if (d.locked) return <span className={styles.small}>{d.locked}</span>;
    if (!can.edit) return null;
    return (
      <span className={styles.rowActions}>
        <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'designation', designation: d })} aria-label={`Edit ${d.name}`}>
          Edit
        </Button>
        {d.canDelete && (
          <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'delete-designation', designation: d })} aria-label={`Delete ${d.name}`}>
            Delete
          </Button>
        )}
      </span>
    );
  }

  return (
    <>
      <PageHeader
        title="Departments and designations"
        subtitle={data.schoolName}
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${data.schoolId}` }, { label: 'Departments' }] : undefined}
        actions={
          <div className={styles.pageActions}>
            <Button variant="secondary" iconLeft={<Network size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'lines' })}>
              Reporting lines
            </Button>
            {can.edit && (
              <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'department' })}>
                Add department
              </Button>
            )}
          </div>
        }
      />
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      {!selected ? (
        <Card>
          <EmptyState icon={Building2} title="No departments yet.">
            Departments appear here when the school is set up.
          </EmptyState>
        </Card>
      ) : (
        <div className={styles.split}>
          <Card title="Departments" padded>
            <div className={styles.deptPicker}>
              <Select
                label="Department"
                hideLabel
                value={selected.id}
                onChange={(e) => setSelectedId(e.target.value)}
                options={departments.map((d) => ({ value: d.id, label: `${d.name}${d.on ? '' : ' (off)'}` }))}
              />
            </div>
            <ul className={styles.deptList} aria-label="Departments">
              {departments.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className={cn(styles.deptButton, d.id === selected.id && styles.deptButtonActive, !d.on && styles.deptButtonOff)}
                    aria-current={d.id === selected.id ? 'true' : undefined}
                    onClick={() => setSelectedId(d.id)}
                  >
                    <span className={styles.nameLine}>
                      {d.name}
                      {d.scope === 'trust' && <Badge tone="info">Trust</Badge>}
                      {!d.on && <Badge tone="neutral">Off</Badge>}
                    </span>
                    <span className={styles.docMeta}>
                      {d.staffCount} {d.staffCount === 1 ? 'person' : 'people'} · {d.designationCount} designations
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card padded>
            <div className={styles.stack}>
              <div className={styles.deptPanelHead}>
                <div className={styles.docName}>
                  <h2 className={styles.formTitle}>{selected.name}</h2>
                  <span className={styles.inline}>
                    {selected.scope === 'trust' && <Badge tone="info">Managed by the Trust</Badge>}
                    {!selected.on && <Badge tone="neutral">Off</Badge>}
                    <span className={styles.docMeta}>{selected.head ? `Head: ${selected.head.name}` : 'No head yet'}</span>
                  </span>
                </div>
                {can.edit && !selected.locked && (
                  <span className={styles.rowActions}>
                    <Button size="sm" variant="secondary" iconLeft={<UserRoundCog size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'head', department: selected })} disabled={!selected.on}>
                      {selected.head ? 'Change head' : 'Set head'}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'department', department: selected })}>
                      Rename
                    </Button>
                    {selected.canDelete && (
                      <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'delete-department', department: selected })} aria-label={`Delete ${selected.name}`}>
                        Delete
                      </Button>
                    )}
                  </span>
                )}
              </div>

              {selected.locked && <Alert tone="info">{selected.locked}. You can see it here but only the Trust can change it.</Alert>}
              {switchError && <Alert tone="danger">{switchError}</Alert>}
              {can.edit && !selected.locked && (
                <Switch
                  label="Use this department"
                  checked={selected.on}
                  disabled={!!selected.switchBlocked || switching.isLoading}
                  onChange={(e) => void toggle(selected, e.target.checked)}
                  helper={selected.switchBlocked ?? 'Switch it off if the school does not have this department.'}
                />
              )}

              <div className={styles.itemHead}>
                <h3 className={styles.formTitle}>Designations</h3>
                {can.edit && !selected.locked && (
                  <Button size="sm" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'designation' })}>
                    Add designation
                  </Button>
                )}
              </div>

              {designations.length === 0 ? (
                <EmptyState icon={Building2} title="No designations yet.">
                  Add the posts people hold in {selected.name}.
                </EmptyState>
              ) : (
                <>
                  <div className={styles.tableOnly}>
                    <DataTable caption={`Designations in ${selected.name}`} columns={columns} rows={designations} rowKey={(d) => d.id} />
                  </div>
                  <div className={styles.cardsOnly}>
                    {designations.map((d) => (
                      <div key={d.id} className={styles.itemCard}>
                        <span className={styles.nameLine}>
                          {d.name}
                          {d.teaching && <Badge tone="accent">Teaching</Badge>}
                        </span>
                        <span className={styles.docMeta}>
                          Level {d.level} · Reports to {d.reportsToName ?? 'nobody'}
                        </span>
                        <span className={styles.docMeta}>
                          {ACCESS_ROLE_LABELS[d.role]} · {d.staffCount} {d.staffCount === 1 ? 'person' : 'people'}
                        </span>
                        {d.juniorWarning && <Badge tone="warning">Reports to a more junior level</Badge>}
                        {!d.locked && can.edit && (
                          <span className={styles.rowActions}>
                            <Button variant="secondary" onClick={() => setDialog({ kind: 'designation', designation: d })} aria-label={`Edit ${d.name}`}>
                              Edit
                            </Button>
                            {d.canDelete && (
                              <Button variant="ghost" onClick={() => setDialog({ kind: 'delete-designation', designation: d })} aria-label={`Delete ${d.name}`}>
                                Delete
                              </Button>
                            )}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </Card>
        </div>
      )}

      {dialog?.kind === 'department' && <DepartmentDrawer structure={data} department={dialog.department} onClose={close} />}
      {dialog?.kind === 'head' && <HeadDrawer schoolId={data.schoolId} department={dialog.department} onClose={close} />}
      {dialog?.kind === 'designation' && <DesignationDrawer structure={data} designation={dialog.designation} departmentId={selected?.id} onClose={close} />}
      {dialog?.kind === 'lines' && <ReportingLinesModal designations={data.designations} onClose={close} />}
      {dialog?.kind === 'delete-department' && (
        <ConfirmDeleteModal
          title={`Delete ${dialog.department.name}?`}
          body="The department and its designations are removed. This cannot be undone."
          action="Delete department"
          done={`${dialog.department.name} deleted`}
          onConfirm={() => deleteDepartment({ schoolId: data.schoolId, id: dialog.department.id }).unwrap()}
          onClose={close}
        />
      )}
      {dialog?.kind === 'delete-designation' && (
        <ConfirmDeleteModal
          title={`Delete ${dialog.designation.name}?`}
          body="No one holds this designation. This cannot be undone."
          action="Delete designation"
          done={`${dialog.designation.name} deleted`}
          onConfirm={() => deleteDesignation({ schoolId: data.schoolId, id: dialog.designation.id }).unwrap()}
          onClose={close}
        />
      )}
    </>
  );
}
