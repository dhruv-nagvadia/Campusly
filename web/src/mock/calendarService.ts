import type {
  CalendarCancelInputDto,
  CalendarDeleteResultDto,
  CalendarEntryInputDto,
  CalendarEntryUpdateInputDto,
  CalendarPreviewDto,
  CalendarPreviewInputDto,
  CalendarSaveResultDto,
  CalendarVisibilityInputDto,
  PublishSourcesInputDto,
  PublishSourcesResultDto,
} from '@/api/dto/calendar';
import { YEAR_CLOSED_TEXT } from '@/domain/academic';
import {
  CAL_MSG,
  CAL_TEXTS,
  MAX_ENTRIES_PER_YEAR,
  MAX_PUBLISH_ROWS,
  MAX_REPEATS,
  REPEATABLE_TYPES,
  checkCancelReason,
  checkEntryFields,
  dateRangeText,
  dayStartAt,
  isCalendarDate,
  isShownToParents,
  plural,
  reminderAt,
  seriesDates,
  shortDate,
  toldMessage,
  type CalendarChangeKind,
  type CalendarType,
} from '@/domain/calendar';
import { creditWarning, quietEndAfter, timeText } from '@/domain/communication';
import { id } from '@/lib/ids';
import {
  audienceOf,
  circularForLink,
  classCountOf,
  entriesOf,
  entryOrThrow,
  followingOf,
  linkEntry,
  linkedCircular,
  resolveEntry,
  syncCopy,
  unknownClasses,
  unlinkEntry,
  yearEditable,
  yearOfDate,
  yearOrDefault,
  type CalX,
} from './calendarCore';
import { toldDto, itemOfEntry } from './calendarViews';
import { creditsRecOf, deliverToGuardians, openWallet, rulesOf } from './communicationDelivery';
import type { AcademicYearRecord, CalendarEntryRecord, CalendarHistoryKind, CalendarNoticeRecord, MockDb, SchoolRecord } from './db';
import { HttpError, badRequest, forbidden } from './http';
import { logEvent } from './services';

/**
 * Flow 14a-3 server rules of the school calendar: create, change, show or hide, cancel, delete, show Flow 6 dates, the preview, and the messages
 * (CR2 to CR15). Messages go through the shared delivery engine; the calendar message is not a circular: no read tracking, no link, no rows in
 * "Could not deliver". The mock has no clock: held copies and reminders are released by the first read after their time (CR15).
 */

const SAMPLE_PER_RUN = 5;
const SYSTEM = 'System';

const fail = (status: number, code: string, message: string, fields?: Record<string, string>): HttpError => new HttpError(status, code, message, fields ? { fields } : undefined);

