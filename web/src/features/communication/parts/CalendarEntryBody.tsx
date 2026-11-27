import { Lock } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { CalendarEntryDetailDto, CalendarPreviewDto, CalendarType, SchoolCalendarDto } from '@/api/dto/calendar';
import { useCreateCalendarEntryMutation, usePreviewCalendarChangeMutation, useUpdateCalendarEntryMutation } from '@/api/endpoints/calendar';
import { Alert, Badge, Button, Checkbox, Drawer, Radio, RadioGroup, Select, Switch, TextArea, TextField, useToast } from '@/components/ui';
import { CALENDAR_SOURCE_LABELS, CALENDAR_TYPE_LABELS, CALENDAR_TYPES, REPEATABLE_TYPES } from '@/domain/calendar';
import { formatDateTime } from '@/lib/format';
import { id } from '@/lib/ids';
import { focusFirstError, serverFields } from '../../students/forms';
import { canRemind, checkDraft, classIdsOf, createBody, draftOf, emptyDraft, repeatCount, sameDraft, updateBody, type EntryDraft, type RepeatKind } from '../calendarEntryForm';
import { fullDate, shortDate } from '../calendarStaffUi';
import styles from '../calendarDrawer.module.css';
import { CalendarCancelDialog, CalendarDeleteDialog, CalendarDiscardDialog, CalendarVisibilityDialog } from './CalendarEntryDialogs';
import { CalendarLinkPicker } from './CalendarLinkPicker';
import { PreviewLine } from './CalendarPreviewLine';

const FORM_ID = 'calendar-entry-form';
const KNOWN_FIELDS = ['title', 'type', 'from', 'to', 'classIds', 'note', 'circularId', 'until', 'remind'];

interface Props {
  schoolId: string;
  calendar: SchoolCalendarDto;
  /** The entry with its history, or null when adding. */
  detail: CalendarEntryDetailDto | null;
  /** Read the entry again; gives its version, or null when that failed. */
  reread: () => Promise<number | null>;
  onClose: () => void;
}

type Dialog = null | 'cancel' | 'hide' | 'show' | 'delete' | 'discard';

const classKey = (ids: string[]): string => [...ids].sort().join(',');

