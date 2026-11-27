import { DoorOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import type { RoomDto, RoomsDto } from '@/api/dto/academic';
import { useDeleteRoomMutation, useGetRoomsQuery } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, PageHeader, type Column } from '@/components/ui';
import { ROOM_STATUS_LABELS, ROOM_TYPE_LABELS } from '@/domain/academic';
import { ConfirmDeleteModal } from '@/features/staff/parts/ConfirmDeleteModal';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { RoomDrawer } from '../parts/RoomDrawer';
import styles from '../academic.module.css';

type Dialog = { kind: 'room'; room?: RoomDto } | { kind: 'delete'; room: RoomDto } | null;

/** Flow 6, screen 15: The rooms of one school: classrooms, labs, library, hall and ground. */
export function RoomsPage() {
  const { schoolId } = useSchoolArea();
  const { data, isLoading, error, refetch } = useGetRoomsQuery(schoolId);
  useDocumentTitle('Rooms');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <Rooms data={data} />}
      </QueryState>
    </div>
  );
}

function Rooms({ data }: { data: RoomsDto }) {
  const { schoolId, isTrust } = useSchoolArea();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [remove] = useDeleteRoomMutation();
  const close = () => setDialog(null);
  const canEdit = data.can.edit;

  const actions = (r: RoomDto) =>
    canEdit ? (
      <span className={styles.rowActions}>
        <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'room', room: r })} aria-label={`Edit ${r.name}`}>
          Edit
        </Button>
        {r.canDelete && (
          <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'delete', room: r })} aria-label={`Delete ${r.name}`}>
            Delete
          </Button>
        )}
      </span>
    ) : null;

  const usedBy = (r: RoomDto) => (r.usedBy.length === 0 ? (r.canBeHome ? 'Free' : '-') : r.usedBy.join(', '));

  const columns: Column<RoomDto>[] = [
    { key: 'name', header: 'Room', cell: (r) => <strong>{r.name}</strong> },
    { key: 'type', header: 'Type', cell: (r) => ROOM_TYPE_LABELS[r.type] },
    { key: 'floor', header: 'Floor', cell: (r) => r.floor || '-' },
    { key: 'capacity', header: 'Seats', align: 'right', cell: (r) => r.capacity },
    { key: 'home', header: 'Home of', cell: usedBy },
    { key: 'status', header: 'Status', cell: (r) => <Badge tone={r.status === 'in_use' ? 'success' : 'neutral'}>{ROOM_STATUS_LABELS[r.status]}</Badge> },
    { key: 'actions', header: 'Actions', align: 'right', cell: actions },
  ];

  return (
    <>
      <PageHeader
        title="Rooms"
        subtitle={data.schoolName}
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Rooms' }] : undefined}
        actions={
          canEdit && (
            <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'room' })}>
              Add room
            </Button>
          )
        }
      />
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      {data.rooms.length === 0 ? (
        <Card>
          <EmptyState
            icon={DoorOpen}
            title="No rooms yet."
            actions={
              canEdit ? (
                <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'room' })}>
                  Add room
                </Button>
              ) : undefined
            }
          >
            Add the classrooms first. Each division can then be given a home room.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className={styles.wideTableOnly}>
            <Card padded={false}>
              <DataTable caption="Rooms" columns={columns} rows={data.rooms} rowKey={(r) => r.id} />
            </Card>
          </div>
          <div className={styles.wideCardsOnly}>
            {data.rooms.map((r) => (
              <div key={r.id} className={styles.itemCard}>
                <div className={styles.itemHead}>
                  <span className={styles.docName}>
                    <strong>{r.name}</strong>
                    <span className={styles.docMeta}>
                      {ROOM_TYPE_LABELS[r.type]}
                      {r.floor ? ` · ${r.floor}` : ''} · {r.capacity} seats
                    </span>
                  </span>
                  <Badge tone={r.status === 'in_use' ? 'success' : 'neutral'}>{ROOM_STATUS_LABELS[r.status]}</Badge>
                </div>
                {r.canBeHome && <span className={styles.docMeta}>Home of: {usedBy(r)}</span>}
                {actions(r)}
              </div>
            ))}
          </div>
        </>
      )}

      {dialog?.kind === 'room' && <RoomDrawer schoolId={schoolId} schoolName={data.schoolName} room={dialog.room} onClose={close} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDeleteModal
          title={`Delete ${dialog.room.name}?`}
          body={`${dialog.room.name} has never been a home room, so it is removed from the list.`}
          action="Delete room"
          done={`${dialog.room.name} deleted`}
          onConfirm={() => remove({ schoolId, roomId: dialog.room.id }).unwrap()}
          onClose={close}
        />
      )}
    </>
  );
}
