import { addDaysIso, addMonthsIso } from '@/domain/academic';
import { fromMinutes, toMinutes, type SlotInput } from '@/domain/timetable';
import { id } from '@/lib/ids';
import type { BellScheduleRecord, MockDb } from './db';
import {
  allocationAt,
  asOfDate,
  createStandardSchedules,
  divisionsOf,
  draftOf,
  entriesOf,
  fillAllocation,
  fillDivision,
  limitOf,
  loadOf,
  partsOf,
  refreshDraftTeachers,
  requirementsOf,
  setClassTeacher,
  setSubjectTeacher,
  teachersOf,
  type RowChange,
} from './timetableService';

/**
 * Demo data for flow 7. Bopal (the full example) gets the subjects its teachers can teach, bell schedules with a
 * summer and a winter timetable for Classes 6 to 12, class teachers, teachers for most subjects (the school has
 * fewer teachers than periods, so the last classes have gaps to fill), and a few timetables: some published, some
 * draft, one with a teacher change not yet published. The other schools start empty so the empty states can be seen.
 */

const istDay = (now: number): string => new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** Subjects each teacher can teach, by designation. The n-th teacher of a designation takes the n-th family. */
const FAMILIES: Record<string, string[][]> = {
  'PRT Teacher': [['ENG', 'HIN', 'GUJ', 'MAT', 'EVS', 'GK']],
  'TGT Teacher': [['ENG', 'GK'], ['ENG'], ['HIN', 'SAN'], ['GUJ', 'HIN'], ['MAT'], ['MAT'], ['SCI'], ['SCI'], ['SST']],
  'PGT Teacher': [['PHY', 'SCI'], ['CHE', 'SCI'], ['BIO', 'SCI'], ['MAT', 'IP'], ['ENG', 'ECO', 'BST', 'ACC']],
  'Physical Education Teacher': [['PE']],
  'Art Teacher': [['ART']],
  'Music Teacher': [['ART', 'GK']],
  'Dance Teacher': [['ART']],
  'Computer Teacher': [['COM', 'IT', 'CS', 'IP']],
};

const shifted = (slots: readonly SlotInput[], minutes: number): SlotInput[] => slots.map((s) => ({ ...s, start: fromMinutes(toMinutes(s.start) + minutes), end: fromMinutes(toMinutes(s.end) + minutes) }));