export function needWrite(x: CalX): void {
  if (!x.acc.write) throw forbidden(x.acc.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', x.acc.kind === 'trust' ? CAL_MSG.readOnlyTrustee : CAL_MSG.readOnlyRole);
}

const yearOf = (db: MockDb, e: CalendarEntryRecord): AcademicYearRecord => db.academicYears.find((y) => y.id === e.yearId) as AcademicYearRecord;

function openYear(y: AcademicYearRecord): void {
  if (!yearEditable(y)) throw fail(409, 'YEAR_CLOSED', YEAR_CLOSED_TEXT(y.name));
}

function note(e: CalendarEntryRecord, by: string, at: number, text: string, kind: CalendarHistoryKind): void {
  e.history.push({ at, by, text, kind });
}

/* ---------- messages (CR14, CR15) ---------- */

function deliverNotice(db: MockDb, school: SchoolRecord, n: CalendarNoticeRecord, now: number, sample: { left: number }): void {
  const e = db.calendarEntries.find((v) => v.id === n.entryId);
  const title = e ? resolveEntry(db, e).title : '';
  const aud = audienceOf(db, school, e?.yearId ?? '', n.classIds);
  const wallet = openWallet(db, school.id);
  const r = deliverToGuardians({
    db,
    school,
    wallet,
    sample,
    ownerId: n.id,
    title,
    body: '',
    step: 'first',
    mode: 'whatsapp',
    smsFallback: true,
    to: aud.guardians,
    now,
    text: n.text,
    smsText: n.kind === 'reminder' ? CAL_TEXTS.smsReminder(school.name) : CAL_TEXTS.sms(school.name),
    record: false,
  });
  wallet.close(`Calendar: ${title}`, now);
  n.whatsApp = r.whatsapp;
  n.sms = r.sms;
  n.short = r.short;
  n.released = true;
}

/** The App step is the tag on the parent calendar; the WhatsApp and SMS copies go now or wait for the end of quiet hours. */
export function sendNotice(db: MockDb, school: SchoolRecord, e: CalendarEntryRecord, kind: CalendarChangeKind, text: string, now: number, classIds: readonly string[], extra: { oldFrom?: string; oldTo?: string } = {}, sample: { left: number } = { left: SAMPLE_PER_RUN }): CalendarNoticeRecord {
  const rules = rulesOf(db, school.id);
  const aud = audienceOf(db, school, e.yearId, classIds);
  const quiet = quietEndAfter(now, rules.quietFrom, rules.quietTo);
  const n: CalendarNoticeRecord = {
    id: id('cnt'),
    entryId: e.id,
    schoolId: school.id,
    kind,
    at: now,
    text,
    ...(extra.oldFrom ? { oldFrom: extra.oldFrom } : {}),
    ...(extra.oldTo ? { oldTo: extra.oldTo } : {}),
    classIds: [...classIds],
    families: aud.familyIds.length,
    guardians: aud.guardians.length,
    whatsApp: 0,
    sms: 0,
    short: 0,
    released: false,
  };
  db.calendarNotices.push(n);
  if (quiet !== null) n.heldUntil = quiet;
  else deliverNotice(db, school, n, now, sample);
  return n;
}

/** Releases held copies and day-before reminders that are due; returns the number of steps (counted in "Run due steps"). */
export function releaseCalendarDue(db: MockDb, school: SchoolRecord, now: number): number {
  const sample = { left: SAMPLE_PER_RUN };
  let steps = 0;
  for (const n of db.calendarNotices) {
    if (n.schoolId !== school.id || n.released || n.heldUntil === undefined || n.heldUntil > now) continue;
    deliverNotice(db, school, n, now, sample);
    logEvent('calendar_notice_released', `${n.kind} notice, ${n.whatsApp} WhatsApp, ${n.sms} SMS`);
    steps += 1;
  }
  for (const e of db.calendarEntries) {
    if (e.schoolId !== school.id || !e.remind || e.status !== 'active' || !e.showToParents) continue;
    const y = yearOf(db, e);
    if (!y || y.status !== 'current') continue;
    const r = resolveEntry(db, e);
    if (e.reminderFor === r.from || now < reminderAt(r.from) || now >= dayStartAt(r.from)) continue;
    e.reminderFor = r.from;
    const n = sendNotice(db, school, e, 'reminder', CAL_TEXTS.reminder(r.title, dateRangeText(r.from, r.to)), now, e.classIds, {}, sample);
    note(e, SYSTEM, now, `Reminder sent to ${plural(n.families, 'family', 'families')}.`, 'reminder');
    logEvent('calendar_reminder_sent', `${r.title} on ${r.from}, ${n.families} families`);
    steps += 1;
  }
  return steps;
}

/* ---------- create (CR2, CR10) ---------- */

const classesChecked = (x: CalX, yearId: string, input: { classIds?: unknown }, fields: Record<string, string>): string[] => {
  const ids = Array.isArray(input.classIds) ? [...new Set(input.classIds.filter((v): v is string => typeof v === 'string'))] : [];
  if (!fields.classIds && unknownClasses(x.db, x.school.id, yearId, ids).length > 0) fields.classIds = CAL_MSG.classes;
  return ids;
};

function throwFields(fields: Record<string, string>): void {
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
}

function outsideYear(y: AcademicYearRecord, from: string, to: string): void {
  const m = `These dates are outside ${y.name}.`;
  if (from < y.start || from > y.end) throw fail(400, 'DATES_OUTSIDE_YEAR', m, { from: m });
  if (to < y.start || to > y.end) throw fail(400, 'DATES_OUTSIDE_YEAR', m, { to: m });
}

export function createEntry(x: CalX, input: CalendarEntryInputDto): CalendarSaveResultDto {
  const { db, school } = x;
  needWrite(x);
  const key = input?.clientRequestId;
  const dup = key ? db.calendarEntries.find((e) => e.schoolId === school.id && e.requestId === key) : undefined;
  if (dup) {
    const list = dup.seriesId ? entriesFirst(db, dup) : [dup];
    return { item: itemOfEntry(x, list[0] as CalendarEntryRecord), created: list.length, told: null, message: 'Saved.', duplicate: true };
  }
  const y = yearOrDefault(db, school.id, input.yearId || undefined);
  openYear(y);
  const fields = checkEntryFields(input);
  const classIds = classesChecked(x, y.id, input, fields);
  throwFields(fields);
  outsideYear(y, input.from, input.to);
  if (input.showToParents && y.status !== 'current') throw fail(409, 'YEAR_NOT_CURRENT', CAL_MSG.parentsCurrentOnly, { showToParents: CAL_MSG.parentsCurrentOnly });
  let dates = [input.from];
  const rep = input.repeat;
  if (rep) {
    if (rep.kind !== 'weekly' && rep.kind !== 'monthly') throw badRequest('VALIDATION_ERROR', 'Choose every week or every month.', { 'repeat.kind': 'Choose every week or every month.' });
    if (input.from !== input.to || !(REPEATABLE_TYPES as readonly string[]).includes(input.type)) throw fail(400, 'REPEAT_NOT_ALLOWED', CAL_MSG.seriesOnly, { repeat: CAL_MSG.seriesOnly });
    if (!isCalendarDate(rep.until)) throw badRequest('VALIDATION_ERROR', CAL_MSG.date, { 'repeat.until': CAL_MSG.date });
    if (rep.until > y.end || rep.until < y.start) throw badRequest('VALIDATION_ERROR', `These dates are outside ${y.name}.`, { 'repeat.until': `These dates are outside ${y.name}.` });
    dates = seriesDates(input.from, rep.kind, rep.until);
    if (dates.length > MAX_REPEATS) throw fail(400, 'REPEAT_TOO_MANY', CAL_MSG.series, { 'repeat.until': CAL_MSG.series });
    if (dates.length < 2) throw badRequest('VALIDATION_ERROR', 'Pick a date after the first one.', { 'repeat.until': 'Pick a date after the first one.' });
    if (input.circularId) throw badRequest('VALIDATION_ERROR', CAL_MSG.seriesLink, { circularId: CAL_MSG.seriesLink });
  }
  const circular = input.circularId ? circularForLink(db, school.id, y.id, undefined, input.circularId) : undefined;
  if (entriesOf(db, school.id, y.id).length + dates.length > MAX_ENTRIES_PER_YEAR) throw fail(409, 'ENTRY_LIMIT', `This year already has ${MAX_ENTRIES_PER_YEAR} entries.`);
  const seriesId = dates.length > 1 ? id('cser') : undefined;
  const shown = isShownToParents({ status: 'active', showToParents: input.showToParents }, y.status);
  const made: CalendarEntryRecord[] = dates.map((d) => ({
    id: id('cal'),
    schoolId: school.id,
    yearId: y.id,
    title: input.title.trim(),
    type: input.type as CalendarType,
    source: 'own' as const,
    sourceIds: [],
    from: d,
    to: dates.length > 1 ? d : input.to,
    classIds,
    showToParents: input.showToParents,
    everShown: shown,
    status: 'active' as const,
    note: (input.note ?? '').trim(),
    remind: !!input.remind,
    ...(seriesId ? { seriesId } : {}),
    version: 1,
    requestId: key,
    createdBy: x.person.name,
    createdAt: x.now,
    history: [{ at: x.now, by: x.person.name, text: dates.length > 1 ? `Created as one of ${dates.length} dates.` : 'Created.', kind: 'created' as const }],
  }));
  for (const e of made) if (shown) note(e, x.person.name, x.now, 'Shown to parents.', 'shown');
  db.calendarEntries.push(...made);
  const first = made[0] as CalendarEntryRecord;
  if (circular) {
    linkEntry(db, first, circular);
    note(first, x.person.name, x.now, `Linked to ${circular.number}.`, 'linked');
  }
  logEvent('calendar_entry_created', `${first.title}${made.length > 1 ? ` (${made.length} dates)` : ''} on ${first.from} at ${school.name}, by ${x.person.name}`, x.person.id);
  return { item: itemOfEntry(x, first), created: made.length, told: null, message: made.length > 1 ? `Added ${made.length} entries to the calendar.` : 'Added to the calendar.', duplicate: false };
}

const entriesFirst = (db: MockDb, e: CalendarEntryRecord): CalendarEntryRecord[] => db.calendarEntries.filter((v) => v.seriesId === e.seriesId && v.requestId === e.requestId).sort((a, b) => a.from.localeCompare(b.from));

/* ---------- change (CR6) ---------- */

const snapshot = (e: CalendarEntryRecord): string => JSON.stringify([e.title, e.type, e.from, e.to, e.classIds, e.note, e.remind, e.showToParents, e.circularId ?? null]);

export function updateEntry(x: CalX, entryId: string | undefined, input: CalendarEntryUpdateInputDto): CalendarSaveResultDto {
  const { db, school } = x;
  needWrite(x);
  const e = entryOrThrow(db, school.id, entryId);
  if (input?.clientRequestId && e.requestId === input.clientRequestId) return { item: itemOfEntry(x, e), created: 0, told: null, message: 'Saved.', duplicate: true };
  const y = yearOf(db, e);
  openYear(y);
  if (e.status === 'cancelled') throw fail(409, 'ENTRY_CANCELLED', CAL_MSG.cancelled);
  if (input.version !== e.version) throw new HttpError(409, 'ENTRY_CHANGED', CAL_MSG.changed, { details: { currentVersion: e.version } });
  const fields = checkEntryFields(input);
  const classIds = classesChecked(x, y.id, input, fields);
  throwFields(fields);
  const r = resolveEntry(db, e);
  const own = e.source === 'own';
  const title = input.title.trim();
  if (!own) {
    const lock: Record<string, string> = {};
    const reason = e.source === 'holiday' ? CAL_MSG.sourceLockedHoliday : e.source === 'event' ? CAL_MSG.sourceLockedEvent : e.source === 'exam' ? CAL_MSG.sourceLockedExam : CAL_MSG.sourceLockedPtm;
    if (title !== r.title) lock.title = reason;
    if (input.type !== r.type) lock.type = reason;
    if (input.from !== r.from) lock.from = reason;
    if (input.to !== r.to) lock.to = reason;
    if (Object.keys(lock).length > 0) throw fail(409, 'SOURCE_LOCKED', reason, lock);
  }
  const datesChanged = own && (input.from !== e.from || input.to !== e.to);
  const wasShown = isShownToParents(e, y.status);
  if (own) outsideYear(y, input.from, input.to);
  if (datesChanged) {
    if (e.to < x.today) throw fail(409, 'DATE_PASSED', CAL_MSG.over, { from: CAL_MSG.over });
    if (wasShown && input.from < x.today) throw fail(409, 'DATE_PASSED', CAL_MSG.datePassed, { from: CAL_MSG.datePassed });
  }
  if (input.showToParents && y.status !== 'current') throw fail(409, 'YEAR_NOT_CURRENT', CAL_MSG.parentsCurrentOnly, { showToParents: CAL_MSG.parentsCurrentOnly });
  const has = linkedCircular(db, e);
  const wantLink = input.circularId ?? null;
  const circular = wantLink && wantLink !== has?.id ? circularForLink(db, school.id, y.id, e.id, wantLink) : undefined;

  const before = snapshot(e);
  const old = { from: e.from, to: e.to };
  if (own) {
    e.title = title;
    e.type = input.type as CalendarType;
    e.from = input.from;
    e.to = input.to;
  }
  e.classIds = classIds;
  e.note = (input.note ?? '').trim();
  e.remind = !!input.remind;
  if (e.showToParents !== input.showToParents) {
    e.showToParents = input.showToParents;
    note(e, x.person.name, x.now, input.showToParents ? 'Shown to parents.' : 'Hidden from parents.', input.showToParents ? 'shown' : 'hidden');
  }
  const nowShown = isShownToParents(e, y.status);
  if (nowShown) e.everShown = true;
  if (circular) {
    linkEntry(db, e, circular);
    note(e, x.person.name, x.now, `Linked to ${circular.number}.`, 'linked');
  } else if (!wantLink && has) {
    unlinkEntry(db, e);
    note(e, x.person.name, x.now, 'Link removed.', 'linked');
  }
  let told: CalendarSaveResultDto['told'] = null;
  let message = 'Saved.';
  if (datesChanged && wasShown && nowShown) {
    const text = CAL_TEXTS.moved(e.title, dateRangeText(old.from, old.to), dateRangeText(e.from, e.to));
    const n = sendNotice(db, school, e, 'moved', text, x.now, e.classIds, { oldFrom: old.from, oldTo: old.to });
    e.previousFrom = old.from;
    e.previousTo = old.to;
    e.tag = { kind: 'moved', text: CAL_TEXTS.movedTag(old.from, old.to, e.from, e.to), at: x.now, oldFrom: old.from, oldTo: old.to };
    note(e, x.person.name, x.now, `Moved from ${dateRangeText(old.from, old.to)} to ${dateRangeText(e.from, e.to)}. ${plural(n.families, 'family', 'families')} told.`, 'moved');
    told = toldDto(db, e, n);
    message = toldMessage('moved', n.families, classCountOf(db, school.id, y.id, e.classIds));
    logEvent('calendar_entry_moved', `${e.title} from ${old.from} to ${e.from}, ${n.families} families told, by ${x.person.name}`, x.person.id);
  } else if (snapshot(e) !== before) {
    note(e, x.person.name, x.now, datesChanged ? `Dates changed to ${dateRangeText(e.from, e.to)}.` : 'Changed.', 'edited');
    logEvent('calendar_entry_changed', `${e.title} at ${school.name}, by ${x.person.name}`, x.person.id);
  }
  if (snapshot(e) !== before) {
    e.version += 1;
    e.updatedBy = x.person.name;
    e.updatedAt = x.now;
  }
  if (input.clientRequestId) e.requestId = input.clientRequestId;
  return { item: itemOfEntry(x, e), created: 0, told, message, duplicate: false };
}

/* ---------- show, hide (CR7) ---------- */

function checkVersion(e: CalendarEntryRecord, scope: 'this' | 'following', version: unknown): void {
  if (version === undefined || version === null) {
    if (scope === 'this') throw badRequest('VALIDATION_ERROR', 'Send the version you read.', { version: 'Send the version you read.' });
    return;
  }
  if (version !== e.version) throw new HttpError(409, 'ENTRY_CHANGED', CAL_MSG.changed, { details: { currentVersion: e.version } });
}

function scopeOf(v: unknown): 'this' | 'following' {
  if (v === undefined || v === null || v === 'this') return 'this';
  if (v === 'following') return 'following';
  throw badRequest('VALIDATION_ERROR', 'Choose this date or this and the later dates.', { scope: 'Choose this date or this and the later dates.' });
}

export function setVisibility(x: CalX, entryId: string | undefined, input: CalendarVisibilityInputDto): CalendarSaveResultDto {
  const { db, school } = x;
  needWrite(x);
  const e = entryOrThrow(db, school.id, entryId);
  if (input?.clientRequestId && e.requestId === input.clientRequestId) return { item: itemOfEntry(x, e), created: 0, told: null, message: 'Saved.', duplicate: true };
  const y = yearOf(db, e);
  openYear(y);
  if (typeof input?.show !== 'boolean') throw badRequest('VALIDATION_ERROR', 'Choose show or hide.', { show: 'Choose show or hide.' });
  const scope = scopeOf(input.scope);
  if (e.status === 'cancelled') throw fail(409, 'ENTRY_CANCELLED', CAL_MSG.cancelled);
  checkVersion(e, scope, input.version);
  if (input.show && y.status !== 'current') throw fail(409, 'YEAR_NOT_CURRENT', CAL_MSG.parentsCurrentOnly, { showToParents: CAL_MSG.parentsCurrentOnly });
  const targets = (scope === 'following' ? followingOf(db, e) : [e]).filter((t) => t.status === 'active');
  let changed = 0;
  for (const t of targets) {
    if (t.showToParents === input.show) continue;
    t.showToParents = input.show;
    if (input.show) t.everShown = true;
    note(t, x.person.name, x.now, input.show ? 'Shown to parents.' : 'Hidden from parents.', input.show ? 'shown' : 'hidden');
    t.version += 1;
    t.updatedBy = x.person.name;
    t.updatedAt = x.now;
    changed += 1;
  }
  if (input.clientRequestId) e.requestId = input.clientRequestId;
  if (changed > 0) logEvent(input.show ? 'calendar_entry_shown' : 'calendar_entry_hidden', `${e.title}, ${plural(changed, 'date', 'dates')}, by ${x.person.name}`, x.person.id);
  const what = input.show ? 'Shown to parents' : 'Hidden from parents';
  return { item: itemOfEntry(x, e), created: 0, told: null, message: targets.length > 1 ? `${what}: ${plural(targets.length, 'date', 'dates')}.` : `${what}.`, duplicate: false };
}

/* ---------- cancel (CR7) ---------- */

export function cancelEntry(x: CalX, entryId: string | undefined, input: CalendarCancelInputDto): CalendarSaveResultDto {
  const { db, school } = x;
  needWrite(x);
  const e = entryOrThrow(db, school.id, entryId);
  if (input?.clientRequestId && e.requestId === input.clientRequestId) return { item: itemOfEntry(x, e), created: 0, told: null, message: 'Cancelled.', duplicate: true };
  const y = yearOf(db, e);
  openYear(y);
  const bad = checkCancelReason(input?.reason);
  if (bad) throw badRequest('VALIDATION_ERROR', bad, { reason: bad });
  const scope = scopeOf(input.scope);
  if (e.status === 'cancelled') throw fail(409, 'ALREADY_CANCELLED', CAL_MSG.alreadyCancelled);
  checkVersion(e, scope, input.version);
  const reason = input.reason.trim();
  const targets = (scope === 'following' ? followingOf(db, e) : [e]).filter((t) => t.status === 'active');
  const shownTargets = targets.filter((t) => isShownToParents(t, y.status));
  for (const t of targets) {
    t.status = 'cancelled';
    t.cancelReason = reason;
    t.cancelledAt = x.now;
    t.cancelledBy = x.person.name;
    t.version += 1;
    t.updatedBy = x.person.name;
    t.updatedAt = x.now;
    note(t, x.person.name, x.now, CAL_TEXTS.cancelTag(reason), 'cancelled');
  }
  if (input.clientRequestId) e.requestId = input.clientRequestId;
  let told: CalendarSaveResultDto['told'] = null;
  let message = 'Cancelled.';
  const lead = shownTargets[0];
  if (lead) {
    const r = resolveEntry(db, lead);
    const text = shownTargets.length > 1 ? CAL_TEXTS.cancelledSeries(r.title, shortDate(lead.from), shownTargets.length) : CAL_TEXTS.cancelled(r.title, dateRangeText(r.from, r.to));
    const n = sendNotice(db, school, lead, 'cancelled', text, x.now, lead.classIds);
    for (const t of shownTargets) {
      t.tag = { kind: 'cancelled', text: CAL_TEXTS.cancelTag(reason), at: x.now };
      note(t, x.person.name, x.now, `${plural(n.families, 'family', 'families')} told.`, 'cancelled');
    }
    told = toldDto(db, lead, n);
    message = toldMessage('cancelled', n.families, classCountOf(db, school.id, y.id, lead.classIds));
  }
  logEvent('calendar_entry_cancelled', `${e.title}, ${plural(targets.length, 'date', 'dates')}, ${told ? told.families : 0} families told, by ${x.person.name}`, x.person.id);
  return { item: itemOfEntry(x, e), created: 0, told, message, duplicate: false };
}

/* ---------- delete (CR7) ---------- */

export function deleteEntry(x: CalX, entryId: string | undefined, scopeText: string | undefined): CalendarDeleteResultDto {
  const { db, school } = x;
  needWrite(x);
  const e = entryOrThrow(db, school.id, entryId);
  const scope = scopeOf(scopeText || undefined);
  openYear(yearOf(db, e));
  const targets = scope === 'following' ? followingOf(db, e) : [e];
  for (const t of targets) {
    if (t.source !== 'own') throw fail(409, 'SOURCE_LOCKED', CAL_MSG.flow6NoDelete);
    if (t.everShown) throw fail(409, 'ENTRY_PUBLISHED', CAL_MSG.published);
  }
  for (const t of targets) {
    unlinkEntry(db, t);
    db.calendarEntries.splice(db.calendarEntries.indexOf(t), 1);
    db.calendarNotices = db.calendarNotices.filter((n) => n.entryId !== t.id);
  }
  logEvent('calendar_entry_deleted', `${e.title}, ${plural(targets.length, 'date', 'dates')} at ${school.name}, by ${x.person.name}`, x.person.id);
  return { deleted: targets.length, message: targets.length > 1 ? `Deleted ${targets.length} dates.` : 'Deleted.' };
}

/* ---------- show Flow 6 dates (CR5) ---------- */

export function publishSources(x: CalX, input: PublishSourcesInputDto): PublishSourcesResultDto {
  const { db, school } = x;
  needWrite(x);
  const key = input?.clientRequestId;
  const made = key ? db.calendarEntries.filter((e) => e.schoolId === school.id && e.requestId === key && e.source !== 'own') : [];
  if (made.length > 0) {
    return { created: made.length, alreadyThere: 0, entries: made.map((e) => ({ id: e.id, title: e.title, from: e.from, to: e.to })), message: `${plural(made.length, 'date is', 'dates are')} now shown to parents.` };
  }
  const y = yearOrDefault(db, school.id, input.yearId || undefined);
  openYear(y);
  if (y.status !== 'current') throw fail(409, 'YEAR_NOT_CURRENT', CAL_MSG.parentsCurrentOnly);
  const items = Array.isArray(input.items) ? input.items : [];
  if (items.length === 0 || items.some((i) => !Array.isArray(i.ids) || i.ids.length === 0)) throw badRequest('VALIDATION_ERROR', CAL_MSG.pickDate, { items: CAL_MSG.pickDate });
  if (items.reduce((n, i) => n + i.ids.length, 0) > MAX_PUBLISH_ROWS) throw badRequest('VALIDATION_ERROR', CAL_MSG.tooManyRows, { items: CAL_MSG.tooManyRows });
  if (items.some((i) => i.source !== 'holiday' && i.source !== 'event')) throw badRequest('VALIDATION_ERROR', CAL_MSG.pickDate, { items: CAL_MSG.pickDate });
  const fields: Record<string, string> = {};
  const classIds = classesChecked(x, y.id, { classIds: input.classIds ?? [] }, fields);
  throwFields(fields);
  const exists = (source: 'holiday' | 'event', rid: string): boolean => (source === 'holiday' ? db.holidays.some((h) => h.id === rid && h.yearId === y.id) : db.schoolEvents.some((v) => v.id === rid && v.yearId === y.id));
  if (items.some((i) => i.ids.some((rid) => !exists(i.source, rid)))) throw fail(404, 'SOURCE_NOT_FOUND', 'A date was removed under Academic years. The list is refreshed.', { items: 'A date was removed under Academic years. The list is refreshed.' });
  const entries = entriesOf(db, school.id, y.id);
  const plan = items.map((i) => ({ i, entry: entries.find((e) => e.source === i.source && e.sourceIds.some((rid) => i.ids.includes(rid))) }));
  const toCreate = plan.filter((p) => !p.entry);
  const toSwitch = plan.filter((p) => p.entry && p.entry.status === 'active' && !p.entry.showToParents);
  if (toCreate.length === 0 && toSwitch.length === 0) throw fail(409, 'ALREADY_PUBLISHED', CAL_MSG.alreadyPublished);
  if (entries.length + toCreate.length > MAX_ENTRIES_PER_YEAR) throw fail(409, 'ENTRY_LIMIT', `This year already has ${MAX_ENTRIES_PER_YEAR} entries.`);
  const out: PublishSourcesResultDto['entries'] = [];
  let alreadyThere = 0;
  for (const p of plan) {
    if (p.entry) {
      alreadyThere += p.i.ids.length;
      if (p.entry.status === 'active' && !p.entry.showToParents) {
        p.entry.showToParents = true;
        p.entry.everShown = true;
        p.entry.version += 1;
        p.entry.updatedBy = x.person.name;
        p.entry.updatedAt = x.now;
        note(p.entry, x.person.name, x.now, 'Shown to parents.', 'shown');
        out.push({ id: p.entry.id, title: p.entry.title, from: p.entry.from, to: p.entry.to });
      }
      continue;
    }
    const e: CalendarEntryRecord = {
      id: id('cal'),
      schoolId: school.id,
      yearId: y.id,
      title: '',
      type: p.i.source === 'holiday' ? 'holiday' : 'event',
      source: p.i.source,
      sourceIds: [...p.i.ids],
      from: '',
      to: '',
      classIds,
      showToParents: true,
      everShown: true,
      status: 'active',
      note: '',
      remind: false,
      version: 1,
      ...(key ? { requestId: key } : {}),
      createdBy: x.person.name,
      createdAt: x.now,
      history: [
        { at: x.now, by: x.person.name, text: 'Created from the Flow 6 list.', kind: 'created' },
        { at: x.now, by: x.person.name, text: 'Shown to parents.', kind: 'shown' },
      ],
    };
    syncCopy(db, e);
    db.calendarEntries.push(e);
    out.push({ id: e.id, title: e.title, from: e.from, to: e.to });
  }
  const shownNow = out.length;
  logEvent('calendar_sources_shown', `${plural(shownNow, 'Flow 6 date', 'Flow 6 dates')} in ${y.name} at ${school.name}, by ${x.person.name}`, x.person.id);
  return { created: toCreate.length, alreadyThere, entries: out, message: `${plural(shownNow, 'date is', 'dates are')} now shown to parents.` };
}

/* ---------- preview (CR6, CR7) ---------- */

export function previewChange(x: CalX, input: CalendarPreviewInputDto): CalendarPreviewDto {
  const { db, school } = x;
  needWrite(x);
  const e = entryOrThrow(db, school.id, input?.entryId);
  if (input.action !== 'update' && input.action !== 'cancel' && input.action !== 'hide') throw badRequest('VALIDATION_ERROR', 'Choose update, cancel or hide.', { action: 'Choose update, cancel or hide.' });
  if (e.status === 'cancelled') throw fail(409, 'ENTRY_CANCELLED', CAL_MSG.cancelled);
  const y = yearOf(db, e);
  const r = resolveEntry(db, e);
  const shown = isShownToParents(e, y.status);
  let classIds = e.classIds;
  let tells = false;
  let kind: CalendarChangeKind | null = null;
  let text: string | null = null;
  let verb = '';
  let reason = '';
  if (input.action === 'hide') reason = CAL_MSG.hideNote;
  else if (input.action === 'cancel') {
    if (shown) {
      tells = true;
      kind = 'cancelled';
      text = CAL_TEXTS.cancelled(r.title, dateRangeText(r.from, r.to));
      verb = 'cancelled';
    } else reason = 'Parents could not see this entry.';
  } else {
    const fields: Record<string, string> = {};
    if (input.from !== undefined && !isCalendarDate(input.from)) fields.from = CAL_MSG.date;
    if (input.to !== undefined && !isCalendarDate(input.to)) fields.to = CAL_MSG.date;
    const from = input.from ?? e.from;
    const to = input.to ?? e.to;
    if (!fields.from && !fields.to && to < from) fields.to = CAL_MSG.toBeforeFrom;
    if (input.classIds !== undefined) {
      if (!Array.isArray(input.classIds) || unknownClasses(db, school.id, y.id, input.classIds).length > 0) fields.classIds = CAL_MSG.classes;
      else classIds = [...new Set(input.classIds)];
    }
    throwFields(fields);
    const changed = from !== r.from || to !== r.to;
    if (changed && e.source !== 'own') throw fail(409, 'SOURCE_LOCKED', e.source === 'holiday' ? CAL_MSG.sourceLockedHoliday : e.source === 'event' ? CAL_MSG.sourceLockedEvent : CAL_MSG.sourceLockedExam, { from: 'Dates are locked here.' });
    if (changed) {
      if (e.to < x.today) throw fail(409, 'DATE_PASSED', CAL_MSG.over, { from: CAL_MSG.over });
      if (shown && from < x.today) throw fail(409, 'DATE_PASSED', CAL_MSG.datePassed, { from: CAL_MSG.datePassed });
    }
    const willShow = (input.showToParents ?? e.showToParents) && y.status === 'current';
    if (changed && shown && willShow) {
      tells = true;
      kind = 'moved';
      text = CAL_TEXTS.moved(r.title, dateRangeText(r.from, r.to), dateRangeText(from, to));
      verb = `moves from ${dateRangeText(r.from, r.to)} to ${dateRangeText(from, to)}`;
    } else reason = changed ? 'Parents could not see this entry before.' : 'Only a change of date tells parents.';
  }
  const aud = audienceOf(db, school, e.yearId, classIds);
  const classes = classCountOf(db, school.id, e.yearId, classIds);
  const estimate = tells ? aud.guardians.length : 0;
  const balance = creditsRecOf(db, school.id).balance;
  const rules = rulesOf(db, school.id);
  const quiet = tells ? quietEndAfter(x.now, rules.quietFrom, rules.quietTo) : null;
  return {
    tells,
    kind,
    text,
    line: tells ? `Parents of ${plural(classes, 'class', 'classes')} will be told: ${verb}.` : `Parents are not told. ${reason}`,
    classes: tells ? classes : 0,
    families: tells ? aud.familyIds.length : 0,
    guardians: tells ? aud.guardians.length : 0,
    estimate,
    balance,
    creditWarning: tells ? creditWarning(estimate, balance) : null,
    quietUntil: quiet !== null ? timeText(quiet) : null,
  };
}

/* ---------- Flow 6 hook (CR8) ---------- */

/**
 * Called by the Flow 6 handlers after a holiday or event row is removed. Entries that copy the row lose it (dates are worked out again); an entry
 * with no row left is cancelled by the System. When parents could see the entry they are told once per removed row.
 */
export function calendarSourceRemoved(db: MockDb, school: SchoolRecord, source: 'holiday' | 'event', row: { id: string; name: string; date: string }, now: number): void {
  const sample = { left: SAMPLE_PER_RUN };
  for (const e of db.calendarEntries.filter((v) => v.schoolId === school.id && v.source === source && v.sourceIds.includes(row.id))) {
    const y = yearOf(db, e);
    const wasShown = isShownToParents(e, y.status);
    e.sourceIds = e.sourceIds.filter((v) => v !== row.id);
    const gone = e.sourceIds.length === 0;
    if (e.status === 'active') {
      let n: CalendarNoticeRecord | null = null;
      if (wasShown) {
        const text = source === 'holiday' ? CAL_TEXTS.holidayRemoved(row.name, shortDate(row.date)) : CAL_TEXTS.eventRemoved(row.name, shortDate(row.date));
        n = sendNotice(db, school, e, 'removed', text, now, e.classIds, {}, sample);
      }
      const reason = source === 'holiday' ? CAL_TEXTS.removedHolidayReason : CAL_TEXTS.removedEventReason;
      if (gone) {
        e.status = 'cancelled';
        e.cancelReason = reason;
        e.cancelledAt = now;
        e.cancelledBy = SYSTEM;
        if (wasShown) e.tag = { kind: 'removed', text: source === 'holiday' ? CAL_TEXTS.holidayRemovedTag : CAL_TEXTS.eventRemovedTag, at: now };
      } else syncCopy(db, e);
      e.version += 1;
      e.updatedBy = SYSTEM;
      e.updatedAt = now;
      note(e, SYSTEM, now, `${gone ? reason : `${row.name} on ${shortDate(row.date)} was removed from the Flow 6 list.`}${n ? ` ${plural(n.families, 'family', 'families')} told.` : ''}`, 'removed');
      logEvent('calendar_source_removed', `${row.name} (${row.date}) at ${school.name}, ${n ? n.families : 0} families told`);
    } else syncCopy(db, e);
  }
}

/* ---------- hooks for later flows (section 22.10) ---------- */

export interface SourceEntryInput {
  source: 'exam' | 'ptm';
  sourceId: string;
  title: string;
  from: string;
  to: string;
  classIds: string[];
  showToParents: boolean;
  /**
   * Flow 15a-2 (D10): do not send the calendar's own "moved" message. The date sheet change message is the one families get. The dates, the "Moved"
   * tag and the history line are still written.
   */
  silent?: boolean;
}

/** Creates (silent) or updates by `(source, sourceId)` the entry of an exam or PTM date; a date change of a shown entry tells parents (CR6). */
export function upsertSourceEntry(db: MockDb, school: SchoolRecord, input: SourceEntryInput, now: number): CalendarEntryRecord {
  const y = yearOfDate(db, school.id, input.from);
  if (!y) throw fail(409, 'YEAR_NOT_CURRENT', 'There is no academic year for this date.');
  const found = db.calendarEntries.find((e) => e.schoolId === school.id && e.source === input.source && e.sourceIds[0] === input.sourceId);
  if (!found) {
    const e: CalendarEntryRecord = {
      id: id('cal'),
      schoolId: school.id,
      yearId: y.id,
      title: input.title,
      type: input.source,
      source: input.source,
      sourceIds: [input.sourceId],
      from: input.from,
      to: input.to,
      classIds: [...input.classIds],
      showToParents: input.showToParents && y.status === 'current',
      everShown: input.showToParents && y.status === 'current',
      status: 'active',
      note: '',
      remind: false,
      version: 1,
      createdBy: SYSTEM,
      createdAt: now,
      history: [{ at: now, by: SYSTEM, text: 'Created from the date sheet.', kind: 'created' }],
    };
    db.calendarEntries.push(e);
    return e;
  }
  if (found.status === 'cancelled') return found;
  const wasShown = isShownToParents(found, y.status);
  const old = { from: found.from, to: found.to };
  found.title = input.title;
  found.classIds = [...input.classIds];
  found.from = input.from;
  found.to = input.to;
  found.showToParents = input.showToParents && y.status === 'current';
  if (isShownToParents(found, y.status)) found.everShown = true;
  if (wasShown && (old.from !== found.from || old.to !== found.to) && isShownToParents(found, y.status)) {
    const n = input.silent ? null : sendNotice(db, school, found, 'moved', CAL_TEXTS.moved(found.title, dateRangeText(old.from, old.to), dateRangeText(found.from, found.to)), now, found.classIds, { oldFrom: old.from, oldTo: old.to });
    found.previousFrom = old.from;
    found.previousTo = old.to;
    found.tag = { kind: 'moved', text: CAL_TEXTS.movedTag(old.from, old.to, found.from, found.to), at: now, oldFrom: old.from, oldTo: old.to };
    note(found, SYSTEM, now, `Moved from ${dateRangeText(old.from, old.to)} to ${dateRangeText(found.from, found.to)}. ${n ? `${plural(n.families, 'family', 'families')} told.` : 'The date sheet message tells the families.'}`, 'moved');
  }
  found.version += 1;
  found.updatedBy = SYSTEM;
  found.updatedAt = now;
  return found;
}

/** The exam or PTM date is gone: the entry is cancelled by the System like a removed Flow 6 date (CR8). */
export function removeSourceEntry(db: MockDb, school: SchoolRecord, source: 'exam' | 'ptm', sourceId: string, now: number, opts: { silent?: boolean } = {}): void {
  const e = db.calendarEntries.find((v) => v.schoolId === school.id && v.source === source && v.sourceIds[0] === sourceId);
  if (!e || e.status === 'cancelled') return;
  const y = yearOf(db, e);
  const shown = isShownToParents(e, y.status);
  const reason = source === 'exam' ? 'Removed from the exam date sheet.' : 'Removed from the parent-teacher meeting plan.';
  if (shown && opts.silent) {
    e.tag = { kind: 'removed', text: CAL_TEXTS.cancelTag(reason), at: now };
    note(e, SYSTEM, now, `${reason} The date sheet message tells the families.`, 'removed');
  } else if (shown) {
    const n = sendNotice(db, school, e, 'removed', CAL_TEXTS.cancelled(e.title, dateRangeText(e.from, e.to)), now, e.classIds);
    e.tag = { kind: 'removed', text: CAL_TEXTS.cancelTag(reason), at: now };
    note(e, SYSTEM, now, `${reason} ${plural(n.families, 'family', 'families')} told.`, 'removed');
  } else note(e, SYSTEM, now, reason, 'removed');
  e.status = 'cancelled';
  e.cancelReason = reason;
  e.cancelledAt = now;
  e.cancelledBy = SYSTEM;
  e.version += 1;
}
