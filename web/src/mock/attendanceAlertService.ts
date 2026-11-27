import type { AlertRowDto, AlertRunDto, AlertsDto, ExplainedDayDto, LowDto, LowRowDto, SendNowResultDto } from '@/api/dto/attendanceLeave';
import { countSchoolDays } from '@/domain/academic';
import { daysCanMiss, dateLabel, exactPercent, lostDays, missText, percentText, presentEquivalent, stateOf, STATUS_LABELS, timeOk, type DayStatus } from '@/domain/attendance';
import {
  ALERT_CHANNEL_LABELS,
  ALERT_KIND_LABELS,
  alertChannelOf,
  DOCUMENT_LABELS,
  LOW_NOTICE_DAYS,
  MESSAGES,
  NOT_DELIVERED_NO_MESSAGES,
  NOT_DELIVERED_NO_MOBILE,
  NOTHING_DUE_TEXT,
  OUTBOX_SAMPLE,
  percentNumber,
  REASON_TYPE_LABELS,
} from '@/domain/attendanceLeave';
import { scopeCovers } from '@/domain/school';
import { id } from '@/lib/ids';
import { classTeacherPerson, guardiansOf, tellStaff } from './attendanceNotify';
import {
  classOf,
  dayOfMs,
  divisionsOfYear,
  holidayNames,
  istTime,
  labelOf,
  onRegisterChanged,
  rulesOf,
  tallyOf,
  type AttAccess,
  type RegisterChange,
} from './attendanceService';
import type { AcademicYearRecord, AttendanceAlertRecord, DivisionRecord, MockDb, PersonRecord, SchoolRecord, StudentRecord } from './db';
import { HttpError } from './http';
import { logEvent, sendMessage } from './services';
import { maskMobile, studentName } from './studentService';
import { classText } from './studentRules';

/**
 * Flow 13c absent alerts and low-attendance messages (R32 to R34). An Absent status queues one alert per guardian; the mock has no
 * clock, so queued alerts are released by the first read after the due time and by Send now. The alert table is the record; the
 * outbox gets a sample of five messages per run. Brief: section 3.9; screen docs c5 and c6.
 */

const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const atOn = (date: string, hhmm: string): number => Date.parse(`${date}T00:00:00Z`) - IST_MS + (Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))) * 60_000;

export interface AlertX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: AttAccess;
  today: string;
  now: number;
}

/* ---------- queueing ---------- */

/** The guardians a message goes to: all who receive messages (de-duplicated by mobile) or the primary guardian only (R32). */
function recipientsOf(db: MockDb, st: StudentRecord, to: 'all' | 'primary'): { id: string; name: string; mobile: string }[] {
  const gs = guardiansOf(db, st);
  const list = to === 'primary' ? gs.filter((g) => g.primary).slice(0, 1) : gs.filter((g) => g.receivesMessages);
  const seen = new Set<string>();
  const out: { id: string; name: string; mobile: string }[] = [];
  for (const g of list) {
    const key = g.mobile || g.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: g.id, name: g.name, mobile: g.mobile });
  }
  return out;
}

function queue(db: MockDb, school: SchoolRecord, st: StudentRecord, division: DivisionRecord, kind: AttendanceAlertRecord['kind'], date: string, dueAt: number, now: number, text: string): AttendanceAlertRecord[] {
  const rules = rulesOf(db, school.id);
  const to = recipientsOf(db, st, rules.alertTo);
  const rows = to.length > 0 ? to : [{ id: '', name: 'No guardian', mobile: '' }];
  return rows.map((g) => {
    const a: AttendanceAlertRecord = {
      id: id('aal'),
      schoolId: school.id,
      kind,
      date,
      divisionId: division.id,
      studentId: st.id,
      guardianId: g.id,
      guardianName: g.name,
      mobile: g.mobile,
      queuedAt: now,
      dueAt,
      status: 'Queued',
      channel: null,
      sentAt: null,
      runId: null,
      note: '',
      text,
    };
    db.attendanceAlerts.push(a);
    return a;
  });
}

