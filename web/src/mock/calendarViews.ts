import type {
  CalendarChangeDto,
  CalendarDayDto,
  CalendarEntryDetailDto,
  CalendarExportInputDto,
  CalendarItemCanDto,
  CalendarItemDto,
  CalendarLinkChoicesDto,
  CalendarLinkedCircularDto,
  CalendarSourceRowDto,
  CalendarSourcesDto,
  CalendarToldDto,
  ParentCalendarChildDto,
  ParentCalendarCircularDto,
  ParentCalendarItemDto,
  ParentSchoolCalendarDto,
  SchoolCalendarDto,
} from '@/api/dto/calendar';
import type { AudienceChoiceDto, CalendarLinkDto } from '@/api/dto/communication';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { dayKindOf, YEAR_CLOSED_TEXT, isIsoDate } from '@/domain/academic';
import {
  CAL_MSG,
  CALENDAR_ITEM_TYPES_LIST,
  CALENDAR_SOURCE_LABELS,
  CALENDAR_TYPE_LABELS,
  ENTRY_NOTE_MAX,
  ENTRY_TITLE_MAX,
  MAX_LINK_CHOICES,
  MAX_REPEATS,
  addMonths,
  calDaysBetween,
  calendarCsv,
  dateRangeText,
  firstWeekdayOf,
  isCalendarDate,
  isMonth,
  isShownToParents,
  monthDates,
  monthFirst,
  monthLabel,
  monthLast,
  tagIsLive,
} from '@/domain/calendar';
import { formClosedAt } from '@/domain/communicationForms';
import { CLASS_LABELS } from '@/domain/school';
import { roleReason } from './calendarAccess';
import {
  classCountOf,
  classLabelOf,
  classesOf,
  entriesOf,
  isStaffNotice,
  linkedCircular,
  linkedEntry,
  lockReasonOf,
  resolveEntry,
  seriesOf,
  uncoveredGroups,
  yearEditable,
  yearOrDefault,
  yearsOf,
  type CalX,
  type SourceGroup,
} from './calendarCore';
import type { AcademicYearRecord, CalendarEntryRecord, CalendarNoticeRecord, CircularRecord, HolidayRecord, MockDb, SchoolEventRecord, SchoolRecord, StudentRecord } from './db';
import { answerStateOf, formBrief, formChildren } from './formCore';
import { badRequest, notFound } from './http';
import { logEvent } from './services';

/**
 * The calendar as the screens read it (Flow 14a-3): the staff month (a15), the Flow 6 rows (a15b), one entry (a16), link choices, the export,
 * the parent month (a17), and the small link shown on a circular. No phone number, e-mail or child name is built into a staff answer (CR17).
 */

const TYPE_ORDER = ['holiday', 'exam', 'ptm', 'event', 'activity', 'deadline'];
const orderOf = (t: string): number => TYPE_ORDER.indexOf(t);
const touches = (from: string, to: string, a: string, b: string): boolean => from <= b && to >= a;

const KIND_WORD: Record<string, string> = { circular: 'Circular', poll: 'Poll', consent: 'Consent form' };

/* ---------- days ---------- */

interface Rows {
  holByDate: Map<string, HolidayRecord>;
  evByDate: Map<string, SchoolEventRecord>;
}

export function rowsOfYear(db: MockDb, y: AcademicYearRecord): Rows {
  return {
    holByDate: new Map(db.holidays.filter((h) => h.yearId === y.id).map((h) => [h.date, h])),
    evByDate: new Map(db.schoolEvents.filter((e) => e.yearId === y.id && e.noTeaching).map((e) => [e.date, e])),
  };
}

export interface DayNames {
  holiday: (h: HolidayRecord) => string;
  event: (e: SchoolEventRecord) => string;
}
const STAFF_NAMES: DayNames = { holiday: (h) => h.name, event: () => 'No teaching' };

