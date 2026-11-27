import type { UnitInputDto } from '@/api/dto/syllabus';
import { addDaysIso } from '@/domain/academic';
import type { ClassKey } from '@/domain/school';
import type { AcademicYearRecord, ClassRecord, MockDb, SchoolRecord, SyllabusRecord } from './db';
import { HttpError } from './http';
import { syllabusAccess, type SylX } from './syllabusAccess';
import { classSlots, divisionsOfSlot, teacherOf } from './syllabusCore';
import { raiseRequest, setLock, spreadPlan } from './syllabusPlanService';
import { publish, saveStructure, startSyllabus, type SylContext } from './syllabusService';

/**
 * Demo of Flow 14c-1 on Demo School Bopal, made by the real services so the numbers follow the rules. Class 7 Mathematics and Class 6
 * Mathematics are Published from the board starter lists; Class 7 Mathematics has planned dates in every division (spread evenly by the
 * Principal), Term 1 is locked by Coordinator Anjali Mehta, and the 7-A teacher has one date-change request waiting. Class 6 Mathematics is
 * spread for 6-A only, so the other divisions show "No plan". Class 9 Science is a Draft from the starter list, Class 8 Mathematics is a
 * Draft made by hand with a chapter that still has no periods (the Publish checklist has something to show). Teachers are found from the
 * allocation, so the seed does nothing for a division without a teacher.
 */

const DEMO_SCHOOL = 'sch_bop';
const HOUR = 3_600_000;

interface Ctx {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  now: number;
  today: string;
}

/** The seed keeps going when one step is refused by a rule (a missing teacher, a date outside the year); anything else is a bug. */
function attempt<T>(step: () => T): T | undefined {
  try {
    return step();
  } catch (e) {
    if (e instanceof HttpError) return undefined;
    throw e;
  }
}

const xFor = (c: Ctx, personId: string, role: string): SylX | null => {
  const person = c.db.people.find((p) => p.id === personId);
  const assignment = c.db.assignments.find((a) => a.personId === personId && a.roleKey === role && a.schoolId === c.school.id);
  if (!person || !assignment) return null;
  return { db: c.db, school: c.school, person, acc: syllabusAccess({ kind: 'school', assignment, person, db: c.db, today: c.today }, c.school), now: c.now, today: c.today, lock: null };
};

const classOf = (c: Ctx, key: ClassKey): ClassRecord | undefined => c.db.classes.find((v) => v.schoolId === c.school.id && v.yearId === c.year.id && v.key === key);

function slotOf(c: Ctx, key: ClassKey, code: string): { cls: ClassRecord; subjectId: string; stream: string } | undefined {
  const cls = classOf(c, key);
  const subject = c.db.subjects.find((s) => s.schoolId === c.school.id && s.code === code);
  const slot = cls && subject ? classSlots(c.db, cls).find((s) => s.subjectId === subject.id && s.stream === '') : undefined;
  return cls && subject && slot ? { cls, subjectId: subject.id, stream: '' } : undefined;
}

/** First half of the units in Term 1, the rest in Term 2 (the starter lists carry no terms). */
function splitTerms(c: Ctx, syl: SyllabusRecord): void {
  const [t1, t2] = c.year.terms;
  if (!t1) return;
  const half = Math.ceil(syl.units.length / 2);
  syl.units.forEach((u, i) => {
    u.termId = i < half ? t1.id : (t2?.id ?? t1.id);
  });
}

function startFrom(c: Ctx, x: SylX, key: ClassKey, code: string, templateId: string, clientRequestId: string): SyllabusRecord | undefined {
  const s = slotOf(c, key, code);
  if (!s) return undefined;
  const out = attempt(() => startSyllabus(x, { classId: s.cls.id, stream: s.stream, subjectId: s.subjectId, source: 'template', templateId, clientRequestId }));
  const syl = out && c.db.syllabi.find((v) => v.id === out.syllabusId);
  if (syl) splitTerms(c, syl);
  return syl;
}

const ctxOf = (c: Ctx, syl: SyllabusRecord, cls: ClassRecord): SylContext => ({ syl, cls, year: c.year });

/** Spread the division-subject (and the other divisions of the class) from today to the planned finish date, confirming what the check warns about. */
function spread(c: Ctx, x: SylX, syl: SyllabusRecord, cls: ClassRecord, only?: string): void {
  const divisions = divisionsOfSlot(c.db, cls, syl.stream).filter((d) => (!only || d.name === only) && teacherOf(c.db, d.id, syl.subjectId, c.today));
  const [first, ...rest] = divisions;
  if (!first) return;
  const body = { apply: false, alsoDivisionIds: rest.map((d) => d.id), clientRequestId: `seed-${syl.id}-${only ?? 'all'}` };
  const preview = attempt(() => spreadPlan(x, first.id, syl.subjectId, body));
  if (!preview) return;
  attempt(() => spreadPlan(x, first.id, syl.subjectId, { ...body, apply: true, acknowledged: preview.divisions.flatMap((d) => d.warnings.map((w) => w.key)) }));
}