function messageOf(db: MockDb, school: SchoolRecord, a: AttendanceAlertRecord): string {
  const st = db.students.find((s) => s.id === a.studentId);
  const d = db.divisions.find((v) => v.id === a.divisionId);
  const name = st ? studentName(st) : '';
  if (a.kind === 'correction') return MESSAGES.corrected(name, dateLabel(a.date), a.text, school.name);
  if (a.kind === 'low') return MESSAGES.low(name, a.text, rulesOf(db, school.id).minPercent, school.name);
  return MESSAGES.absent(name, d ? labelOf(db, d) : '', dateLabel(a.date), school.name);
}

/** Sends the given queued alerts as one run. Without a mobile number an alert is Not delivered. */
function deliver(db: MockDb, school: SchoolRecord, list: AttendanceAlertRecord[], now: number, by: string): SendNowResultDto & { whatsapp: number; sms: number } {
  const queued = list.filter((a) => a.status === 'Queued');
  const out = { sent: 0, notDelivered: 0, whatsapp: 0, sms: 0, message: NOTHING_DUE_TEXT };
  if (queued.length === 0) return out;
  const runId = id('aar');
  let sample = 0;
  for (const a of queued) {
    a.runId = runId;
    if (!a.mobile) {
      a.status = 'Not delivered';
      a.note = a.guardianId ? NOT_DELIVERED_NO_MOBILE : NOT_DELIVERED_NO_MESSAGES;
      out.notDelivered += 1;
      continue;
    }
    a.status = 'Sent';
    a.channel = alertChannelOf(a.mobile);
    a.sentAt = now;
    out.sent += 1;
    if (a.channel === 'whatsapp') out.whatsapp += 1;
    else out.sms += 1;
    if (sample < OUTBOX_SAMPLE) {
      sendMessage(a.channel, a.mobile, messageOf(db, school, a));
      sample += 1;
    }
  }
  db.attendanceAlertRuns.push({ id: runId, schoolId: school.id, date: dayOfMs(now), at: now, by, sent: out.sent, whatsapp: out.whatsapp, sms: out.sms, notDelivered: out.notDelivered });
  out.message = `${out.sent} ${out.sent === 1 ? 'message' : 'messages'} sent${out.notDelivered > 0 ? `, ${out.notDelivered} not delivered` : ''}.`;
  return out;
}

/** Releases the alerts that are due (the first read after the time), or every waiting alert for Send now. */
export function releaseAlerts(db: MockDb, school: SchoolRecord, now: number, by: string, all: boolean): SendNowResultDto {
  const due = db.attendanceAlerts.filter((a) => a.schoolId === school.id && a.status === 'Queued' && (all || a.dueAt <= now));
  const r = deliver(db, school, due, now, by);
  return { sent: r.sent, notDelivered: r.notDelivered, message: r.message };
}

/* ---------- register changes ---------- */

const lostMore = (c: RegisterChange, leaveCountsPresent: boolean): boolean => (c.to === 'A' && c.from !== 'A') || (c.to === 'H' && c.from === 'P') || (c.to === 'LV' && c.from === 'P' && !leaveCountsPresent);