export function dayInfo(y: AcademicYearRecord, date: string, rows: Rows, names: DayNames): { kind: CalendarDayDto['kind']; label: string | null } {
  if (date < y.start || date > y.end) return { kind: 'outside_year', label: null };
  const dk = dayKindOf(date, y.workingDays, y.saturdayRule);
  if (dk.kind === 'weekly_off') return { kind: 'weekly_off', label: dk.label };
  const h = rows.holByDate.get(date);
  if (h) return { kind: 'holiday', label: names.holiday(h) };
  const ev = rows.evByDate.get(date);
  if (ev) return { kind: 'no_teaching', label: names.event(ev) };
  if (dk.half) return { kind: 'half_day', label: 'Half day' };
  return { kind: 'working', label: null };
}

/* ---------- items ---------- */

const changeOf = (e: CalendarEntryRecord, now: number): CalendarChangeDto | null =>
  e.tag && tagIsLive(e.tag.at, now) ? { kind: e.tag.kind, text: e.tag.text, at: e.tag.at, oldFrom: e.tag.oldFrom ?? null, oldTo: e.tag.oldTo ?? null } : null;

const ZERO_CAN: CalendarItemCanDto = { edit: false, changeDates: false, show: false, cancel: false, delete: false, publish: false };

const circularDto = (c: CircularRecord): CalendarLinkedCircularDto => ({ id: c.id, number: c.number, title: c.title, kind: c.kind, tag: c.status === 'withdrawn' ? 'Withdrawn' : null, closesOn: c.form?.closesOn ?? null });

const yearOfEntry = (db: MockDb, e: CalendarEntryRecord): AcademicYearRecord => db.academicYears.find((y) => y.id === e.yearId) as AcademicYearRecord;

export function itemOfEntry(x: CalX, e: CalendarEntryRecord): CalendarItemDto {
  const { db } = x;
  const y = yearOfEntry(db, e);
  const r = resolveEntry(db, e);
  const writable = x.acc.write && !x.lock && yearEditable(y);
  const active = e.status === 'active';
  const lc = linkedCircular(db, e);
  const list = e.seriesId ? seriesOf(db, e) : [];
  const pos = list.findIndex((v) => v.id === e.id) + 1;
  return {
    key: `entry:${e.id}`,
    source: e.source,
    entryId: e.id,
    sourceIds: [...e.sourceIds],
    title: r.title,
    type: r.type,
    holidayKind: e.source === 'holiday' ? r.holidayKind : null,
    from: r.from,
    to: r.to,
    classIds: [...e.classIds],
    classLabel: classLabelOf(db, e.classIds),
    showToParents: e.showToParents,
    shown: isShownToParents(e, y.status),
    status: e.status,
    note: e.note ? e.note : null,
    circular: lc && x.canSeeCircular(lc) ? circularDto(lc) : null,
    series: e.seriesId ? { id: e.seriesId, position: pos, total: list.length, text: `${pos} of ${list.length}` } : null,
    remind: e.remind,
    version: e.version,
    change: changeOf(e, x.now),
    noTeaching: r.noTeaching,
    can: {
      edit: writable && active,
      changeDates: writable && active && e.source === 'own',
      show: writable && active && y.status === 'current',
      cancel: writable && active,
      delete: writable && e.source === 'own' && !e.everShown,
      publish: false,
    },
    lockReason: lockReasonOf(e),
    href: null,
  };
}

export function itemOfGroup(x: CalX, y: AcademicYearRecord, g: SourceGroup): CalendarItemDto {
  const writable = x.acc.write && !x.lock && yearEditable(y);
  return {
    key: `${g.source}:${g.ids[0]}`,
    source: g.source,
    entryId: null,
    sourceIds: [...g.ids],
    title: g.title,
    type: g.source === 'holiday' ? 'holiday' : 'event',
    holidayKind: g.holidayKind,
    from: g.from,
    to: g.to,
    classIds: [],
    classLabel: 'All classes',
    showToParents: false,
    shown: false,
    status: 'active',
    note: null,
    circular: null,
    series: null,
    remind: false,
    version: 0,
    change: null,
    noTeaching: g.noTeaching,
    can: { ...ZERO_CAN, publish: writable && y.status === 'current' },
    lockReason: g.source === 'holiday' ? CAL_MSG.sourceLockedHoliday : CAL_MSG.sourceLockedEvent,
    href: null,
  };
}