export function seedTimetable(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  const year = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current');
  if (!school || !year) return;
  const today = istDay(now);
  const by = 'Kiran Desai';

  // what the teachers can teach
  const subjectId = new Map(db.subjects.filter((s) => s.schoolId === school.id).map((s) => [s.code, s.id]));
  const teachers = teachersOf(db, school.id).sort((a, b) => a.id.localeCompare(b.id));
  const seen = new Map<string, number>();
  for (const t of teachers) {
    const name = db.designations.find((d) => d.id === t.designationId)?.name ?? '';
    const families = FAMILIES[name];
    if (!families) continue;
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    const codes = families[n % families.length] ?? [];
    t.subjectIds = codes.map((code) => subjectId.get(code)).filter((x): x is string => !!x);
  }

  // bell schedules: the standard ones, with a winter start for Classes 6 to 12
  const made = createStandardSchedules(db, school, year, by);
  const upper = made.find((m) => m.appliesTo === 'upper');
  if (upper) {
    const summerEnd = addDaysIso(addMonthsIso(year.start, 7), -1);
    upper.name = 'Middle and Secondary · Summer';
    upper.validUntil = summerEnd;
    const winter: BellScheduleRecord = { ...upper, id: id('bel'), name: 'Middle and Secondary · Winter', validFrom: addDaysIso(summerEnd, 1), slots: shifted(upper.slots, 15) };
    delete winter.validUntil;
    db.bellSchedules.push(winter);
  }

  // allocation: teachers for the subjects they can teach, starting with the first day of the year
  const change: RowChange = { year, effective: year.start, by, now: now - 60 * 86_400_000, today };
  const date = asOfDate(year, today);
  const infos = divisionsOf(db, year.id);
  const levelOf = (info: { cls: { key: string } }): 'primary' | 'middle' | 'senior' => {
    const n = Number(info.cls.key);
    return n <= 5 ? 'primary' : n <= 8 ? 'middle' : 'senior';
  };
  const designationOf = (staffId: string): string => db.designations.find((d) => d.id === db.staff.find((x) => x.id === staffId)?.designationId)?.name ?? '';
  fillAllocation(db, change, school, year, infos, date, (t, info) => {
    const name = designationOf(t.id);
    const level = levelOf(info);
    if (name === 'PRT Teacher') return level === 'primary';
    if (name === 'TGT Teacher') return level !== 'primary' && !(level === 'senior' && info.cls.key !== '9' && info.cls.key !== '10');
    if (name === 'PGT Teacher') return level === 'senior' || (level === 'middle' && info.cls.key === '8');
    return true;
  });

  // class teachers: the teacher with the most periods in the division who is not yet class teacher; pre-primary from its own teachers
  const taken = new Set<string>();
  const pre = teachers.filter((t) => db.designations.find((d) => d.id === t.designationId)?.name === 'Pre-primary Teacher');
  for (const info of infos) {
    if (info.pre) {
      const t = pre.find((x) => !taken.has(x.id));
      if (t) {
        taken.add(t.id);
        setClassTeacher(db, change, year.id, info.division.id, 'class', t.id);
      }
      continue;
    }
    const state = allocationAt(db, year.id, date);
    const counts = new Map<string, number>();
    for (const req of requirementsOf(db, info.division)) {
      for (const p of partsOf(state, info.division.id, req.subjectId)) if (p.staffId) counts.set(p.staffId, (counts.get(p.staffId) ?? 0) + (p.periods || req.periods));
    }
    const pick = [...counts.entries()].filter(([sid]) => !taken.has(sid) && ['PRT Teacher', 'TGT Teacher', 'PGT Teacher'].includes(designationOf(sid))).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (pick) {
      taken.add(pick[0]);
      setClassTeacher(db, change, year.id, info.division.id, 'class', pick[0]);
    }
  }

  // a few timetables
  const complete = (divisionId: string): boolean => {
    const draft = draftOf(db, divisionId);
    const info = infos.find((i) => i.division.id === divisionId);
    if (!draft || !info) return false;
    const entries = entriesOf(db, draft.id);
    const state = allocationAt(db, year.id, date);
    return requirementsOf(db, info.division).every((req) => partsOf(state, divisionId, req.subjectId).every((p) => entries.filter((e) => e.subjectId === req.subjectId && e.part === p.part).length === p.periods));
  };
  const state = allocationAt(db, year.id, date);
  const ready = infos.filter((i) => !i.pre && requirementsOf(db, i.division).every((req) => partsOf(state, i.division.id, req.subjectId).every((p) => p.staffId)));
  let published = 0;
  let drafts = 0;
  for (const info of ready) {
    if (published >= 4 && drafts >= 2) break;
    fillDivision(db, school, year, info, date, today, now);
    const draft = draftOf(db, info.division.id);
    if (!draft) continue;
    if (published < 4 && complete(info.division.id)) {
      draft.status = 'published';
      draft.version = 1;
      draft.effectiveFrom = year.start;
      draft.publishedBy = by;
      draft.publishedAt = now - 55 * 86_400_000;
      published++;
    } else if (drafts < 2) {
      drafts++;
    } else {
      db.timetableEntries = db.timetableEntries.filter((e) => e.versionId !== draft.id);
      db.timetableVersions.splice(db.timetableVersions.indexOf(draft), 1);
    }
  }

  // one published timetable whose teacher changed after publishing
  const target = infos.find((i) => {
    const v = db.timetableVersions.find((x) => x.divisionId === i.division.id && x.status === 'published');
    return !!v && !i.pre;
  });
  if (target) {
    const eng = subjectId.get('ENG');
    const row = eng ? db.subjectAllocations.find((r) => r.divisionId === target.division.id && r.subjectId === eng && !r.to) : undefined;
    const cur = allocationAt(db, year.id, date);
    const periods = eng ? (cur.periods.get(`${target.division.id}|${eng}`) ?? 0) : 0;
    const other = eng ? teachers.find((t) => t.id !== row?.staffId && t.subjectIds?.includes(eng) && loadOf(cur, t.id) + periods <= limitOf(db, t)) : undefined;
    if (eng && row && other) {
      setSubjectTeacher(db, { ...change, effective: today, reason: 'Long medical leave', now: now - 3 * 86_400_000 }, year.id, target.division.id, eng, 'whole', other.id);
      refreshDraftTeachers(db, year, target.division.id, today, today);
    }
  }
}