onRegisterChanged((e) => {
  const { db, school, year, division, date, now, today } = e;
  const rules = rulesOf(db, school.id);
  const alertAt = timeOk(rules.alertTime) ? atOn(date, rules.alertTime) : atOn(date, '10:45');
  let queuedNow = false;
  for (const ch of e.changes) {
    const st = db.students.find((s) => s.id === ch.studentId);
    if (!st) continue;
    if (ch.to === 'A' && ch.from !== 'A' && date === today) {
      const open = db.attendanceAlerts.some((a) => a.kind === 'absent' && a.studentId === st.id && a.date === date && a.status !== 'Cancelled');
      if (!open) {
        queue(db, school, st, division, 'absent', date, alertAt, now, '');
        queuedNow = true;
      }
    } else if (ch.from === 'A' && ch.to !== 'A') {
      const earlier = db.attendanceAlerts.filter((a) => a.kind === 'absent' && a.studentId === st.id && a.date === date && a.status !== 'Cancelled');
      const status = STATUS_LABELS[ch.to as DayStatus];
      const sentBefore = earlier.filter((a) => a.status === 'Sent');
      for (const a of earlier.filter((x) => x.status === 'Queued')) {
        a.status = 'Cancelled';
        a.note = `Corrected to ${status} before it was sent.`;
      }
      // the guardians who were told get a correction message (R33)
      const told = new Map(sentBefore.map((a) => [a.guardianId, a]));
      if (told.size > 0 && !db.attendanceAlerts.some((a) => a.kind === 'correction' && a.studentId === st.id && a.date === date && a.text === status && a.status !== 'Cancelled')) {
        const rows: AttendanceAlertRecord[] = [];
        for (const a of told.values()) {
          const row: AttendanceAlertRecord = { ...a, id: id('aal'), kind: 'correction', queuedAt: now, dueAt: now, status: 'Queued', channel: null, sentAt: null, runId: null, note: '', text: status };
          db.attendanceAlerts.push(row);
          rows.push(row);
        }
        deliver(db, school, rows, now, 'System');
      }
    }
  }
  // a register saved after the alert time is due at once
  if (queuedNow && now >= alertAt) releaseAlerts(db, school, now, 'System', false);
  lowCheck(db, school, year, division, e.changes.filter((c) => lostMore(c, rules.leaveCountsPresent)).map((c) => c.studentId), now, today);
});

/** One message to the guardians and the class teacher when a child enters Watch or Below; the same state is not sent again for 14 days (R34). */
function lowCheck(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, division: DivisionRecord, studentIds: string[], now: number, today: string): void {
  const rules = rulesOf(db, school.id);
  for (const sid of new Set(studentIds)) {
    const st = db.students.find((s) => s.id === sid);
    if (!st) continue;
    const tally = tallyOf(db, st, year);
    const p = exactPercent(tally, rules.leaveCountsPresent);
    const state = stateOf(p, tally.marked, rules);
    const notice = db.attendanceLowNotices.find((n) => n.studentId === sid);
    if (state !== 'watch' && state !== 'below') {
      if (notice) db.attendanceLowNotices = db.attendanceLowNotices.filter((n) => n.studentId !== sid);
      continue;
    }
    if (notice && notice.state === state && now - notice.at < LOW_NOTICE_DAYS * DAY_MS) continue;
    const percent = percentNumber(percentText(p));
    const rows = queue(db, school, st, division, 'low', today, now, now, percent);
    deliver(db, school, rows, now, 'System');
    tellStaff(classTeacherPerson(db, division, today), MESSAGES.low(studentName(st), percent, rules.minPercent, school.name));
    if (notice) {
      notice.state = state;
      notice.at = now;
    } else db.attendanceLowNotices.push({ studentId: sid, state, at: now });
    logEvent('attendance_low_notice', `${studentName(st)} ${percent} percent, ${state}`);
  }
}

/* ---------- the Absent alerts screen (c5) ---------- */

export const canOpenAlerts = (a: AttAccess): boolean => a.kind === 'school' && (a.markAll || !!a.scope);
export const canSendAlerts = (a: AttAccess): boolean => a.kind === 'school' && (a.role === 'principal' || a.role === 'administrative_officer');

function visibleAlert(x: AlertX, a: AttendanceAlertRecord): boolean {
  if (x.acc.markAll) return true;
  const d = x.db.divisions.find((v) => v.id === a.divisionId);
  const cls = d ? classOf(x.db, d) : undefined;
  return !!x.acc.scope && !!cls && scopeCovers(x.acc.scope, cls.key);
}

