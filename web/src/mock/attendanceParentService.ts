import type { ParentAttendanceDto, ParentCalendarDayDto, ParentCalendarDto, ParentChildAttendanceDto, ParentLeavesDto } from '@/api/dto/attendanceLeave';
import { addDaysIso, countSchoolDays, dayKindOf, eachDate, weekdayOf } from '@/domain/academic';
import { daysCanMiss, dateLabel, exactPercent, lostDays, missText, monthLabel, percentText, STATUS_LABELS, stateOf, type DayStatus } from '@/domain/attendance';
import { currentYear, holidayNames, inDivisionOn, labelOf, noSchoolReason, registerOf, rulesOf, schoolDates, tallyOf } from './attendanceService';
import { parentLeaveDto } from './attendanceLeaveService';
import type { MockDb, SchoolRecord, StudentRecord } from './db';
import { studentName } from './studentService';

/**
 * Flow 13c parent pages on the mock server: attendance of each child and the month calendar (c7), and the leave list (c8). A parent sees
 * only own children, no remarks and no teacher names (R38).
 */

const monthOk = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}$/.test(v);

function addMonth(ym: string, step = 1): string {
  const m = Number(ym.slice(5, 7)) - 1 + step;
  const y = Number(ym.slice(0, 4)) + Math.floor(m / 12);
  return `${y}-${String((((m % 12) + 12) % 12) + 1).padStart(2, '0')}`;
}

const isLeft = (st: StudentRecord): boolean => st.status !== 'active' && st.status !== 'detained';

export function parentAttendanceDto(db: MockDb, school: SchoolRecord, children: StudentRecord[], today: string): ParentAttendanceDto {
  const year = currentYear(db, school.id);
  const rules = rulesOf(db, school.id);
  const hol = year ? holidayNames(db, year.id) : new Map<string, string>();
  const schoolDays = year ? countSchoolDays(year.start, year.end, year.workingDays, year.saturdayRule, hol.keys()) : 0;
  const rows = children.map<ParentChildAttendanceDto>((st) => {
    const en = year ? db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id) : undefined;
    const division = en?.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
    const base: ParentChildAttendanceDto = {
      id: st.id,
      name: studentName(st),
      divisionLabel: division ? labelOf(db, division) : '',
      admissionNo: st.admissionNo,
      left: isLeft(st),
      today: 'none',
      todayText: 'Not marked yet',
      percent: '–',
      state: null,
      stateNote: null,
      markedDays: 0,
      absent: 0,
      late: 0,
      half: 0,
      leave: 0,
      missText: null,
      minPercent: rules.minPercent,
      pendingLeave: db.studentLeaves.filter((l) => l.studentId === st.id && l.status === 'Pending' && !(l.kind === 'advance' && l.to < today)).length,
    };
    if (!year || !en || !division) return base;
    const off = noSchoolReason(db, year, today, hol);
    let todayStatus: ParentChildAttendanceDto['today'] = 'none';
    let todayText = 'Not marked yet';
    if (off) {
      todayStatus = 'holiday';
      todayText = off;
    } else {
      const reg = registerOf(db, division.id, today);
      if (reg && inDivisionOn(st, en, division.id, today)) {
        const status: DayStatus = reg.entries.find((e) => e.studentId === st.id)?.status ?? 'P';
        todayStatus = status;
        todayText = STATUS_LABELS[status];
      }
    }
    const tally = tallyOf(db, st, year);
    const p = exactPercent(tally, rules.leaveCountsPresent);
    const state = stateOf(p, tally.marked, rules);
    const canMiss = daysCanMiss(schoolDays, rules.minPercent, lostDays(tally, rules.leaveCountsPresent));
    return {
      ...base,
      today: todayStatus,
      todayText,
      percent: percentText(p),
      state,
      stateNote: state === null && tally.marked > 0 ? 'Not enough days yet' : null,
      markedDays: tally.marked,
      absent: tally.absent,
      late: tally.late,
      half: tally.half,
      leave: tally.leave,
      missText: tally.marked > 0 ? missText(canMiss, rules.minPercent) : null,
    };
  });
  return { schoolName: school.name, yearName: year?.name ?? null, today, todayText: dateLabel(today), children: rows };
}