/** Class ids a circular's audience covers (for the class filter). */
function classIdsOfCircular(db: MockDb, c: CircularRecord): string[] {
  if (c.audience.type === 'class') return [...c.audience.ids];
  if (c.audience.type === 'division') return [...new Set(c.audience.ids.map((i) => db.divisions.find((d) => d.id === i)?.classId).filter((v): v is string => !!v))];
  return [];
}

/** Polls and consent forms that are open and may be opened by this person, closing in the range (CR12). */
function openForms(x: CalX, y: AcademicYearRecord, from: string, to: string): CircularRecord[] {
  return x.db.circulars.filter(
    (c) => c.schoolId === x.school.id && c.yearId === y.id && !!c.form && c.status === 'sent' && !isStaffNotice(c) && !formClosedAt(c.form, x.now) && c.form.closesOn >= from && c.form.closesOn <= to,
  );
}

export function itemOfDeadline(x: CalX, c: CircularRecord): CalendarItemDto {
  const f = c.form as NonNullable<CircularRecord['form']>;
  const brief = formBrief(x.db, c);
  return {
    key: `deadline:${c.id}`,
    source: 'deadline',
    entryId: null,
    sourceIds: [],
    title: c.title,
    type: 'deadline',
    holidayKind: null,
    from: f.closesOn,
    to: f.closesOn,
    classIds: classIdsOfCircular(x.db, c),
    classLabel: c.audienceLabel,
    showToParents: true,
    shown: true,
    status: 'active',
    note: brief ? `${brief.responded} of ${brief.total} answered.` : null,
    circular: circularDto(c),
    series: null,
    remind: false,
    version: 0,
    change: null,
    noTeaching: false,
    can: { ...ZERO_CAN },
    lockReason: CAL_MSG.deadlineLocked,
    href: `/schools/${x.school.id}/circulars/${c.id}/responses`,
  };
}