function rowOf(x: AlertX, a: AttendanceAlertRecord): AlertRowDto {
  const { db } = x;
  const st = db.students.find((s) => s.id === a.studentId);
  const d = db.divisions.find((v) => v.id === a.divisionId);
  return {
    id: a.id,
    kind: a.kind,
    kindLabel: ALERT_KIND_LABELS[a.kind],
    studentName: st ? studentName(st) : a.studentId,
    divisionLabel: d ? labelOf(db, d) : '',
    guardianName: a.guardianName,
    mobile: a.mobile ? maskMobile(a.mobile) : '',
    channel: a.channel,
    channelLabel: a.channel ? ALERT_CHANNEL_LABELS[a.channel] : null,
    status: a.status,
    timeText: a.status === 'Sent' && a.sentAt ? istTime(a.sentAt) : a.status === 'Queued' ? `Due ${istTime(a.dueAt)}` : istTime(a.queuedAt),
    note: a.status === 'Queued' ? '' : a.note,
  };
}

export function alertsDto(x: AlertX, date: string): AlertsDto {
  const { db, school } = x;
  releaseAlerts(db, school, x.now, 'System', false);
  const rows = db.attendanceAlerts.filter((a) => a.schoolId === school.id && a.date === date && visibleAlert(x, a));
  const runs: AlertRunDto[] = db.attendanceAlertRuns
    .filter((r) => r.schoolId === school.id && r.date === date)
    .sort((a, b) => b.at - a.at)
    .map((r) => ({ id: r.id, atText: istTime(r.at), by: r.by, sent: r.sent, whatsapp: r.whatsapp, sms: r.sms, notDelivered: r.notDelivered }));
  const tile = (s: AttendanceAlertRecord['status']): number => rows.filter((a) => a.status === s).length;
  const order = { Queued: 0, 'Not delivered': 1, Sent: 2, Cancelled: 3 } as const;
  const sorted = [...rows].sort((a, b) => order[a.status] - order[b.status] || a.divisionId.localeCompare(b.divisionId) || a.studentId.localeCompare(b.studentId));
  return {
    date,
    dateText: dateLabel(date),
    alertTime: rulesOf(db, school.id).alertTime,
    tiles: { sent: tile('Sent'), waiting: tile('Queued'), notDelivered: tile('Not delivered'), cancelled: tile('Cancelled') },
    runs,
    alerts: sorted.map((a) => rowOf(x, a)),
    notDelivered: sorted.filter((a) => a.status === 'Not delivered').map((a) => rowOf(x, a)),
    canSend: canSendAlerts(x.acc),
    dueNow: db.attendanceAlerts.filter((a) => a.schoolId === school.id && a.status === 'Queued').length,
  };
}

export function sendAlertsNow(x: AlertX): SendNowResultDto {
  if (!canSendAlerts(x.acc)) throw new HttpError(403, 'NOT_ALLOWED', 'Only the Administrative Officer and the Principal can send alerts.');
  const r = releaseAlerts(x.db, x.school, x.now, x.person.name, true);
  logEvent('attendance_alerts_sent', `${r.sent} sent, ${r.notDelivered} not delivered, by ${x.person.name}`, x.person.id);
  return r;
}

/* ---------- Low attendance (c6) ---------- */

export const canOpenLow = (a: AttAccess): boolean => a.readAll || a.markAll || a.own.size > 0 || !!a.scope;

