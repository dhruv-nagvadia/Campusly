import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import type { ElectiveGroupDto, StreamsDto } from '@/api/dto/academic';
import { useDeleteElectiveMutation, useGetStreamsQuery } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, KeyValueList, PageHeader } from '@/components/ui';
import { ConfirmDeleteModal } from '@/features/staff/parts/ConfirmDeleteModal';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { ElectiveDrawer } from '../parts/ElectiveDrawer';
import { YearBadge } from '../parts/YearBadge';
import styles from '../academic.module.css';

type Dialog = { kind: 'elective'; group?: ElectiveGroupDto } | { kind: 'delete'; group: ElectiveGroupDto } | null;

/** Flow 6, screens 11 and 12: The streams of a Class 11 or 12 with their compulsory subjects and elective groups. */
export function StreamsPage() {
  const { schoolId } = useSchoolArea();
  const { classId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetStreamsQuery({ schoolId, classId });
  useDocumentTitle(data ? `${data.class.name} streams` : 'Streams and electives');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && <Streams data={data} />}
      </QueryState>
    </div>
  );
}

function Streams({ data }: { data: StreamsDto }) {
  const { schoolId, isTrust } = useSchoolArea();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [deleteGroup] = useDeleteElectiveMutation();
  const close = () => setDialog(null);
  const { can } = data;

  return (
    <>
      <PageHeader
        title={`${data.class.name}: streams and electives`}
        subtitle={
          <span className={styles.inline}>
            {data.schoolName}
            <YearBadge status={data.year.status} reopened={data.year.reopened} />
          </span>
        }
        breadcrumb={[
          ...(isTrust ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }] : []),
          { label: 'Classes and divisions', to: `/schools/${schoolId}/classes` },
          { label: data.class.name },
        ]}
        actions={
          <div className={styles.pageActions}>
            <ButtonLink variant="secondary" to={`/schools/${schoolId}/subjects`}>
              Subjects and periods
            </ButtonLink>
            {can.edit && (
              <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'elective' })}>
                Add elective group
              </Button>
            )}
          </div>
        }
      />
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      {data.streams.map((s) => {
        const groups = data.groups.filter((g) => g.stream === s.key);
        return (
          <Card key={s.key || 'all'} title={s.label}>
            <div className={styles.stack}>
              <p className={styles.muted}>
                {s.divisions.length === 0 ? 'No division yet.' : s.divisions.map((d) => `${d.label} (${d.enrolled}/${d.capacity})`).join(', ')}
              </p>
              <h3 className={styles.formTitle}>Compulsory subjects</h3>
              {s.subjects.length === 0 ? (
                <p className={styles.muted}>No subjects yet. Add them in Subjects and periods.</p>
              ) : (
                <KeyValueList items={s.subjects.map((x) => ({ label: `${x.name} (${x.code})`, value: `${x.periods} per week` }))} />
              )}
              <h3 className={styles.formTitle}>Elective groups</h3>
              {groups.length === 0 ? (
                <EmptyState title="No elective group.">Students of this stream have the compulsory subjects only.</EmptyState>
              ) : (
                <ul className={styles.plainList}>
                  {groups.map((g) => (
                    <li key={g.id} className={styles.listItem}>
                      <div className={styles.itemHead}>
                        <span className={styles.docName}>
                          <strong>{g.name}</strong>
                          <span className={styles.docMeta}>
                            Pick {g.chooseN} of {g.subjects.length} · {g.periods} periods per week
                          </span>
                        </span>
                        {can.edit && (
                          <span className={styles.rowActions}>
                            <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'elective', group: g })} aria-label={`Edit ${g.name}`}>
                              Edit
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'delete', group: g })} aria-label={`Delete ${g.name}`}>
                              Delete
                            </Button>
                          </span>
                        )}
                      </div>
                      <span className={styles.docMeta}>{g.subjects.map((x) => x.name).join(', ')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        );
      })}

      {dialog?.kind === 'elective' && <ElectiveDrawer data={data} group={dialog.group} onClose={close} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDeleteModal
          title={`Delete ${dialog.group.name}?`}
          body={`The group is removed from ${data.class.name}. Students keep the compulsory subjects.`}
          action="Delete group"
          done={`${dialog.group.name} deleted`}
          onConfirm={() => deleteGroup({ schoolId, groupId: dialog.group.id }).unwrap()}
          onClose={close}
        />
      )}
    </>
  );
}
