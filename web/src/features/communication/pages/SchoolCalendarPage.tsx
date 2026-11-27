import { CalendarDays, ChevronLeft, ChevronRight, Download, Layers, Plus, Printer, SearchX, ShieldX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { CalendarItemDto, CalendarItemType, SchoolCalendarDto } from '@/api/dto/calendar';
import { useExportSchoolCalendarMutation, useGetSchoolCalendarQuery, usePublishCalendarSourcesMutation } from '@/api/endpoints/calendar';
import { useAppSelector } from '@/app/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { YEAR_STATUS_LABELS } from '@/domain/academic';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { id } from '@/lib/ids';
import { groupByDate, isItemType, itemIndex, itemTarget, monthName, MONTH_RE } from '../calendarStaffUi';
import styles from '../calendar.module.css';
import { CalendarDaySheet } from '../parts/CalendarDaySheet';
import { CalendarEntryDrawer } from '../parts/CalendarEntryDrawer';
import { CalendarExportDialog } from '../parts/CalendarExportDialog';
import { CalendarFilters } from '../parts/CalendarFilters';
import { CalendarList } from '../parts/CalendarList';
import { CalendarMonthGrid } from '../parts/CalendarMonthGrid';
import { CalendarPrintSheet } from '../parts/CalendarPrintSheet';
import { CalendarSourcesDrawer } from '../parts/CalendarSourcesDrawer';

type Patch = Partial<Record<'year' | 'month' | 'type' | 'classId' | 'visibility' | 'q' | 'view' | 'entry' | 'panel' | 'row', string>>;

/** Flow 14a-3, screen a15: the school calendar. Month grid and list, Flow 6 holidays and events, the entries typed here, closing dates, and what parents can see. */
export function SchoolCalendarPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('School calendar');
  const toast = useToast();
  const schoolName = useAppSelector(selectActiveWorkspace)?.school?.name ?? 'Your school';
  const [params, setParams] = useSearchParams();
  const yearId = params.get('year') ?? '';
  const monthParam = params.get('month') ?? '';
  const month = MONTH_RE.test(monthParam) ? monthParam : '';
  const typeParam = params.get('type');
  const type: CalendarItemType | '' = isItemType(typeParam) ? typeParam : '';
  const classId = params.get('classId') ?? '';
  const visParam = params.get('visibility');
  const visibility: 'shown' | 'hidden' | '' = visParam === 'shown' || visParam === 'hidden' ? visParam : '';
  const q = params.get('q') ?? '';
  const view = params.get('view') === 'list' ? 'list' : 'month';
  const entryParam = params.get('entry') ?? '';
  const panel = params.get('panel') ?? '';
  const row = params.get('row') ?? '';

  const go = (patch: Patch, push = false) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: !push },
    );

  // The search box types freely; the address (and so the query) follows 300 ms after the last key.
  const [search, setSearch] = useState(q);
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => go({ q: search.trim() }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` only calls the address setter
  }, [search, q]);

  const { data, isLoading, isFetching, error, refetch } = useGetSchoolCalendarQuery(
    { schoolId, ...(yearId ? { yearId } : {}), ...(month ? { month } : {}), ...(type ? { type } : {}), ...(classId ? { classId } : {}), ...(visibility ? { visibility } : {}), ...(q ? { q } : {}) },
    { skip: schoolId === '' },
  );
  const [publish] = usePublishCalendarSourcesMutation();
  const [exportCalendar] = useExportSchoolCalendarMutation();

  const [dayDate, setDayDate] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [publishingKey, setPublishingKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // The A4 sheet is drawn, then the print dialog opens.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done, { once: true });
    const t = window.setTimeout(() => window.print(), 0);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  const byKey = useMemo(() => (data ? itemIndex(data) : new Map<string, CalendarItemDto>()), [data]);
  const groups = useMemo(() => (data ? groupByDate(data.items, data.month) : []), [data]);

  const activeFilters = (type ? 1 : 0) + (classId ? 1 : 0) + (visibility ? 1 : 0) + (q ? 1 : 0);
  const clearFilters = () => {
    setSearch('');
    go({ type: '', classId: '', visibility: '', q: '' });
  };

  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED') && !data;
  const monthError = !data && isApiError(error) ? (error.data.fields?.month ?? null) : null;

  const openItem = (item: CalendarItemDto) => {
    const t = itemTarget(item);
    if (t.kind === 'entry') go({ entry: t.id, panel: '', row: '' }, true);
    else if (t.kind === 'row') go({ panel: 'flow6', row: t.key, entry: '' }, true);
  };
  const closeDrawers = () => go({ entry: '', panel: '', row: '' });

  const publishRow = async (item: CalendarItemDto, d: SchoolCalendarDto) => {
    if (item.source !== 'holiday' && item.source !== 'event') return;
    setActionError(null);
    setPublishingKey(item.key);
    try {
      const r = await publish({ schoolId, body: { yearId: d.yearId, items: [{ source: item.source, ids: item.sourceIds }], clientRequestId: id('pub') } }).unwrap();
      toast(r.message);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setPublishingKey(null);
    }
  };

  const print = async (d: SchoolCalendarDto) => {
    setActionError(null);
    const first = d.days[0]?.date;
    const last = d.days[d.days.length - 1]?.date;
    try {
      await exportCalendar({
        schoolId,
        body: {
          format: 'print',
          yearId: d.yearId,
          ...(first ? { from: first } : {}),
          ...(last ? { to: last } : {}),
          ...(type ? { type } : {}),
          ...(classId ? { classId } : {}),
          ...(visibility ? { visibility } : {}),
          clientRequestId: id('calp'),
        },
      }).unwrap();
    } catch (e) {
      // The sheet is still printed; the person is told it was not logged.
      setActionError(`${errorMessage(e)} The print was not logged.`);
    }
    setPrinting(true);
  };

  const header = (
    <PageHeader
      title="School calendar"
      subtitle="Holidays, exams, meetings and events, and what parents can see."
      actions={
        data && (
          <div className={styles.headerActions}>
            <Button variant="secondary" iconLeft={<Layers size={16} aria-hidden="true" />} onClick={() => go({ panel: 'flow6', row: '', entry: '' }, true)}>
              {data.tiles.flow6NotShown > 0 ? `Flow 6 dates (${data.tiles.flow6NotShown})` : 'Flow 6 dates'}
            </Button>
            {data.can.export && (
              <>
                <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} disabled={printing} onClick={() => void print(data)}>
                  Print
                </Button>
                <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={() => setCsvOpen(true)}>
                  Download CSV
                </Button>
              </>
            )}
            {(data.can.create || data.yearStatus === 'closed') && (
              <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled={!data.can.create} onClick={() => go({ entry: 'new', panel: '', row: '' }, true)}>
                Add to the calendar
              </Button>
            )}
          </div>
        )
      }
    />
  );

  const body = (() => {
    if (denied) {
      return (
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error)}
        </EmptyState>
      );
    }
    if (!data && monthError) {
      return (
        <Alert tone="danger" title="We could not use that month" action={<Button size="sm" variant="secondary" onClick={() => go({ month: '' })}>Show the current month</Button>}>
          {monthError}
        </Alert>
      );
    }
    return (
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <>
            {error && (
              <Alert tone="danger" title="We could not refresh this" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
                {errorMessage(error)}
              </Alert>
            )}
            {actionError && <Alert tone="danger">{actionError}</Alert>}
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {!data.parentsSee && <p className={styles.muted}>Parents see the calendar of the current year only.</p>}

            <Card className={styles.bar}>
              <div className={styles.barTop}>
                <Select
                  label="Year"
                  value={data.yearId}
                  onChange={(e) => go({ year: e.target.value, month: '', entry: '', panel: '', row: '' })}
                  options={data.years.map((y) => ({ value: y.id, label: `${y.name} (${YEAR_STATUS_LABELS[y.status]})` }))}
                />
                <div className={styles.switch} role="group" aria-label="View">
                  <Button variant={view === 'month' ? 'primary' : 'secondary'} aria-pressed={view === 'month'} onClick={() => go({ view: '' })}>
                    Month
                  </Button>
                  <Button variant={view === 'list' ? 'primary' : 'secondary'} aria-pressed={view === 'list'} onClick={() => go({ view: 'list' })}>
                    List
                  </Button>
                </div>
              </div>
              <div className={styles.monthRow}>
                <Button variant="secondary" iconLeft={<ChevronLeft size={16} aria-hidden="true" />} aria-label="Previous month" disabled={!data.prev} onClick={() => data.prev && go({ month: data.prev })}>
                  Previous
                </Button>
                <h2 className={styles.monthHeading} aria-live="polite">
                  {data.label}
                </h2>
                <Button variant="secondary" iconRight={<ChevronRight size={16} aria-hidden="true" />} aria-label="Next month" disabled={!data.next} onClick={() => data.next && go({ month: data.next })}>
                  Next
                </Button>
                <Button
                  variant="secondary"
                  disabled={data.today < data.yearStart || data.today > data.yearEnd || data.today.slice(0, 7) === data.month}
                  onClick={() => go({ month: data.today.slice(0, 7) })}
                >
                  Today
                </Button>
              </div>
              <div className={styles.monthRow}>
                <Badge tone={data.yearStatus === 'current' ? 'accent' : data.yearStatus === 'upcoming' ? 'info' : 'neutral'}>{YEAR_STATUS_LABELS[data.yearStatus]}</Badge>
                <span className={styles.small}>{`Academic year ${data.yearName}`}</span>
              </div>
            </Card>

            <ul className={styles.tiles} aria-label={`${data.label} at a glance`}>
              <li>
                <div className={styles.tile}>
                  <span className={styles.tileLabel}>School days this month</span>
                  <span className={styles.tileValue}>{data.tiles.schoolDays}</span>
                </div>
              </li>
              <li>
                <div className={styles.tile}>
                  <span className={styles.tileLabel}>Items this month</span>
                  <span className={styles.tileValue}>{data.tiles.items}</span>
                </div>
              </li>
              <li>
                <div className={styles.tile}>
                  <span className={styles.tileLabel}>Shown to parents</span>
                  <span className={styles.tileValue}>{data.tiles.shown}</span>
                </div>
              </li>
              <li>
                {data.tiles.notShown > 0 ? (
                  <button type="button" className={cn(styles.tile, styles.tileButton)} aria-pressed={visibility === 'hidden'} onClick={() => go({ visibility: visibility === 'hidden' ? '' : 'hidden' })}>
                    <span className={styles.tileLabel}>Not shown to parents</span>
                    <span className={styles.tileValue}>{data.tiles.notShown}</span>
                  </button>
                ) : (
                  <div className={styles.tile}>
                    <span className={styles.tileLabel}>Not shown to parents</span>
                    <span className={styles.tileValue}>{data.tiles.notShown}</span>
                  </div>
                )}
              </li>
            </ul>

            {data.tiles.flow6NotShown > 0 && (
              <Alert
                tone="info"
                action={
                  data.can.publishSources ? (
                    <Button size="sm" variant="secondary" onClick={() => go({ panel: 'flow6', row: '', entry: '' }, true)}>
                      Show them
                    </Button>
                  ) : undefined
                }
              >
                {`${data.tiles.flow6NotShown} Flow 6 ${data.tiles.flow6NotShown === 1 ? 'date is' : 'dates are'} not shown to parents.`}
              </Alert>
            )}

            <CalendarFilters
              values={{ type, classId, visibility, search }}
              classes={data.classes}
              active={activeFilters}
              onType={(v) => go({ type: v })}
              onClass={(v) => go({ classId: v })}
              onVisibility={(v) => go({ visibility: v })}
              onSearch={setSearch}
              onClear={clearFilters}
            />

            <div className={cn(isFetching && styles.busy, styles.screenPart)} aria-busy={isFetching || undefined}>
              {view === 'month' && <CalendarMonthGrid data={data} byKey={byKey} onItem={openItem} onDay={setDayDate} />}
              {data.items.length === 0 ? (
                <Card>
                  {activeFilters > 0 ? (
                    <EmptyState icon={SearchX} title="No item matches.">
                      <Button variant="secondary" size="sm" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    </EmptyState>
                  ) : (
                    <EmptyState
                      icon={CalendarDays}
                      title={`Nothing is planned in ${monthName(data.month)}.`}
                      actions={
                        data.can.create ? (
                          <Button size="sm" onClick={() => go({ entry: 'new', panel: '', row: '' }, true)}>
                            Add to the calendar
                          </Button>
                        ) : undefined
                      }
                    >
                      Add an exam, a meeting or an event.
                    </EmptyState>
                  )}
                </Card>
              ) : (
                <div className={view === 'month' ? styles.onlyPhone : undefined}>
                  <CalendarList schoolId={schoolId} groups={groups} onOpen={openItem} onPublish={(i) => void publishRow(i, data)} publishingKey={publishingKey} />
                </div>
              )}
            </div>
          </>
        )}
      </QueryState>
    );
  })();

  const day = data && dayDate ? data.days.find((d) => d.date === dayDate) : undefined;

  return (
    <div className={styles.page}>
      <div className={cn(styles.screenPart, 'no-print')}>
        {header}
        {body}
      </div>
      {data && day && (
        <CalendarDaySheet
          schoolId={schoolId}
          day={day}
          items={day.itemKeys.flatMap((k) => byKey.get(k) ?? [])}
          canAdd={data.can.create}
          onOpen={openItem}
          onPublish={(i) => void publishRow(i, data)}
          publishingKey={publishingKey}
          onAdd={() => {
            setDayDate(null);
            go({ entry: 'new', panel: '', row: '' }, true);
          }}
          onClose={() => setDayDate(null)}
        />
      )}
      {data && entryParam !== '' && <CalendarEntryDrawer schoolId={schoolId} entryId={entryParam === 'new' ? null : entryParam} calendar={data} onClose={closeDrawers} />}
      {data && panel === 'flow6' && <CalendarSourcesDrawer schoolId={schoolId} calendar={data} focusKey={row} onClose={closeDrawers} />}
      {data && csvOpen && <CalendarExportDialog schoolId={schoolId} data={data} filters={{ type, classId, visibility }} onClose={() => setCsvOpen(false)} />}
      {data && printing && <CalendarPrintSheet data={data} byKey={byKey} schoolName={schoolName} />}
    </div>
  );
}
