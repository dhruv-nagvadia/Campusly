import { addDaysIso, addMonthsIso, defaultSaturdayRule, defaultTerms, nextDivisionName, weekdaysOf, yearName, type SaturdayRule } from '@/domain/academic';
import { hasStreams, streamsOf } from '@/domain/boardPack';
import { templateHolidays } from '@/domain/holidayTemplate';
import type { ClassKey } from '@/domain/school';
import type { RoomType } from '@/domain/academic';
import { id } from '@/lib/ids';
import { addClass, loadSubjectPack, profileClasses, subjectPairs, syncSchoolYear } from './academicService';
import type { AcademicYearRecord, ClassRecord, MockDb, RoomRecord, SchoolRecord } from './db';

/**
 * Demo data for flow 6: academic years, calendars, classes, divisions, subjects with their periods and
 * rooms of the demo schools. Deterministic apart from record ids. Bopal is the full example (28
 * divisions, a closed year, the current year and an upcoming one); Sample Vidya School has no rooms, so
 * the empty state can be seen; Example Public School has no year at all.
 */

type Tables = Pick<
  MockDb,
  'academicYears' | 'holidays' | 'schoolEvents' | 'classes' | 'divisions' | 'subjects' | 'classSubjects' | 'electiveGroups' | 'divisionOverrides' | 'rooms'
>;

const istDay = (now: number): string => new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** First day of the academic year that contains `today`. */
function currentStart(today: string, startMonth: number): string {
  const y = Number(today.slice(0, 4));
  const mm = String(startMonth).padStart(2, '0');
  return `${y}-${mm}-01` <= today ? `${y}-${mm}-01` : `${y - 1}-${mm}-01`;
}

function makeYear(school: SchoolRecord, start: string, status: AcademicYearRecord['status'], rule: SaturdayRule, now: number): AcademicYearRecord {
  const end = addDaysIso(addMonthsIso(start, 12), -1);
  return {
    id: `yr_${school.code.toLowerCase()}_${start.slice(0, 4)}`,
    orgId: school.orgId,
    schoolId: school.id,
    name: yearName(start),
    start,
    end,
    status,
    terms: defaultTerms(start, end).map((t, i) => ({ id: `trm_${school.code.toLowerCase()}_${start.slice(0, 4)}_${i + 1}`, ...t })),
    workingDays: weekdaysOf(school.workingDays),
    saturdayRule: rule,
    ...(status === 'closed' ? { closedBy: 'Kiran Desai', closedAt: now - 200 * 86_400_000 } : {}),
    ...(status === 'current' ? { madeCurrentAt: now - 190 * 86_400_000 } : {}),
    createdBy: 'Kiran Desai',
    createdAt: now - 380 * 86_400_000,
  };
}

/** Spreads `total` students over divisions by capacity, never above capacity; the sum is exact. */
function spread(total: number, capacities: number[]): number[] {
  const cap = capacities.reduce((a, b) => a + b, 0);
  if (total <= 0 || cap === 0) return capacities.map(() => 0);
  const out = capacities.map((c) => Math.min(c, Math.floor((c * total) / cap)));
  let left = total - out.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0 && i < 10_000; i++) {
    const k = i % out.length;
    if ((out[k] ?? 0) < (capacities[k] ?? 0)) {
      out[k] = (out[k] ?? 0) + 1;
      left--;
    }
  }
  return out;
}

/** Extra divisions per class key (the classes have "A"); Classes 11 and 12 keep the listed streams. */
interface Layout {
  extra: Partial<Record<ClassKey, number>>;
  streams?: Partial<Record<'11' | '12', string[]>>;
}

function buildYear(tables: Tables, school: SchoolRecord, year: AcademicYearRecord, layout: Layout, students: number): ClassRecord[] {
  const subjects = loadSubjectPack(tables, school, profileClasses(school.ranges));
  const created: ClassRecord[] = [];
  for (const entry of profileClasses(school.ranges)) {
    const cls = addClass(tables, school, year, entry, subjects);
    created.push(cls);
    if (hasStreams(entry.key)) {
      const keep = layout.streams?.[entry.key as '11' | '12'];
      if (keep) {
        const drop = streamsOf(entry.board).map((s) => s.key).filter((k) => !keep.includes(k));
        for (const k of drop) {
          tables.divisions.splice(0, tables.divisions.length, ...tables.divisions.filter((d) => !(d.classId === cls.id && d.stream === k)));
          tables.classSubjects.splice(0, tables.classSubjects.length, ...tables.classSubjects.filter((cs) => !(cs.classId === cls.id && cs.stream === k)));
          tables.electiveGroups.splice(0, tables.electiveGroups.length, ...tables.electiveGroups.filter((g) => !(g.classId === cls.id && g.stream === k)));
        }
        const names: string[] = [];
        for (const d of tables.divisions.filter((x) => x.classId === cls.id)) {
          d.name = nextDivisionName(names);
          names.push(d.name);
        }
      }
    } else {
      const more = layout.extra[entry.key] ?? 0;
      const names = ['A'];
      for (let i = 0; i < more; i++) {
        const name = nextDivisionName(names);
        names.push(name);
        const first = tables.divisions.find((d) => d.classId === cls.id);
        tables.divisions.push({ id: id('div'), schoolId: school.id, yearId: year.id, classId: cls.id, name, capacity: first?.capacity ?? 40, enrolled: 0 });
      }
    }
  }
  const mine = tables.divisions.filter((d) => d.yearId === year.id);
  const counts = spread(students, mine.map((d) => d.capacity));
  mine.forEach((d, i) => {
    d.enrolled = counts[i] ?? 0;
  });
  return created;
}

