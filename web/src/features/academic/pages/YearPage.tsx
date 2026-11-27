import { CalendarDays, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { EventDto, HolidayDto, YearDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useGetYearQuery, useRemoveEventMutation, useRemoveHolidayMutation, useDeleteYearMutation } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, IconButton, KeyValueList, PageHeader, Tabs, useToast, type Column } from '@/components/ui';
import { HOLIDAY_SOURCE_LABELS, HOLIDAY_TYPE_LABELS, SATURDAY_RULE_LABELS, weekDayName } from '@/domain/academic';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { formatDate, formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { ConfirmDeleteModal } from '@/features/staff/parts/ConfirmDeleteModal';
import { EventDrawer } from '../parts/EventDrawer';
import { HolidayDrawer } from '../parts/HolidayDrawer';
import { TemplateReviewModal } from '../parts/TemplateReviewModal';
import { YearBadge } from '../parts/YearBadge';
import { YearDrawer } from '../parts/YearDrawer';
import { YearStatusModal, type StatusAction } from '../parts/YearStatusModal';
import styles from '../academic.module.css';

type Dialog = { kind: 'edit' } | { kind: 'status'; action: StatusAction } | { kind: 'holiday' } | { kind: 'template' } | { kind: 'event' } | { kind: 'delete' } | null;

/** Flow 6, screens 3 to 7: One academic year with its dates, terms, holidays and events. */
export function YearPage() {
  const { schoolId } = useSchoolArea();
  const { yearId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetYearQuery({ schoolId, yearId });
  useDocumentTitle(data ? `Academic year ${data.name}` : 'Academic year');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && <Year year={data} />}
      </QueryState>
    </div>
  );
}