/** The form of screen a16. Mounted once per open drawer; the entry shown follows the server answer while what was typed stays in the form. */
export function CalendarEntryBody({ schoolId, calendar, detail, reread, onClose }: Props) {
  const toast = useToast();
  const item = detail?.item ?? null;
  const create = item === null;
  const entryId = item?.entryId ?? '';

  const initial = useRef<EntryDraft>(
    item
      ? draftOf(item)
      : { ...emptyDraft(), ...(calendar.today >= calendar.yearStart && calendar.today <= calendar.yearEnd ? { from: calendar.today, to: calendar.today } : { from: calendar.yearStart, to: calendar.yearStart }) },
  );
  const [draft, setDraft] = useState<EntryDraft>(initial.current);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [baseVersion, setBaseVersion] = useState(item?.version ?? 0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const requestId = useRef(id('req'));

  const [createEntry, { isLoading: creating }] = useCreateCalendarEntryMutation();
  const [updateEntry, { isLoading: updating }] = useUpdateCalendarEntryMutation();
  const [ask] = usePreviewCalendarChangeMutation();
  const busy = creating || updating;

  const readOnly = create ? !calendar.can.create : !item.can.edit;
  const datesLocked = !create && !item.can.changeDates;
  const fieldsOff = readOnly || busy;
  const datesOff = fieldsOff || datesLocked;
  const cancelled = item?.status === 'cancelled';

  const cancelledLine = (() => {
    if (!cancelled || !detail) return null;
    const h = detail.history.find((x) => x.kind === 'cancelled');
    return h ? `Cancelled on ${fullDate(new Date(h.at).toISOString().slice(0, 10))} by ${h.by}. ${h.text}` : (item?.change?.text ?? 'This entry is cancelled.');
  })();
  const readOnlyLine = readOnly ? (cancelledLine ?? calendar.readOnlyReason ?? item?.lockReason ?? 'You can read this entry but not change it.') : null;
  const lockLine = !readOnly && datesLocked ? (item?.lockReason ?? 'Title, type and dates cannot be changed for this entry.') : null;

  const dirty = !sameDraft(draft, initial.current);
  const ctx = {
    create,
    datesLocked,
    yearName: calendar.yearName,
    yearStart: calendar.yearStart,
    yearEnd: calendar.yearEnd,
    titleMax: calendar.limits.titleMax,
    noteMax: calendar.limits.noteMax,
    maxRepeats: calendar.limits.maxRepeats,
  };

  /* ---------- who would be told by a change of dates or classes ---------- */
  const datesMoved = !create && !datesLocked && !readOnly && (draft.from !== initial.current.from || draft.to !== initial.current.to);
  const classesMoved = !create && !readOnly && classKey(classIdsOf(draft)) !== classKey(classIdsOf(initial.current));
  const asking = (datesMoved || classesMoved) && draft.from !== '' && draft.to !== '' && draft.to >= draft.from;
  const [preview, setPreview] = useState<CalendarPreviewDto | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const seq = useRef(0);
  const classes = classKey(classIdsOf(draft));
  useEffect(() => {
    if (!asking) return;
    const n = ++seq.current;
    const t = setTimeout(() => {
      const moved = draft.from !== initial.current.from || draft.to !== initial.current.to;
      const regrouped = classKey(classIdsOf(draft)) !== classKey(classIdsOf(initial.current));
      ask({ schoolId, body: { entryId, action: 'update', ...(moved ? { from: draft.from, to: draft.to } : {}), ...(regrouped ? { classIds: classIdsOf(draft) } : {}) } })
        .unwrap()
        .then((p) => {
          if (n !== seq.current) return;
          setPreview(p);
          setPreviewError(null);
        })
        .catch((e: unknown) => {
          if (n !== seq.current) return;
          setPreview(null);
          setPreviewError(errorMessage(e));
        });
    }, 300);
    return () => clearTimeout(t);
  }, [asking, draft.from, draft.to, classes, entryId, schoolId, ask]); // eslint-disable-line react-hooks/exhaustive-deps -- the draft is read for the dates and classes above

  const clear = (key: string) => setErrors((e) => ({ ...e, [key]: '' }));
  const set = <K extends keyof EntryDraft>(key: K, value: EntryDraft[K], errorKey: string = key) => {
    setDraft((d) => ({ ...d, [key]: value }));
    clear(errorKey);
  };
  const setFrom = (v: string) => {
    setDraft((d) => ({ ...d, from: v, to: d.to === '' || d.to === d.from || d.to < v ? v : d.to }));
    clear('from');
    clear('to');
  };

  const series = create && draft.repeat !== 'none' ? repeatCount(draft.from, draft.until, draft.repeat, calendar.limits.maxRepeats) : 1;
  const repeatOk = create && REPEATABLE_TYPES.includes(draft.type) && draft.from !== '' && draft.from === draft.to;

  const requestClose = () => {
    if (dirty && !busy) setDialog('discard');
    else onClose();
  };

  const submit = async () => {
    if (busy || readOnly) return;
    setFormError(null);
    setConflict(false);
    const found = checkDraft(draft, ctx);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstError();
      return;
    }
    try {
      const r = create
        ? await createEntry({ schoolId, body: createBody(draft, calendar.yearId, requestId.current) }).unwrap()
        : await updateEntry({ schoolId, entryId, body: updateBody(draft, item.showToParents, baseVersion, requestId.current) }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      // A refusal from the server makes the next try a new request; a dropped connection keeps the id, so a retry cannot save twice.
      if (isApiError(e)) requestId.current = id('req');
      const code = errorCode(e);
      const fields = serverFields(e);
      const map: Record<string, string> = {};
      for (const [k, v] of Object.entries(fields ?? {})) map[k === 'repeat.until' || k === 'repeat' ? 'until' : k] = v;
      if (code === 'LINK_TAKEN' && !map.circularId) map.circularId = errorMessage(e);
      if (code === 'DATE_PASSED' && !map.from) map.from = errorMessage(e);
      if (code === 'ENTRY_CHANGED') {
        setConflict(true);
        const v = await reread();
        if (v !== null) setBaseVersion(v);
        return;
      }
      const loose = Object.entries(map).filter(([k]) => !KNOWN_FIELDS.includes(k));
      if (Object.keys(map).length > loose.length) {
        setErrors(map);
        focusFirstError();
      }
      if (Object.keys(map).length === 0 || loose.length > 0) setFormError(loose.length > 0 ? (loose[0]?.[1] ?? errorMessage(e)) : errorMessage(e));
      if (code === 'ENTRY_CANCELLED' || code === 'SOURCE_LOCKED' || code === 'YEAR_CLOSED') void reread();
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  /* ---------- pieces ---------- */
  const header = item ? (
    <span className={styles.chips}>
      <Badge tone="accent">{CALENDAR_TYPE_LABELS[draftOf(item).type]}</Badge>
      <Badge tone={item.shown ? 'success' : 'neutral'}>{item.shown ? 'Shown to parents' : 'Not shown to parents'}</Badge>
      {cancelled && <Badge tone="danger">Cancelled</Badge>}
      {item.source !== 'own' && <Badge>{CALENDAR_SOURCE_LABELS[item.source]}</Badge>}
      {item.series && <Badge>{item.series.text}</Badge>}
    </span>
  ) : (
    `Academic year ${calendar.yearName}`
  );

  const showReason = (() => {
    if (!item || item.can.show) return null;
    if (!calendar.parentsSee) return 'Parents see the calendar of the current year only.';
    return readOnlyLine ?? item.lockReason ?? 'This entry cannot be shown or hidden now.';
  })();

  const deleteReason = (() => {
    if (!item || readOnly) return null;
    if (item.source !== 'own') return item.source === 'holiday' || item.source === 'event' ? 'A Flow 6 date cannot be deleted here. Hide or cancel it.' : null;
    return item.can.delete ? null : 'This entry was shown to parents. Cancel it instead so they are told.';
  })();

  const saveLabel = create ? (series > 1 ? `Add ${series} entries` : 'Add to the calendar') : 'Save';

  return (
    <>
      <Drawer
        open
        onClose={requestClose}
        locked={busy}
        title={create ? 'Add to the calendar' : (item?.title ?? 'Calendar entry')}
        subtitle={header}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={requestClose} disabled={busy}>
              Close
            </Button>
            {!readOnly && (
              <Button type="submit" form={FORM_ID} loading={busy} disabled={!create && !dirty}>
                {saveLabel}
              </Button>
            )}
          </div>
        }
      >
        <form id={FORM_ID} className={styles.form} onSubmit={onSubmit} noValidate>
          {formError && <Alert tone="danger">{formError}</Alert>}
          {conflict && <Alert tone="warning">Someone changed this entry. The latest version is shown.</Alert>}
          {readOnlyLine && <Alert tone={cancelled ? 'warning' : 'info'}>{readOnlyLine}</Alert>}
          {detail?.sourceText && <p className={styles.muted}>{detail.sourceText}</p>}
          {item?.series && <p className={styles.muted}>{`${item.series.text}. Changes apply to this date only.`}</p>}

          <TextField
            label="Title"
            required
            value={draft.title}
            disabled={datesOff}
            maxLength={calendar.limits.titleMax + 20}
            data-autofocus={create ? '' : undefined}
            onChange={(e) => set('title', e.target.value)}
            error={errors.title}
            helper={`${draft.title.trim().length} of ${calendar.limits.titleMax}`}
          />

          <RadioGroup legend="Type" inline>
            {CALENDAR_TYPES.map((t: CalendarType) => (
              <Radio key={t} name="calendar-entry-type" label={CALENDAR_TYPE_LABELS[t]} checked={draft.type === t} disabled={datesOff} onChange={() => set('type', t)} />
            ))}
          </RadioGroup>
          {draft.type === 'holiday' && <p className={styles.muted}>This does not make the day a holiday in attendance or the timetable. Add it under Academic years for that.</p>}

          <div className={styles.twoCols}>
            <TextField label="From" type="date" required value={draft.from} min={calendar.yearStart} max={calendar.yearEnd} disabled={datesOff} onChange={(e) => setFrom(e.target.value)} error={errors.from} />
            <TextField label="To" type="date" required value={draft.to} min={draft.from || calendar.yearStart} max={calendar.yearEnd} disabled={datesOff} onChange={(e) => set('to', e.target.value)} error={errors.to} />
          </div>
          {lockLine && (
            <p className={styles.lockLine}>
              <Lock size={14} aria-hidden="true" />
              <span>{lockLine}</span>
            </p>
          )}

          <div className={styles.group}>
            <RadioGroup legend="Applies to" {...(errors.classIds ? { error: errors.classIds } : {})}>
              <Radio name="calendar-entry-audience" label="All classes" checked={draft.audience === 'all'} disabled={fieldsOff} onChange={() => set('audience', 'all', 'classIds')} />
              <Radio name="calendar-entry-audience" label="Pick classes" checked={draft.audience === 'pick'} disabled={fieldsOff} onChange={() => set('audience', 'pick', 'classIds')} />
            </RadioGroup>
            {draft.audience === 'pick' && (
              <ul className={styles.classList} aria-label="Classes">
                {calendar.classes.map((c) => (
                  <li key={c.id}>
                    <Checkbox
                      label={c.label}
                      checked={draft.classIds.includes(c.id)}
                      disabled={fieldsOff}
                      onChange={(e) => set('classIds', e.target.checked ? [...draft.classIds, c.id] : draft.classIds.filter((x) => x !== c.id), 'classIds')}
                    />
                  </li>
                ))}
              </ul>
            )}
            <p className={styles.small}>Parents of these classes see it.</p>
          </div>

          {create ? (
            <Switch
              label="Show to parents"
              checked={draft.showToParents && calendar.parentsSee}
              disabled={fieldsOff || !calendar.parentsSee}
              onChange={(e) => set('showToParents', e.target.checked)}
              helper={calendar.parentsSee ? 'Off keeps it on the staff calendar only. Showing a new entry tells nobody.' : 'Parents see the calendar of the current year only.'}
            />
          ) : (
            <Switch
              label="Show to parents"
              checked={item.showToParents}
              disabled={busy || !item.can.show}
              onChange={(e) => setDialog(e.target.checked ? 'show' : 'hide')}
              helper={showReason ?? (item.shown ? 'Parents of these classes can see it now.' : 'Parents cannot see it now.')}
            />
          )}

          <TextArea
            label="Note"
            rows={3}
            value={draft.note}
            disabled={fieldsOff}
            onChange={(e) => set('note', e.target.value)}
            error={errors.note}
            helper={`Put the time or place here, for example 10:00 to 13:00 in the classrooms. ${draft.note.trim().length} of ${calendar.limits.noteMax}`}
          />

          <CalendarLinkPicker
            schoolId={schoolId}
            yearId={calendar.yearId}
            entryId={create ? null : entryId}
            value={draft.circularId}
            current={item?.circular ?? null}
            error={errors.circularId}
            disabled={fieldsOff}
            onChange={(v) => set('circularId', v)}
          />

          {canRemind(draft.type) && <Switch label="Remind parents the day before" checked={draft.remind} disabled={fieldsOff} onChange={(e) => set('remind', e.target.checked)} helper="One message at 4:00 pm the day before." />}

          {create && (
            <div className={styles.group}>
              <Select
                label="Repeat"
                value={repeatOk ? draft.repeat : 'none'}
                disabled={fieldsOff || !repeatOk}
                onChange={(e) => set('repeat', e.target.value as RepeatKind)}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'weekly', label: 'Every week' },
                  { value: 'monthly', label: 'Every month' },
                ]}
                helper={repeatOk ? `A series can have at most ${calendar.limits.maxRepeats} dates.` : 'Only a one-day Event or Activity can repeat.'}
              />
              {repeatOk && draft.repeat !== 'none' && (
                <>
                  <TextField label="Until" type="date" required value={draft.until} min={draft.from} max={calendar.yearEnd} disabled={fieldsOff} onChange={(e) => set('until', e.target.value)} error={errors.until} />
                  {series > 1 && <p className={styles.muted} role="status">{`This makes ${series} entries.`}</p>}
                </>
              )}
            </div>
          )}

          {create && !readOnly && <p className={styles.muted}>Parents are not told. A new entry is silent. Link a circular to announce it.</p>}
          {asking && <PreviewLine preview={preview} error={previewError} waiting />}
        </form>

        {item && !readOnly && (
          <div className={styles.group}>
            <h3 className={styles.sectionTitle}>More</h3>
            <div className={styles.actions}>
              {item.can.cancel && (
                <Button variant="dangerSoft" disabled={busy || dirty} onClick={() => setDialog('cancel')}>
                  Cancel entry
                </Button>
              )}
              {item.source === 'own' && (
                <Button variant="dangerSoft" disabled={busy || !item.can.delete} onClick={() => setDialog('delete')}>
                  Delete
                </Button>
              )}
            </div>
            {dirty && item.can.cancel && <p className={styles.small}>Save or discard your changes before you cancel the entry.</p>}
            {deleteReason && <p className={styles.small}>{deleteReason}</p>}
          </div>
        )}

        {detail && detail.seriesDates.length > 0 && (
          <div className={styles.group}>
            <h3 className={styles.sectionTitle}>Other dates of the series</h3>
            <ul className={styles.history}>
              {detail.seriesDates.map((s) => (
                <li key={s.id}>{`${shortDate(s.from)}${s.status === 'cancelled' ? ', cancelled' : ''}`}</li>
              ))}
            </ul>
          </div>
        )}

        {detail && detail.history.length > 0 && (
          <div className={styles.group}>
            <h3 className={styles.sectionTitle}>History</h3>
            <ul className={styles.history}>
              {[...detail.history]
                .sort((a, b) => b.at - a.at)
                .map((h, i) => (
                  <li key={`${h.at}-${i}`}>
                    <span className={styles.small}>{`${formatDateTime(h.at)} · ${h.by}`}</span>
                    <span>{h.text}</span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </Drawer>

      {item && dialog === 'cancel' && <CalendarCancelDialog schoolId={schoolId} item={item} version={baseVersion} onVersion={setBaseVersion} onStale={() => void reread()} onClose={() => setDialog(null)} />}
      {item && (dialog === 'hide' || dialog === 'show') && (
        <CalendarVisibilityDialog schoolId={schoolId} item={item} version={baseVersion} onVersion={setBaseVersion} onStale={() => void reread()} onClose={() => setDialog(null)} show={dialog === 'show'} />
      )}
      {item && dialog === 'delete' && <CalendarDeleteDialog schoolId={schoolId} item={item} onClose={() => setDialog(null)} onDeleted={onClose} />}
      {dialog === 'discard' && <CalendarDiscardDialog onStay={() => setDialog(null)} onDiscard={onClose} />}
    </>
  );
}