function addRooms(tables: Tables, school: SchoolRecord, classrooms: number, specials: [string, RoomType, string, number][]): RoomRecord[] {
  const floors = ['Ground floor', 'First floor', 'Second floor'];
  const rooms: RoomRecord[] = [];
  for (let i = 0; i < classrooms; i++) {
    const floor = floors[Math.floor(i / 10) % floors.length] ?? 'Ground floor';
    rooms.push({ id: id('room'), schoolId: school.id, name: `Room ${String(101 + i + Math.floor(i / 10) * 90)}`, type: 'classroom', floor, capacity: i < 4 ? 30 : 45, canBeHome: true, status: 'in_use' });
  }
  for (const [name, type, floor, capacity] of specials) {
    rooms.push({ id: id('room'), schoolId: school.id, name, type, floor, capacity, canBeHome: false, status: 'in_use' });
  }
  tables.rooms.push(...rooms);
  return rooms;
}

/** Gives the divisions of a year the classrooms, in order. */
function assignRooms(tables: Tables, yearIds: string[], rooms: RoomRecord[]): void {
  const classrooms = rooms.filter((r) => r.canBeHome);
  for (const yearId of yearIds) {
    tables.divisions
      .filter((d) => d.yearId === yearId)
      .forEach((d, i) => {
        const room = classrooms[i];
        if (room) d.roomId = room.id;
      });
  }
}

function calendar(tables: Tables, year: AcademicYearRecord): void {
  for (const h of templateHolidays(year.start, year.end)) {
    tables.holidays.push({ id: id('hol'), yearId: year.id, date: h.date, name: h.name, type: h.type, source: 'template' });
  }
  const at = (months: number, day: number): string => `${addMonthsIso(year.start, months).slice(0, 8)}${String(day).padStart(2, '0')}`;
  tables.holidays.push({ id: id('hol'), yearId: year.id, date: at(5, 15), name: 'School foundation day', type: 'school', source: 'manual' });
  tables.schoolEvents.push(
    { id: id('evt'), yearId: year.id, name: 'Sports Day', date: at(7, 12), note: 'Whole school at the ground', noTeaching: true },
    { id: id('evt'), yearId: year.id, name: 'Parent-teacher meeting', date: at(5, 22), noTeaching: false },
    { id: id('evt'), yearId: year.id, name: 'Annual Day', date: at(10, 20), noTeaching: true },
  );
}

export function seedAcademic(now: number, schools: SchoolRecord[]): Tables {
  const today = istDay(now);
  const tables: Tables = {
    academicYears: [],
    holidays: [],
    schoolEvents: [],
    classes: [],
    divisions: [],
    subjects: [],
    classSubjects: [],
    electiveGroups: [],
    divisionOverrides: [],
    rooms: [],
  };
  const byId = new Map(schools.map((s) => [s.id, s]));

  const withYears = (schoolId: string, layout: Layout, opts: { prior: boolean; next: boolean; rule?: SaturdayRule; rooms?: [number, [string, RoomType, string, number][]] }) => {
    const school = byId.get(schoolId);
    if (!school) return;
    const rule = opts.rule ?? defaultSaturdayRule(school.workingDays);
    const start = currentStart(today, school.yearStartMonth);
    const years: AcademicYearRecord[] = [];
    if (opts.prior) years.push(makeYear(school, addMonthsIso(start, -12), 'closed', rule, now));
    const current = makeYear(school, start, 'current', rule, now);
    years.push(current);
    if (opts.next) years.push(makeYear(school, addMonthsIso(start, 12), 'upcoming', rule, now));
    tables.academicYears.push(...years);
    for (const y of years) if (y.status !== 'upcoming') calendar(tables, y);
    for (const y of years) if (y.status !== 'upcoming') buildYear(tables, school, y, layout, y.status === 'closed' ? Math.round(school.counts.students * 0.94) : school.counts.students);
    if (opts.rooms) {
      const rooms = addRooms(tables, school, opts.rooms[0], opts.rooms[1]);
      assignRooms(tables, years.filter((y) => y.status !== 'upcoming').map((y) => y.id), rooms);
    }
    school.loaded.subjects = subjectPairs(tables, school.id, current.id);
    syncSchoolYear(tables, school);
  };

  withYears(
    'sch_bop',
    { extra: { '1': 1, '2': 1, '3': 1, '4': 1, '5': 1, '6': 1, '7': 1, '8': 1, '9': 1, '10': 1 }, streams: { '11': ['science_pcm', 'science_pcb', 'commerce'], '12': ['science_pcm', 'commerce'] } },
    {
      prior: true,
      next: true,
      rule: 'second_fourth_off',
      rooms: [
        28,
        [
          ['Physics Lab', 'lab', 'First floor', 40],
          ['Chemistry Lab', 'lab', 'First floor', 40],
          ['Biology Lab', 'lab', 'First floor', 40],
          ['Computer Lab 1', 'computer_lab', 'Second floor', 40],
          ['Computer Lab 2', 'computer_lab', 'Second floor', 40],
          ['Library', 'library', 'Ground floor', 60],
          ['Assembly Hall', 'hall', 'Ground floor', 600],
          ['Playground', 'ground', 'Ground floor', 1000],
        ],
      ],
    },
  );
  withYears('sch_sat', { extra: { '1': 1, '3': 1, '5': 1, '7': 1 } }, { prior: true, next: false, rooms: [15, [['Library', 'library', 'Ground floor', 50]]] });
  withYears('sch_dst', { extra: {} }, { prior: false, next: false, rooms: [10, [['Playground', 'ground', 'Ground floor', 400]]] });
  withYears('sch_svs', { extra: { '1': 1, '2': 1 } }, { prior: false, next: false });

  return tables;
}