function Year({ year }: { year: YearDto }) {
  const { schoolId, isTrust } = useSchoolArea();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState('holidays');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [removeHoliday] = useRemoveHolidayMutation();
  const [removeEvent] = useRemoveEventMutation();
  const [deleteYear] = useDeleteYearMutation();
  const close = () => setDialog(null);
  const { can } = year;

  const remove = async (run: () => Promise<unknown>, done: string) => {
    setError(null);
    try {
      await run();
      toast(done);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const holidayColumns: Column<HolidayDto>[] = [
    { key: 'date', header: 'Date', cell: (h) => `${formatDate(h.date)} · ${weekDayName(h.date)}` },
    { key: 'name', header: 'Holiday', cell: (h) => h.name },
    { key: 'type', header: 'Type', cell: (h) => <Badge tone={h.type === 'school' ? 'neutral' : 'info'}>{HOLIDAY_TYPE_LABELS[h.type]}</Badge> },
    { key: 'source', header: 'Source', cell: (h) => HOLIDAY_SOURCE_LABELS[h.source] },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (h) =>
        can.calendar ? <IconButton label={`Remove ${h.name} on ${formatDate(h.date)}`} icon={<Trash2 size={18} />} onClick={() => void remove(() => removeHoliday({ schoolId, yearId: year.id, holidayId: h.id }).unwrap(), `${h.name} removed`)} /> : null,
    },
  ];

  const eventColumns: Column<EventDto>[] = [
    { key: 'date', header: 'Date', cell: (e) => `${formatDate(e.date)} · ${weekDayName(e.date)}` },
    {
      key: 'name',
      header: 'Event',
      cell: (e) => (
        <span className={styles.docName}>
          <strong>{e.name}</strong>
          {e.note && <span className={styles.docMeta}>{e.note}</span>}
        </span>
      ),
    },
    { key: 'teaching', header: 'Classes', cell: (e) => (e.noTeaching ? <Badge tone="warning">No teaching</Badge> : 'Run as usual') },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (e) =>
        can.calendar ? <IconButton label={`Remove ${e.name}`} icon={<Trash2 size={18} />} onClick={() => void remove(() => removeEvent({ schoolId, yearId: year.id, eventId: e.id }).unwrap(), `${e.name} removed`)} /> : null,
    },
  ];

  return (
    <>
      <PageHeader
        title={year.name}
        subtitle={
          <span className={styles.inline}>
            {year.schoolName}
            <YearBadge status={year.status} reopened={year.reopened} />
          </span>
        }
        breadcrumb={[
          ...(isTrust ? [{ label: 'Schools', to: '/schools' }, { label: year.schoolName, to: `/schools/${schoolId}` }] : []),
          { label: 'Academic years', to: `/schools/${schoolId}/years` },
          { label: year.name },
        ]}
        actions={
          <div className={styles.pageActions}>
            <ButtonLink variant="secondary" to={`/schools/${schoolId}/years/${year.id}/calendar`} iconLeft={<CalendarDays size={16} aria-hidden="true" />}>
              Calendar
            </ButtonLink>
            {can.edit && (
              <Button variant="secondary" iconLeft={<Pencil size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'edit' })}>
                Edit
              </Button>
            )}
            {can.remove && (
              <Button variant="secondary" iconLeft={<Trash2 size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'delete' })}>
                Delete
              </Button>
            )}
            {can.reopen && (
              <Button variant="secondary" onClick={() => setDialog({ kind: 'status', action: 'reopen' })}>
                Reopen
              </Button>
            )}
            {can.close && (
              <Button variant="secondary" onClick={() => setDialog({ kind: 'status', action: 'close' })}>
                Close year
              </Button>
            )}
            {can.makeCurrent && <Button onClick={() => setDialog({ kind: 'status', action: 'make_current' })}>Make current</Button>}
          </div>
        }
      />
      {year.readOnlyReason && <Alert tone="info">{year.readOnlyReason}</Alert>}
      {year.reopen && (
        <Alert tone="warning" title="Reopened for changes">
          {year.reopen.by} reopened this year on {formatDateTime(year.reopen.at)}: {year.reopen.reason}
        </Alert>
      )}
      {error && <Alert tone="danger">{error}</Alert>}

      <div className={styles.summary}>
        <Stat label="School days" value={year.schoolDays} />
        <Stat label="Holidays" value={year.holidays.length} />
        <Stat label="Events" value={year.events.length} />
        <Stat label="Classes" value={year.classCount} />
      </div>

      <div className={styles.pair}>
        <Card title="Dates and rules">
          <KeyValueList
            items={[
              { label: 'Starts', value: formatDate(year.start) },
              { label: 'Ends', value: formatDate(year.end) },
              { label: 'Length', value: year.lengthText },
              { label: 'Working days', value: year.workingDays.join(', ') },
              { label: 'Saturdays', value: SATURDAY_RULE_LABELS[year.saturdayRule] },
              ...(year.closedBy && year.closedAt ? [{ label: 'Closed by', value: `${year.closedBy}, ${formatDate(year.closedAt)}` }] : []),
            ]}
          />
        </Card>
        <Card title="Terms">
          <KeyValueList items={year.terms.map((t) => ({ label: t.name, value: `${formatDate(t.start)} to ${formatDate(t.end)}` }))} />
        </Card>
      </div>

      <Tabs
        label="Calendar lists"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'holidays', label: 'Holidays', count: year.holidays.length },
          { id: 'events', label: 'Events', count: year.events.length },
        ]}
      />

      {tab === 'holidays' ? (
        <div role="tabpanel" className={styles.stack}>
          {can.calendar && (
            <div className={styles.pageActions}>
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'template' })}>
                Review Gujarat list
              </Button>
              <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'holiday' })}>
                Add holiday
              </Button>
            </div>
          )}
          {year.holidays.length === 0 ? (
            <Card>
              <EmptyState icon={CalendarDays} title="No holidays yet.">
                Review the Gujarat list for national and state holidays, or add the school's own.
              </EmptyState>
            </Card>
          ) : (
            <>
              <div className={styles.tableOnly}>
                <Card padded={false}>
                  <DataTable caption="Holidays" columns={holidayColumns} rows={year.holidays} rowKey={(h) => h.id} />
                </Card>
              </div>
              <div className={styles.cardsOnly}>
                {year.holidays.map((h) => (
                  <div key={h.id} className={styles.itemCard}>
                    <div className={styles.itemHead}>
                      <span className={styles.docName}>
                        <strong>{h.name}</strong>
                        <span className={styles.docMeta}>
                          {formatDate(h.date)} · {weekDayName(h.date)}
                        </span>
                      </span>
                      {can.calendar && <IconButton label={`Remove ${h.name} on ${formatDate(h.date)}`} icon={<Trash2 size={18} />} onClick={() => void remove(() => removeHoliday({ schoolId, yearId: year.id, holidayId: h.id }).unwrap(), `${h.name} removed`)} />}
                    </div>
                    <span className={styles.inline}>
                      <Badge tone={h.type === 'school' ? 'neutral' : 'info'}>{HOLIDAY_TYPE_LABELS[h.type]}</Badge>
                      <span className={styles.docMeta}>{HOLIDAY_SOURCE_LABELS[h.source]}</span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <div role="tabpanel" className={styles.stack}>
          {can.calendar && (
            <div className={styles.pageActions}>
              <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'event' })}>
                Add event
              </Button>
            </div>
          )}
          {year.events.length === 0 ? (
            <Card>
              <EmptyState icon={CalendarDays} title="No events yet.">
                Sports day, parent meetings, annual day. Mark a day as no teaching to keep the timetable free.
              </EmptyState>
            </Card>
          ) : (
            <>
              <div className={styles.tableOnly}>
                <Card padded={false}>
                  <DataTable caption="Events" columns={eventColumns} rows={year.events} rowKey={(e) => e.id} />
                </Card>
              </div>
              <div className={styles.cardsOnly}>
                {year.events.map((e) => (
                  <div key={e.id} className={styles.itemCard}>
                    <div className={styles.itemHead}>
                      <span className={styles.docName}>
                        <strong>{e.name}</strong>
                        <span className={styles.docMeta}>
                          {formatDate(e.date)} · {weekDayName(e.date)}
                        </span>
                      </span>
                      {can.calendar && <IconButton label={`Remove ${e.name}`} icon={<Trash2 size={18} />} onClick={() => void remove(() => removeEvent({ schoolId, yearId: year.id, eventId: e.id }).unwrap(), `${e.name} removed`)} />}
                    </div>
                    {e.note && <span className={styles.docMeta}>{e.note}</span>}
                    {e.noTeaching && <Badge tone="warning">No teaching</Badge>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {dialog?.kind === 'edit' && <YearDrawer schoolId={schoolId} schoolName={year.schoolName} year={year} onClose={close} />}
      {dialog?.kind === 'status' && <YearStatusModal schoolId={schoolId} year={year} action={dialog.action} onClose={close} />}
      {dialog?.kind === 'holiday' && <HolidayDrawer schoolId={schoolId} year={year} onClose={close} />}
      {dialog?.kind === 'template' && <TemplateReviewModal schoolId={schoolId} yearId={year.id} yearName={year.name} onClose={close} />}
      {dialog?.kind === 'event' && <EventDrawer schoolId={schoolId} year={year} onClose={close} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDeleteModal
          title={`Delete ${year.name}?`}
          body={`${year.name} has no classes. Its holidays and events are deleted with it.`}
          action="Delete year"
          done={`${year.name} deleted`}
          onConfirm={async () => {
            await deleteYear({ schoolId, yearId: year.id }).unwrap();
            void navigate(`/schools/${schoolId}/years`, { replace: true });
          }}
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
