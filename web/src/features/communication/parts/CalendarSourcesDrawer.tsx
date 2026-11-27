import { CalendarOff, PartyPopper, RotateCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { CalendarSourceRowDto, SchoolCalendarDto } from '@/api/dto/calendar';
import { useGetCalendarSourcesQuery, usePublishCalendarSourcesMutation } from '@/api/endpoints/calendar';
import { Alert, Badge, Button, ButtonLink, Checkbox, Drawer, EmptyState, Radio, RadioGroup, Skeleton, TextField, useToast } from '@/components/ui';
import { MAX_PUBLISH_ROWS } from '@/domain/calendar';
import { id } from '@/lib/ids';
import { rangeText, longDate } from '../calendarStaffUi';
import styles from '../calendarDrawer.module.css';

interface Props {
  schoolId: string;
  calendar: SchoolCalendarDto;
  /** The item key (`holiday:<id>`) the drawer opens at, or ''. */
  focusKey: string;
  onClose: () => void;
}

type StateFilter = 'not_shown' | 'shown' | 'all';
type SourceFilter = 'both' | 'holiday' | 'event';

const keyOf = (r: CalendarSourceRowDto): string => `${r.source}:${r.ids[0] ?? ''}`;

/** Flow 14a-3, screen a15b: the Flow 6 holidays and events of the year, and "Show to parents" for the ones ticked. Nobody is messaged. */
export function CalendarSourcesDrawer({ schoolId, calendar, focusKey, onClose }: Props) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetCalendarSourcesQuery({ schoolId, yearId: calendar.yearId });
  const [publish, { isLoading: saving }] = usePublishCalendarSourcesMutation();

  const [state, setState] = useState<StateFilter>(focusKey ? 'all' : 'not_shown');
  const [source, setSource] = useState<SourceFilter>('both');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [audience, setAudience] = useState<'all' | 'pick'>('all');
  const [classIds, setClassIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const requestId = useRef(id('req'));
  const seeded = useRef(false);
  const focusRef = useRef<HTMLLIElement | null>(null);

  const rows = useMemo(() => data?.items ?? [], [data]);
  const canPick = !!data && data.can.publish;
  const selectable = (r: CalendarSourceRowDto) => canPick && !r.shown;

  // Opened at one row ("Show to parents" on a row of the list): that row is ticked when it can be.
  useEffect(() => {
    if (!data || seeded.current) return;
    seeded.current = true;
    const row = data.items.find((r) => keyOf(r) === focusKey);
    if (row && data.can.publish && !row.shown) setSelected(new Set([keyOf(row)]));
  }, [data, focusKey]);
  useEffect(() => {
    focusRef.current?.scrollIntoView?.({ block: 'center' });
  }, [data]);

  const shownRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (state === 'not_shown' && r.shown) return false;
      if (state === 'shown' && !r.shown) return false;
      if (source !== 'both' && r.source !== source) return false;
      return needle === '' || r.title.toLowerCase().includes(needle);
    });
  }, [rows, state, source, search]);

  const chosen = rows.filter((r) => selected.has(keyOf(r)));
  const chosenIds = chosen.reduce((n, r) => n + r.ids.length, 0);
  const tooMany = chosenIds > MAX_PUBLISH_ROWS;
  const notCurrent = !calendar.parentsSee;
  const blocker = notCurrent ? 'Parents see the calendar of the current year only.' : tooMany ? `Pick at most ${MAX_PUBLISH_ROWS} dates at a time.` : null;

  const toggle = (k: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(k);
      else n.delete(k);
      return n;
    });

  const selectAll = () => setSelected(new Set([...selected, ...shownRows.filter(selectable).map(keyOf)]));

  const submit = async () => {
    if (saving || chosen.length === 0 || blocker) return;
    setFormError(null);
    if (audience === 'pick' && classIds.length === 0) {
      setFormError('Pick at least one class, or choose All classes.');
      return;
    }
    try {
      const r = await publish({
        schoolId,
        body: {
          yearId: calendar.yearId,
          items: chosen.map((x) => ({ source: x.source, ids: x.ids })),
          ...(audience === 'pick' ? { classIds } : {}),
          clientRequestId: requestId.current,
        },
      }).unwrap();
      toast(r.message);
      if (r.alreadyThere > 0) toast(r.alreadyThere === 1 ? '1 was already there.' : `${r.alreadyThere} were already there.`, 'info');
      setSelected(new Set());
      requestId.current = id('req');
    } catch (e) {
      // A refusal makes the next try a new request; a dropped connection keeps the id, so a retry cannot publish twice.
      if (isApiError(e)) requestId.current = id('req');
      if (errorCode(e) === 'SOURCE_NOT_FOUND') {
        setSelected(new Set());
        void refetch();
      }
      setFormError(errorMessage(e));
    }
  };

  const body = (() => {
    if (isLoading) return <Skeleton lines={8} />;
    if (error && !data) {
      return (
        <Alert tone="danger" title="We could not load this" action={<Button size="sm" variant="secondary" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={() => void refetch()}>Try again</Button>}>
          {errorMessage(error)}
        </Alert>
      );
    }
    if (!data) return null;
    if (rows.length === 0) {
      return (
        <EmptyState
          icon={CalendarOff}
          title="The Flow 6 calendar has no holidays or events in this year yet."
          actions={
            data.can.publish ? (
              <ButtonLink size="sm" variant="secondary" to={`/schools/${schoolId}/years`}>
                Open Academic years
              </ButtonLink>
            ) : undefined
          }
        />
      );
    }
    return (
      <div className={styles.form}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
        <p className={styles.muted} role="status">
          {`${data.notShown} of ${rows.length} ${data.notShown === 1 ? 'is' : 'are'} not shown to parents.`}
        </p>

        <div className={styles.group}>
          <div className={styles.filterRow} role="group" aria-label="Which dates">
            {(['not_shown', 'shown', 'all'] as const).map((s) => (
              <Button key={s} size="sm" variant={state === s ? 'primary' : 'secondary'} aria-pressed={state === s} onClick={() => setState(s)}>
                {s === 'not_shown' ? 'Not shown' : s === 'shown' ? 'Shown' : 'All'}
              </Button>
            ))}
          </div>
          <div className={styles.filterRow} role="group" aria-label="Which kind">
            {(['holiday', 'event', 'both'] as const).map((s) => (
              <Button key={s} size="sm" variant={source === s ? 'primary' : 'secondary'} aria-pressed={source === s} onClick={() => setSource(s)}>
                {s === 'holiday' ? 'Holidays' : s === 'event' ? 'Events' : 'Both'}
              </Button>
            ))}
          </div>
          <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Part of a name" autoComplete="off" />
        </div>

        {canPick && (
          <div className={styles.bulk}>
            <Button size="sm" variant="secondary" onClick={selectAll} disabled={shownRows.every((r) => !selectable(r))}>
              Select all not shown
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
              Clear selection
            </Button>
            <span className={styles.muted} role="status">{`${selected.size} selected`}</span>
          </div>
        )}

        {shownRows.length === 0 ? (
          <EmptyState icon={PartyPopper} title={data.notShown === 0 && state === 'not_shown' ? 'Every Flow 6 date is shown to parents.' : 'No date matches.'} />
        ) : (
          <ul className={styles.rows} aria-label="Flow 6 dates">
            {shownRows.map((r) => {
              const k = keyOf(r);
              const shownWord = r.shown ? 'shown to parents' : 'not shown to parents';
              const meta = (
                <span className={styles.rowMeta}>
                  <span>{rangeText(r.from, r.to)}</span>
                  {r.days > 1 && <span>{`${r.days} days`}</span>}
                  <Badge tone="accent">{r.source === 'holiday' ? 'Holiday' : 'Event'}</Badge>
                  {r.holidayKind && <Badge>{r.holidayKind}</Badge>}
                  {r.noTeaching && <span>No teaching on this day</span>}
                  <Badge tone={r.shown ? 'success' : 'neutral'}>{r.shown ? 'Shown to parents' : 'Not shown to parents'}</Badge>
                </span>
              );
              const label = (
                <span>
                  <span className={styles.rowTitle}>{r.title}</span>
                  {meta}
                </span>
              );
              return (
                <li key={k} ref={k === focusKey ? focusRef : undefined} className={`${styles.row} ${k === focusKey ? styles.rowFocus : ''}`}>
                  {canPick ? (
                    <Checkbox
                      label={label}
                      checked={selected.has(k)}
                      disabled={r.shown || saving}
                      aria-label={`${r.title}, ${longDate(r.from)}, ${r.source}, ${shownWord}`}
                      onChange={(e) => toggle(k, e.target.checked)}
                    />
                  ) : (
                    label
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {canPick && (
          <div className={styles.group}>
            <RadioGroup legend="Applies to" inline>
              <Radio name="sources-audience" label="All classes" checked={audience === 'all'} onChange={() => setAudience('all')} disabled={saving} />
              <Radio name="sources-audience" label="Pick classes" checked={audience === 'pick'} onChange={() => setAudience('pick')} disabled={saving} />
            </RadioGroup>
            {audience === 'pick' && (
              <ul className={styles.classList} aria-label="Classes">
                {calendar.classes.map((c) => (
                  <li key={c.id}>
                    <Checkbox
                      label={c.label}
                      checked={classIds.includes(c.id)}
                      disabled={saving}
                      onChange={(e) => setClassIds((cur) => (e.target.checked ? [...cur, c.id] : cur.filter((x) => x !== c.id)))}
                    />
                  </li>
                ))}
              </ul>
            )}
            <p className={styles.small}>Nobody is messaged when a date is shown. To announce it, send a circular and link it to the date.</p>
            {blocker && <p className={styles.small}>{blocker}</p>}
          </div>
        )}
      </div>
    );
  })();

  return (
    <Drawer
      open
      onClose={onClose}
      locked={saving}
      title="Flow 6 dates"
      subtitle={`Holidays and events from Academic years. Show the ones parents should see. ${calendar.yearName}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Close
          </Button>
          {canPick && (
            <Button loading={saving} disabled={chosen.length === 0 || blocker !== null} onClick={() => void submit()}>
              {chosen.length > 0 ? `Show ${chosen.length} ${chosen.length === 1 ? 'date' : 'dates'} to parents` : 'Show to parents'}
            </Button>
          )}
        </div>
      }
    >
      {body}
    </Drawer>
  );
}