export function parentCalendarDto(db: MockDb, school: SchoolRecord, st: StudentRecord, rawMonth: string | undefined, today: string): ParentCalendarDto {
  const year = currentYear(db, school.id);
  const empty: ParentCalendarDto = { studentId: st.id, month: today.slice(0, 7), label: monthLabel(today.slice(0, 7)), prev: null, next: null, firstWeekday: 0, days: [] };
  if (!year) return empty;
  const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
  const hol = holidayNames(db, year.id);
  const lastMonth = (today < year.end ? today : year.end).slice(0, 7);
  const firstMonth = (st.joinedOn > year.start ? st.joinedOn : year.start).slice(0, 7);
  let month = monthOk(rawMonth) ? rawMonth : lastMonth;
  if (month < firstMonth) month = firstMonth;
  if (month > lastMonth) month = lastMonth;
  const first = `${month}-01`;
  const known = new Map<string, { status: DayStatus; explained: boolean }>();
  if (en) {
    for (const reg of db.attendanceRegisters) {
      if (reg.yearId !== year.id || reg.date.slice(0, 7) !== month || !inDivisionOn(st, en, reg.divisionId, reg.date)) continue;
      const e = reg.entries.find((x) => x.studentId === st.id);
      known.set(reg.date, { status: e?.status ?? 'P', explained: !!e?.explained });
    }
  }
  const days = eachDate(first, addDaysIso(`${addMonth(month)}-01`, -1)).map<ParentCalendarDayDto>((dt) => {
    const base = { date: dt, day: Number(dt.slice(8, 10)), note: null as string | null };
    if (dt > today || dt < year.start || dt > year.end) return { ...base, status: 'none' };
    const kind = dayKindOf(dt, year.workingDays, year.saturdayRule);
    if (kind.kind !== 'working') return { ...base, status: 'off', note: kind.label };
    if (hol.has(dt)) return { ...base, status: 'holiday', note: hol.get(dt) ?? 'Holiday' };
    if (!en) return { ...base, status: 'none' };
    const k = known.get(dt);
    if (!k) return { ...base, status: en.divisions.some((sp) => sp.divisionId && (st.joinedOn > sp.from ? st.joinedOn : sp.from) <= dt && (!sp.to || sp.to >= dt)) ? 'unmarked' : 'none' };
    return { ...base, status: k.status, note: k.status === 'A' && k.explained ? 'Absent (explained)' : null };
  });
  return { studentId: st.id, month, label: monthLabel(month), prev: month > firstMonth ? addMonth(month, -1) : null, next: month < lastMonth ? addMonth(month) : null, firstWeekday: weekdayOf(first), days };
}

export function parentLeavesDto(db: MockDb, school: SchoolRecord, children: StudentRecord[], today: string): ParentLeavesDto {
  const year = currentYear(db, school.id);
  const rules = rulesOf(db, school.id);
  const ids = new Set(children.map((c) => c.id));
  const next = year ? (schoolDates(db, year, addDaysIso(today, 1), addDaysIso(today, 21))[0] ?? null) : null;
  return {
    today,
    nextWorkingDay: next,
    children: children.map((st) => {
      const en = year ? db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id) : undefined;
      const d = en?.divisionId ? db.divisions.find((v) => v.id === en.divisionId) : undefined;
      return { id: st.id, name: studentName(st), divisionLabel: d ? labelOf(db, d) : '', left: isLeft(st) };
    }),
    items: db.studentLeaves
      .filter((l) => l.schoolId === school.id && ids.has(l.studentId))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((l) => parentLeaveDto(db, l, today)),
    explainDays: rules.explainDays,
    leaveToday: rules.leaveToday,
    yearClosed: !year,
  };
}