/** Everything on the staff calendar that touches the dates: entries, Flow 6 rows nobody has shown, closing dates. */
export function staffItems(x: CalX, y: AcademicYearRecord, from: string, to: string): CalendarItemDto[] {
  const all = entriesOf(x.db, x.school.id, y.id);
  const items: CalendarItemDto[] = [];
  for (const e of all) {
    const item = itemOfEntry(x, e);
    if (touches(item.from, item.to, from, to)) items.push(item);
  }
  for (const g of uncoveredGroups(x.db, y, all)) if (touches(g.from, g.to, from, to)) items.push(itemOfGroup(x, y, g));
  for (const c of openForms(x, y, from, to)) if (x.canSeeCircular(c)) items.push(itemOfDeadline(x, c));
  return items.sort((a, b) => a.from.localeCompare(b.from) || orderOf(a.type) - orderOf(b.type) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
}

interface Filters {
  type?: string;
  classId?: string;
  visibility?: string;
  q?: string;
}

function checkFilters(f: Filters): void {
  const fields: Record<string, string> = {};
  if (f.type && !(CALENDAR_ITEM_TYPES_LIST).includes(f.type)) fields.type = 'Choose a type';
  if (f.visibility && f.visibility !== 'shown' && f.visibility !== 'hidden') fields.visibility = 'Choose shown or not shown';
  if (Object.keys(fields).length) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the filters.', fields);
}

function applyFilters(items: CalendarItemDto[], f: Filters): CalendarItemDto[] {
  const q = (f.q ?? '').trim().toLowerCase();
  return items.filter(
    (i) =>
      (!f.type || i.type === f.type) &&
      (!f.classId || i.classIds.length === 0 || i.classIds.includes(f.classId)) &&
      (!f.visibility || (f.visibility === 'shown' ? i.shown : !i.shown)) &&
      (!q || i.title.toLowerCase().includes(q)),
  );
}

/* ---------- the staff month (a15) ---------- */

export const readOnlyReasonOf = (x: CalX, y: AcademicYearRecord): string | null => x.lock ?? roleReason(x.acc) ?? (!yearEditable(y) ? YEAR_CLOSED_TEXT(y.name) : null);

const yearChoices = (db: MockDb, schoolId: string) =>
  yearsOf(db, schoolId)
    .sort((a, b) => b.start.localeCompare(a.start))
    .map((y) => ({ id: y.id, name: y.name, status: y.status }));

const monthRange = (y: AcademicYearRecord): { first: string; last: string } => ({ first: y.start.slice(0, 7), last: y.end.slice(0, 7) });

/** The month asked for, checked against the year; the default is the month of today, or the first month of the year. */
export function monthOf(y: AcademicYearRecord, month: string | undefined, today: string): string {
  const { first, last } = monthRange(y);
  if (month !== undefined && month !== '') {
    if (!isMonth(month) || month < first || month > last) throw badRequest('VALIDATION_ERROR', 'That month is outside the academic year.', { month: 'That month is outside the academic year.' });
    return month;
  }
  const t = today.slice(0, 7);
  return t >= first && t <= last ? t : first;
}

/** Flow 6 dates of the year that parents do not see (a cancelled copy is settled, so it is not counted). */
function flow6NotShownCount(db: MockDb, y: AcademicYearRecord, entries: readonly CalendarEntryRecord[]): number {
  return uncoveredGroups(db, y, entries).length + entries.filter((e) => (e.source === 'holiday' || e.source === 'event') && e.status === 'active' && !isShownToParents(e, y.status)).length;
}

export function schoolCalendarDto(x: CalX, q: { yearId?: string; month?: string; type?: string; classId?: string; visibility?: string; q?: string }): SchoolCalendarDto {
  const { db } = x;
  checkFilters(q);
  const y = yearOrDefault(db, x.school.id, q.yearId || undefined);
  const month = monthOf(y, q.month, x.today);
  const { first, last } = monthRange(y);
  const rows = rowsOfYear(db, y);
  const all = staffItems(x, y, monthFirst(month), monthLast(month));
  const items = applyFilters(all, q);
  const keys = new Map<string, string[]>();
  for (const it of items) for (const d of monthDates(month)) if (d >= it.from && d <= it.to) keys.set(d, [...(keys.get(d) ?? []), it.key]);
  const days: CalendarDayDto[] = monthDates(month).map((date) => ({ date, day: Number(date.slice(8)), ...dayInfo(y, date, rows, STAFF_NAMES), itemKeys: keys.get(date) ?? [] }));
  const choices: AudienceChoiceDto[] = classesOf(db, x.school.id, y.id).map((c) => ({ id: c.id, label: CLASS_LABELS[c.key], hint: null }));
  const writable = x.acc.write && !x.lock && yearEditable(y);
  return {
    yearId: y.id,
    yearName: y.name,
    yearStatus: y.status,
    yearStart: y.start,
    yearEnd: y.end,
    years: yearChoices(db, x.school.id),
    month,
    label: monthLabel(month),
    prev: month > first ? addMonths(month, -1) : null,
    next: month < last ? addMonths(month, 1) : null,
    firstWeekday: firstWeekdayOf(month),
    today: x.today,
    days,
    items,
    tiles: {
      schoolDays: days.filter((d) => d.kind === 'working' || d.kind === 'half_day').length,
      items: all.length,
      shown: all.filter((i) => i.shown).length,
      notShown: all.filter((i) => !i.shown).length,
      flow6NotShown: flow6NotShownCount(db, y, entriesOf(db, x.school.id, y.id)),
    },
    classes: choices,
    limits: { titleMax: ENTRY_TITLE_MAX, noteMax: ENTRY_NOTE_MAX, maxRepeats: MAX_REPEATS },
    parentsSee: y.status === 'current',
    can: { create: writable, publishSources: writable && y.status === 'current', export: true },
    readOnlyReason: readOnlyReasonOf(x, y),
  };
}

/* ---------- Flow 6 rows (a15b) ---------- */

export function sourcesDto(x: CalX, q: { yearId?: string; state?: string; source?: string; q?: string }): CalendarSourcesDto {
  const { db } = x;
  const fields: Record<string, string> = {};
  if (q.state && q.state !== 'not_shown' && q.state !== 'shown') fields.state = 'Choose shown or not shown';
  if (q.source && q.source !== 'holiday' && q.source !== 'event') fields.source = 'Choose holidays or events';
  if (Object.keys(fields).length) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the filters.', fields);
  const y = yearOrDefault(db, x.school.id, q.yearId || undefined);
  const entries = entriesOf(db, x.school.id, y.id);
  const rows: (CalendarSourceRowDto & { cancelled: boolean })[] = [];
  for (const g of uncoveredGroups(db, y, entries)) {
    rows.push({ source: g.source, ids: g.ids, title: g.title, from: g.from, to: g.to, days: g.days, holidayKind: g.holidayKind, noTeaching: g.noTeaching, entryId: null, shown: false, cancelled: false });
  }
  for (const e of entries) {
    if (e.source !== 'holiday' && e.source !== 'event') continue;
    const r = resolveEntry(db, e);
    rows.push({ source: e.source, ids: [...e.sourceIds], title: r.title, from: r.from, to: r.to, days: e.sourceIds.length, holidayKind: e.source === 'holiday' ? r.holidayKind : null, noTeaching: r.noTeaching, entryId: e.id, shown: isShownToParents(e, y.status), cancelled: e.status === 'cancelled' });
  }
  const notShown = rows.filter((r) => !r.shown && !r.cancelled).length;
  const needle = (q.q ?? '').trim().toLowerCase();
  const items = rows
    .filter((r) => (!q.source || r.source === q.source) && (!q.state || (q.state === 'shown' ? r.shown : !r.shown && !r.cancelled)) && (!needle || r.title.toLowerCase().includes(needle)))
    .sort((a, b) => a.from.localeCompare(b.from) || a.title.localeCompare(b.title))
    .map(({ cancelled: _c, ...r }) => r);
  const writable = x.acc.write && !x.lock && yearEditable(y);
  return { yearId: y.id, yearName: y.name, items, notShown, can: { publish: writable && y.status === 'current' }, readOnlyReason: readOnlyReasonOf(x, y) ?? (y.status === 'upcoming' ? CAL_MSG.parentsCurrentOnly : null) };
}

/* ---------- one entry (a16) ---------- */

export const linkDtoOfEntry = (db: MockDb, e: CalendarEntryRecord): CalendarLinkDto => {
  const y = yearOfEntry(db, e);
  const r = resolveEntry(db, e);
  return { id: e.id, title: r.title, from: r.from, to: r.to, cancelled: e.status === 'cancelled', shown: isShownToParents(e, y.status) };
};

function sourceTextOf(db: MockDb, e: CalendarEntryRecord): string | null {
  if (e.source !== 'holiday' && e.source !== 'event') return null;
  const r = resolveEntry(db, e);
  return `From the Flow 6 ${e.source === 'holiday' ? 'holiday list' : 'events'}: ${r.title}, ${dateRangeText(r.from, r.to)} ${r.to.slice(0, 4)}`;
}

export function entryDetailDto(x: CalX, id: string | undefined): CalendarEntryDetailDto {
  const e = x.db.calendarEntries.find((v) => v.id === id && v.schoolId === x.school.id);
  if (!e) throw notFound('This entry was not found.');
  const lc = linkedCircular(x.db, e);
  return {
    item: itemOfEntry(x, e),
    history: e.history.map((h, i) => ({ h, i })).sort((a, b) => b.h.at - a.h.at || b.i - a.i).map(({ h }) => ({ at: h.at, by: h.by, text: h.text, kind: h.kind })),
    createdBy: e.createdBy,
    createdAt: e.createdAt,
    updatedBy: e.updatedBy ?? null,
    updatedAt: e.updatedAt ?? null,
    seriesDates: e.seriesId ? seriesOf(x.db, e).filter((v) => v.id !== e.id).map((v) => ({ id: v.id, from: v.from, status: v.status })) : [],
    sourceText: sourceTextOf(x.db, e),
    link: lc && x.canSeeCircular(lc) ? linkDtoOfEntry(x.db, e) : null,
  };
}

/* ---------- link choices ---------- */

export function linkChoicesDto(x: CalX, q: { kind?: string; yearId?: string; entryId?: string; q?: string }): CalendarLinkChoicesDto {
  const { db } = x;
  if (q.kind !== 'circular' && q.kind !== 'entry') throw badRequest('VALIDATION_ERROR', 'Choose circulars or entries.', { kind: 'Choose circulars or entries' });
  const y = yearOrDefault(db, x.school.id, q.yearId || undefined);
  const needle = (q.q ?? '').trim().toLowerCase();
  if (q.kind === 'circular') {
    const own = q.entryId ? db.calendarEntries.find((e) => e.id === q.entryId && e.schoolId === x.school.id) : undefined;
    const items = db.circulars
      .filter((c) => c.schoolId === x.school.id && c.yearId === y.id && !isStaffNotice(c) && x.canSeeCircular(c))
      .filter((c) => (c.status === 'sent' && !linkedEntry(db, c)) || (!!own && c.id === own.circularId && c.calendarEntryId === own.id))
      .filter((c) => !needle || c.title.toLowerCase().includes(needle) || c.number.toLowerCase().includes(needle))
      .sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0) || b.seq - a.seq)
      .slice(0, MAX_LINK_CHOICES)
      .map((c) => ({ id: c.id, label: c.title, hint: `${c.number} · ${KIND_WORD[c.kind] ?? 'Circular'}` }));
    return { items };
  }
  const items = entriesOf(db, x.school.id, y.id)
    .filter((e) => e.status === 'active' && !linkedCircular(db, e))
    .map((e) => ({ e, r: resolveEntry(db, e) }))
    .filter(({ r }) => !needle || r.title.toLowerCase().includes(needle))
    .sort((a, b) => a.r.from.localeCompare(b.r.from) || a.r.title.localeCompare(b.r.title))
    .slice(0, MAX_LINK_CHOICES)
    .map(({ e, r }) => ({ id: e.id, label: r.title, hint: `${dateRangeText(r.from, r.to)} ${r.to.slice(0, 4)} · ${CALENDAR_TYPE_LABELS[r.type]}` }));
  return { items };
}