export function lowRows(x: AlertX, classId: string | undefined, divisionId: string | undefined): { year: AcademicYearRecord | undefined; rows: LowRowDto[]; divisions: DivisionRecord[] } {
  const { db, school, acc } = x;
  const year = db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!year) return { year, rows: [], divisions: [] };
  const rules = rulesOf(db, school.id);
  const visible = divisionsOfYear(db, school.id, year.id).filter((d) => {
    const cls = classOf(db, d);
    return !!cls && (acc.readAll || acc.markAll || acc.own.has(d.id) || (!!acc.scope && scopeCovers(acc.scope, cls.key)));
  });
  const hol = holidayNames(db, year.id);
  const schoolDays = countSchoolDays(year.start, year.end, year.workingDays, year.saturdayRule, hol.keys());
  // explained days by child, from every register once
  const explained = new Map<string, ExplainedDayDto[]>();
  for (const reg of db.attendanceRegisters) {
    if (reg.yearId !== year.id) continue;
    for (const e of reg.entries) {
      if (!e.explained || !e.leaveId) continue;
      const l = db.studentLeaves.find((v) => v.id === e.leaveId);
      if (!l) continue;
      const list = explained.get(e.studentId) ?? [];
      list.push({ date: reg.date, dateText: dateLabel(reg.date), reasonTypeLabel: REASON_TYPE_LABELS[l.reasonType], documentLabel: DOCUMENT_LABELS[l.document], leaveNo: l.no });
      explained.set(e.studentId, list);
    }
  }
  const out: LowRowDto[] = [];
  for (const d of visible) {
    if ((divisionId && d.id !== divisionId) || (classId && d.classId !== classId)) continue;
    const cls = classOf(db, d);
    if (!cls) continue;
    for (const en of db.enrolments) {
      if (en.yearId !== year.id || en.divisionId !== d.id || (en.status !== 'active' && en.status !== 'detained')) continue;
      const st = db.students.find((s) => s.id === en.studentId);
      if (!st) continue;
      const tally = tallyOf(db, st, year, x.today);
      const p = exactPercent(tally, rules.leaveCountsPresent);
      const state = stateOf(p, tally.marked, rules);
      if (state !== 'watch' && state !== 'below') continue;
      const canMiss = daysCanMiss(schoolDays, rules.minPercent, lostDays(tally, rules.leaveCountsPresent));
      out.push({
        studentId: st.id,
        name: studentName(st),
        admissionNo: st.admissionNo,
        divisionId: d.id,
        divisionLabel: labelOf(db, d),
        classLabel: classText(cls),
        marked: tally.marked,
        presentEquivalent: presentEquivalent(tally, rules.leaveCountsPresent),
        absent: tally.absent,
        percent: percentText(p),
        state,
        canMiss,
        missText: missText(canMiss, rules.minPercent),
        explained: (explained.get(st.id) ?? []).sort((a, b) => a.date.localeCompare(b.date)),
      });
    }
  }
  out.sort((a, b) => (a.state === b.state ? parseFloat(a.percent) - parseFloat(b.percent) : a.state === 'below' ? -1 : 1) || a.name.localeCompare(b.name));
  return { year, rows: out, divisions: visible };
}

export function lowDto(x: AlertX, classId: string | undefined, divisionId: string | undefined): LowDto {
  const { db } = x;
  const rules = rulesOf(db, x.school.id);
  const { rows, divisions } = lowRows(x, classId, divisionId);
  const classes = new Map<string, string>();
  for (const d of divisions) {
    const cls = classOf(db, d);
    if (cls) classes.set(cls.id, classText(cls));
  }
  return {
    asOf: x.today,
    asOfText: dateLabel(x.today),
    rows,
    classes: [...classes.entries()].map(([cid, label]) => ({ id: cid, label })),
    divisions: divisions.map((d) => ({ id: d.id, classId: d.classId, label: labelOf(db, d) })),
    minPercent: rules.minPercent,
    warnPercent: rules.warnPercent,
    minDays: rules.minDays,
    canExport: x.acc.kind === 'school',
  };
}

/** Demo data: the Absent alerts of the given school days, sent at the alert time (today's stay waiting when the time has not come). */
export function seedAlerts(db: MockDb, school: SchoolRecord, dates: string[], now: number): void {
  const rules = rulesOf(db, school.id);
  const time = timeOk(rules.alertTime) ? rules.alertTime : '10:45';
  for (const date of dates) {
    const due = atOn(date, time);
    const made: AttendanceAlertRecord[] = [];
    for (const reg of db.attendanceRegisters) {
      if (reg.schoolId !== school.id || reg.date !== date) continue;
      const division = db.divisions.find((d) => d.id === reg.divisionId);
      if (!division) continue;
      for (const e of reg.entries) {
        const st = e.status === 'A' ? db.students.find((s) => s.id === e.studentId) : undefined;
        if (st) made.push(...queue(db, school, st, division, 'absent', date, due, reg.markedAt, ''));
      }
    }
    if (due + 60_000 <= now) deliver(db, school, made, due + 60_000, 'System');
  }
}
