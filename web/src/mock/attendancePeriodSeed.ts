import { periodRegisterIdOf, periodWiseFor } from '@/domain/attendancePeriod';
import { fromMinutes, type PlacedCell } from '@/domain/timetable';
import type { AcademicYearRecord, AttendanceEntryRecord, AttendancePeriodRegisterRecord, MockDb, SchoolRecord } from './db';
import { registerOf, rosterOf, rulesRecordOf } from './attendanceService';
import { publishedCells, weekMatches, weekOfDate } from './substitutionCore';
import { divisionsOf, ttDayOf } from './timetableService';

/**
 * Demo data of flow 13f. Primary (classes 1 to 5) takes attendance period by period at Demo School Bopal. Every primary division with a published
 * timetable gets a register for each period of the last 30 school days and of the periods of today that are over, copied from its daily register:
 * the first period carries the day's Absent, Late and Leave, later periods keep the Absent and Leave, a child who left at midday is Absent from
 * 11:00, and a few children are Absent in one period only. A few periods of today are left open so a teacher has something to mark.
 */

const IST_MS = 5.5 * 60 * 60 * 1000;
const NOON_MIN = 11 * 60;

/** A repeatable number from 0 to 999 for two keys (no random numbers, so the seed is the same every time). */
function pick(a: string, b: string): number {
  let h = 2166136261;
  for (const ch of `${a}|${b}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 1000;
}

const atOn = (date: string, minutes: number): number => Date.parse(`${date}T00:00:00Z`) - IST_MS + minutes * 60_000;

export function seedPeriodDemo(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, today: string, now: number, window: string[]): void {
  const rec = rulesRecordOf(db, school.id);
  rec.rules = { ...rec.rules, periodGroups: ['primary'] };
  const infos = divisionsOf(db, year.id).filter((i) => !i.pre && periodWiseFor(rec.rules, i.cls.key));
  const byDivision = new Map(infos.map((i) => [i.division.id, i]));
  const nowMin = Math.floor(((now + IST_MS) % 86_400_000) / 60_000);
  const dates = [...window, ...(registerOfAny(db, today) ? [today] : [])];
  for (const date of dates) {
    const day = ttDayOf(date);
    if (!day) continue;
    const week = weekOfDate(db, school, date);
    const cells = publishedCells(db, school, date).filter((c) => byDivision.has(c.divisionId) && c.day === day && weekMatches(c.week, week));
    const groups = new Map<string, PlacedCell[]>();
    const firstStart = new Map<string, number>();
    for (const c of cells) {
      const k = `${c.divisionId}|${c.slot}`;
      const g = groups.get(k);
      if (g) g.push(c);
      else groups.set(k, [c]);
      firstStart.set(c.divisionId, Math.min(firstStart.get(c.divisionId) ?? 1e9, c.start));
    }
    for (const list of groups.values()) {
      const cell = list[0];
      if (!cell?.staffId) continue;
      const info = byDivision.get(cell.divisionId);
      const daily = registerOf(db, cell.divisionId, date);
      if (!info || !daily) continue;
      if (date === today && (cell.end > nowMin || pick(cell.divisionId, `${date}${cell.slot}`) % 7 === 0)) continue;
      const staff = db.staff.find((s) => s.id === cell.staffId);
      const person = staff ? db.people.find((p) => p.id === staff.personId) : undefined;
      if (!person) continue;
      const first = cell.start === firstStart.get(cell.divisionId);
      const entries: AttendanceEntryRecord[] = [];
      for (const r of rosterOf(db, info.division, date)) {
        const e = daily.entries.find((v) => v.studentId === r.student.id);
        if (e?.status === 'LV') {
          entries.push({ studentId: r.student.id, status: 'LV', ...(e.leaveId ? { leaveId: e.leaveId } : {}) });
        } else if (first) {
          if (e?.status === 'A') entries.push({ studentId: r.student.id, status: 'A', ...(e.remark ? { remark: e.remark } : {}) });
          else if (e?.status === 'L') entries.push({ studentId: r.student.id, status: 'L', ...(e.arrivedAt ? { arrivedAt: e.arrivedAt } : {}) });
        } else if (e?.status === 'A' || (e?.status === 'H' && cell.start >= NOON_MIN) || pick(r.student.id, `${date}${cell.slot}`) < 12) {
          entries.push({ studentId: r.student.id, status: 'A' });
        }
      }
      const reg: AttendancePeriodRegisterRecord = {
        id: periodRegisterIdOf(cell.divisionId, date, cell.slot),
        schoolId: school.id,
        yearId: year.id,
        divisionId: cell.divisionId,
        date,
        slot: cell.slot,
        subjectId: cell.subjectId,
        staffId: cell.staffId,
        start: fromMinutes(cell.start),
        end: fromMinutes(cell.end),
        first,
        total: rosterOf(db, info.division, date).length,
        entries,
        markedBy: { personId: person.id, name: person.name, kind: 'subject' },
        markedAt: atOn(date, cell.start + 3 + (pick(cell.divisionId, cell.slot) % 5)),
        version: 1,
      };
      db.attendancePeriodRegisters.push(reg);
    }
  }
}

const registerOfAny = (db: MockDb, date: string): boolean => db.attendanceRegisters.some((r) => r.date === date);