/* ---------- export (CR20) ---------- */

export function exportDto(x: CalX, input: CalendarExportInputDto): ExportResultDto {
  const { db } = x;
  if (input?.format !== 'csv' && input?.format !== 'print') throw badRequest('VALIDATION_ERROR', 'Choose csv or print.', { format: 'Choose csv or print' });
  checkFilters({ type: input.type, visibility: input.visibility });
  const y = yearOrDefault(db, x.school.id, input.yearId || undefined);
  const from = input.from ?? y.start;
  const to = input.to ?? y.end;
  const bad: Record<string, string> = {};
  if (!isCalendarDate(from) || !isIsoDate(from)) bad.from = CAL_MSG.date;
  if (!isCalendarDate(to) || !isIsoDate(to)) bad.to = CAL_MSG.date;
  if (!bad.from && !bad.to) {
    if (from > to) bad.to = CAL_MSG.toBeforeFrom;
    else if (calDaysBetween(from, to) > 366) bad.to = 'Choose at most one year.';
  }
  if (Object.keys(bad).length) throw badRequest('VALIDATION_ERROR', Object.values(bad)[0] ?? 'Check the dates.', bad);
  const fileName = `school-calendar-${y.name}.csv`;
  logEvent('calendar_exported', `${input.format === 'csv' ? 'CSV' : 'Print'} of ${y.name} at ${x.school.name}, by ${x.person.name}`, x.person.id);
  if (input.format === 'print') return { fileName, csv: null, message: 'Print sheet logged.' };
  const items = applyFilters(staffItems(x, y, from, to), { type: input.type, classId: input.classId, visibility: input.visibility });
  const rows = items.map((i) => [i.from, i.to, i.type === 'deadline' ? 'Closing date' : CALENDAR_TYPE_LABELS[i.type], i.title, i.classLabel, i.shown ? 'Yes' : 'No', CALENDAR_SOURCE_LABELS[i.source], i.status === 'cancelled' ? 'Cancelled' : 'Active', i.circular?.number ?? '', i.note ?? '']);
  return { fileName, csv: calendarCsv(rows), message: `Calendar exported. ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}.` };
}