export function seedSyllabusDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!school || !year) return;
  const today = new Date(now + 5.5 * HOUR).toISOString().slice(0, 10);
  const c: Ctx = { db, school, year, now, today: today > year.end ? year.end : today };
  const principal = xFor(c, 'per_kiran', 'principal');
  const coordinator = xFor(c, 'per_anjali', 'coordinator');
  if (!principal) return;

  // Class 7 Mathematics: Published, planned in every division, Term 1 locked, one request waiting
  const m7 = startFrom(c, principal, '7', 'MAT', 'tpl_cbse_7_mat', 'seed-m7');
  const cls7 = classOf(c, '7');
  if (m7 && cls7) {
    const ctx = ctxOf(c, m7, cls7);
    attempt(() => publish(principal, ctx));
    spread(c, principal, m7, cls7);
    const first = c.year.terms[0];
    if (coordinator && first && m7.status === 'published') {
      attempt(() => setLock(coordinator, { classId: cls7.id, subjectId: m7.subjectId, stream: m7.stream, termId: first.id, locked: true }));
      const a = divisionsOfSlot(db, cls7, m7.stream).find((d) => teacherOf(db, d.id, m7.subjectId, c.today));
      const teacher = a ? teacherOf(db, a.id, m7.subjectId, c.today) : null;
      const tx = teacher ? xFor(c, teacher.personId, 'teacher') : null;
      const row = a ? db.chapterPlans.find((r) => r.syllabusId === m7.id && r.divisionId === a.id && r.start && r.end) : undefined;
      const unit = m7.units.find((u) => u.termId === first.id);
      const chapter = unit?.chapters.find((ch) => ch.id === row?.chapterId);
      if (a && tx && row?.start && row.end && chapter) {
        attempt(() =>
          raiseRequest(tx, {
            divisionId: a.id,
            subjectId: m7.subjectId,
            chapterId: chapter.id,
            start: addDaysIso(row.start as string, 7) > year.end ? (row.start as string) : addDaysIso(row.start as string, 7),
            end: addDaysIso(row.end as string, 7) > year.end ? (row.end as string) : addDaysIso(row.end as string, 7),
            reason: 'Unit test moved, need a week more for revision',
            clientRequestId: 'seed-pcr-1',
          }),
        );
      }
    }
  }

  // Class 6 Mathematics: Published, planned for 6-A only
  const m6 = startFrom(c, principal, '6', 'MAT', 'tpl_cbse_6_mat', 'seed-m6');
  const cls6 = classOf(c, '6');
  if (m6 && cls6) {
    attempt(() => publish(principal, ctxOf(c, m6, cls6)));
    if (m6.status === 'published') spread(c, principal, m6, cls6, 'A');
  }

  // Class 9 Science: a Draft from the starter list
  startFrom(c, principal, '9', 'SCI', 'tpl_cbse_9_sci', 'seed-s9');

  // Class 8 Mathematics: a Draft by hand, one chapter without periods
  const s8 = slotOf(c, '8', 'MAT');
  if (s8) {
    const out = attempt(() => startSyllabus(principal, { classId: s8.cls.id, stream: s8.stream, subjectId: s8.subjectId, source: 'manual', clientRequestId: 'seed-m8' }));
    const syl = out && db.syllabi.find((v) => v.id === out.syllabusId);
    if (syl) {
      const units: UnitInputDto[] = [
        {
          name: 'Number system',
          termId: year.terms[0]?.id ?? null,
          chapters: [
            { name: 'Rational numbers', periods: 12, topics: [{ name: 'Properties' }, { name: 'Number line' }], outcomes: [{ text: 'Compare and order rational numbers' }] },
            { name: 'Exponents and powers', periods: 10, topics: [{ name: 'Laws of exponents' }], outcomes: [] },
          ],
        },
        { name: 'Algebra', termId: year.terms[1]?.id ?? year.terms[0]?.id ?? null, chapters: [{ name: 'Algebraic expressions', periods: null, topics: [], outcomes: [] }] },
      ];
      attempt(() => saveStructure(principal, ctxOf(c, syl, s8.cls), { units, clientRequestId: 'seed-m8-save' }));
    }
  }
}