/* ---------- messages told (CR14) ---------- */

export function toldDto(db: MockDb, e: CalendarEntryRecord, n: CalendarNoticeRecord): CalendarToldDto {
  return {
    kind: n.kind,
    families: n.families,
    classes: classCountOf(db, e.schoolId, e.yearId, n.classIds),
    whatsApp: n.whatsApp,
    sms: n.sms,
    held: n.heldUntil !== undefined && !n.released,
    short: n.short,
    text: n.text,
  };
}

/* ---------- the link shown on a circular (CR11) ---------- */

/** Staff: the entry the circular is linked to. Parent: only when parents can see it. */
export function calendarLinkOfCircular(db: MockDb, c: CircularRecord, forParent: boolean): CalendarLinkDto | null {
  const e = linkedEntry(db, c);
  if (!e) return null;
  const dto = linkDtoOfEntry(db, e);
  return forParent && !dto.shown ? null : dto;
}

/* ---------- the parent month (a17) ---------- */

export interface ParentCalCtx {
  db: MockDb;
  school: SchoolRecord;
  children: StudentRecord[];
  now: number;
  today: string;
}

const firstName = (s: StudentRecord): string => s.firstName;

function classOfChild(db: MockDb, s: StudentRecord, yearId: string): { classId: string; division: string } | null {
  const en = db.enrolments.find((e) => e.studentId === s.id && e.yearId === yearId && (e.status === 'active' || e.status === 'detained'));
  if (!en) return null;
  const div = en.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
  const cls = db.classes.find((c) => c.id === en.classId);
  return { classId: en.classId, division: div && cls ? `${cls.key}-${div.name}` : cls ? CLASS_LABELS[cls.key] : '' };
}

export function parentCalendarDto(p: ParentCalCtx, q: { month?: string; childId?: string }): ParentSchoolCalendarDto {
  const { db, school } = p;
  const y = db.academicYears.find((v) => v.schoolId === school.id && v.status === 'current');
  const kids = y ? p.children.filter((s) => classOfChild(db, s, y.id)) : [];
  if (q.childId && !kids.some((s) => s.id === q.childId) && !p.children.some((s) => s.id === q.childId)) throw notFound('This child was not found.');
  const base = { schoolName: school.name, today: p.today, children: [] as ParentCalendarChildDto[], childId: null as string | null, items: [] as ParentCalendarItemDto[], schoolDays: 0, updates: 0 };
  if (!y) {
    const m = isMonth(q.month) ? q.month : p.today.slice(0, 7);
    return { ...base, yearName: null, month: m, label: monthLabel(m), prev: null, next: null, firstWeekday: firstWeekdayOf(m), days: monthDates(m).map((date) => ({ date, day: Number(date.slice(8)), kind: 'outside_year' as const, label: null, itemKeys: [] })), emptyText: null };
  }
  const month = monthOf(y, q.month, p.today);
  const { first, last } = monthRange(y);
  const dates = monthDates(month);
  const children: ParentCalendarChildDto[] = kids.map((s) => ({ studentId: s.id, name: firstName(s), divisionLabel: classOfChild(db, s, y.id)?.division ?? '' }));
  const chosen = q.childId ? kids.filter((s) => s.id === q.childId) : kids;
  const classIds = new Set(chosen.map((s) => classOfChild(db, s, y.id)?.classId).filter((v): v is string => !!v));
  const allClasses = new Set(kids.map((s) => classOfChild(db, s, y.id)?.classId).filter((v): v is string => !!v));
  const differ = allClasses.size > 1;
  const items: ParentCalendarItemDto[] = [];
  const publishedRows = new Set<string>();
  if (chosen.length > 0) {
    for (const e of entriesOf(db, school.id, y.id)) {
      const forMe = e.classIds.length === 0 || e.classIds.some((c) => classIds.has(c));
      if (!forMe) continue;
      const told = e.tag && tagIsLive(e.tag.at, p.now) && (e.tag.kind === 'cancelled' || e.tag.kind === 'removed');
      const visible = isShownToParents(e, y.status) || (e.status === 'cancelled' && e.everShown && !!told);
      if (!visible) continue;
      if (isShownToParents(e, y.status)) for (const id of e.sourceIds) publishedRows.add(id);
      const r = resolveEntry(db, e);
      if (!touches(r.from, r.to, monthFirst(month), monthLast(month))) continue;
      const lc = linkedCircular(db, e);
      const mine = lc && lc.status !== 'awaiting' && lc.familyIds.some((f) => chosen.some((s) => s.familyId === f)) ? lc : undefined;
      const names = e.classIds.length > 0 && differ ? chosen.filter((s) => e.classIds.includes(classOfChild(db, s, y.id)?.classId ?? '')).map(firstName) : [];
      items.push({
        key: `entry:${e.id}`,
        source: e.source,
        title: r.title,
        type: r.type,
        from: r.from,
        to: r.to,
        note: e.note ? e.note : null,
        classLabel: classLabelOf(db, e.classIds),
        forLabel: names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? ''),
        status: e.status,
        change: changeOf(e, p.now),
        circular: mine ? parentCircularDto(db, mine, chosen) : null,
        href: null,
      });
    }
    for (const c of db.circulars) {
      if (c.schoolId !== school.id || c.yearId !== y.id || !c.form || c.status !== 'sent' || isStaffNotice(c) || formClosedAt(c.form, p.now)) continue;
      if (c.form.closesOn < monthFirst(month) || c.form.closesOn > monthLast(month)) continue;
      if (formChildren(c, chosen).length === 0 || !chosen.some((s) => c.familyIds.includes(s.familyId))) continue;
      items.push({ key: `deadline:${c.id}`, source: 'deadline', title: c.title, type: 'deadline', from: c.form.closesOn, to: c.form.closesOn, note: null, classLabel: c.audienceLabel, forLabel: '', status: 'active', change: null, circular: parentCircularDto(db, c, chosen), href: `/parent/circulars/${c.id}` });
    }
  }
  items.sort((a, b) => a.from.localeCompare(b.from) || orderOf(a.type) - orderOf(b.type) || a.title.localeCompare(b.title));
  const rows = rowsOfYear(db, y);
  const names: DayNames = { holiday: (h) => (publishedRows.has(h.id) ? h.name : 'School closed'), event: (e) => (publishedRows.has(e.id) ? e.name : 'No classes') };
  const keys = new Map<string, string[]>();
  for (const it of items) for (const d of dates) if (d >= it.from && d <= it.to) keys.set(d, [...(keys.get(d) ?? []), it.key]);
  const days: CalendarDayDto[] = dates.map((date) => ({ date, day: Number(date.slice(8)), ...dayInfo(y, date, rows, names), itemKeys: keys.get(date) ?? [] }));
  return {
    schoolName: school.name,
    yearName: y.name,
    today: p.today,
    month,
    label: monthLabel(month),
    prev: month > first ? addMonths(month, -1) : null,
    next: month < last ? addMonths(month, 1) : null,
    firstWeekday: firstWeekdayOf(month),
    children,
    childId: q.childId && chosen.length > 0 ? q.childId : null,
    days,
    items,
    schoolDays: days.filter((d) => d.kind === 'working' || d.kind === 'half_day').length,
    updates: items.filter((i) => i.change !== null).length,
    emptyText: children.length === 0 ? CAL_MSG.noChild : null,
  };
}

function parentCircularDto(db: MockDb, c: CircularRecord, children: StudentRecord[]): ParentCalendarCircularDto {
  return { id: c.id, title: c.title, kind: c.kind, tag: c.status === 'withdrawn' ? 'Withdrawn' : null, answerState: c.form ? (answerStateOf(db, c, children) ?? null) : null, closesOn: c.form?.closesOn ?? null };
}
