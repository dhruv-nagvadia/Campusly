import { EXAM_SETTINGS_DEFAULTS } from '@/domain/exams';
import type { GradingPresetKey } from '@/domain/exams';
import type { AcademicYearRecord, ExamGroupRecord, MockDb, SchoolRecord, TermFormulaRecord } from './db';
import { dayOf, ensureGroups, groupsOf, type ExamX } from './examCore';
import { attachPreset } from './examGradingService';
import { planPack, writePack } from './examPackService';

/**
 * Demo of Flow 15a-1 (relative to the build day, Current year). Groups for the demo schools. Bopal: CBSE 8-point (Ready) on Classes 3 to 5, 6 to 8 and
 * 9 to 10, Descriptive 3-level (Draft) on Classes 1 to 2, Co-scholastic A to C (Ready) on all four; the starter pack applied to Classes 3 to 5, 6 to 8
 * and 9 to 10 (no dates); formulas: Classes 9 to 10 Term 1 Ready and Term 2 Draft, Classes 6 to 8 Term 1 Ready, Classes 3 to 5 Term 1 Draft with its
 * weights 10 short (so the problem line and the blocked marks entry have an example), Year formulas Draft; Rohan Patel (Administrative Officer) is a
 * named exam cell member for Classes 3 to 5. Satellite: GSEB 9-point (Ready) on Classes 3 to 5, 6 to 8 and 9 to 10, the pack on Classes 6 to 8 only,
 * its Term 1 formula Ready. Thaltej: groups only. No exams in a Closed or Upcoming year.
 */

const currentYear = (db: MockDb, school: SchoolRecord): AcademicYearRecord | undefined => db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');

function ctxOf(db: MockDb, school: SchoolRecord, now: number): ExamX | null {
  const person = db.people.find((p) => p.id === 'per_kiran') ?? db.people[0];
  if (!person) return null;
  return { db, school, person, acc: { kind: 'principal', personId: person.id, personName: person.name, staffId: null, scope: 'all', write: true, viewSetup: true, principal: true, taught: null, roleText: 'Principal' }, now, today: dayOf(now), lock: null };
}

const groupBy = (db: MockDb, school: SchoolRecord, from: string): ExamGroupRecord | undefined => groupsOf(db, school.id).find((g) => g.classKeys[0] === from);

function readyScheme(x: ExamX, y: AcademicYearRecord, key: GradingPresetKey, groupIds: readonly string[]): void {
  for (const gid of groupIds) attachPreset(x, y, key, gid);
  const s = x.db.gradingSchemes.find((v) => v.schoolId === x.school.id && v.yearId === y.id && v.source.presetKey === key);
  if (s) {
    s.status = 'ready';
    s.readyBy = x.person.id;
    s.readyAt = x.now;
  }
}

function packOn(x: ExamX, y: AcademicYearRecord, g: ExamGroupRecord | undefined): void {
  if (!g) return;
  const plan = planPack(x, g, y);
  if (plan.spec) writePack(x, plan);
}

function readyFormula(x: ExamX, y: AcademicYearRecord, g: ExamGroupRecord | undefined, termNo: 1 | 2): TermFormulaRecord | undefined {
  const term = y.terms[termNo - 1];
  const f = g && term && x.db.termFormulas.find((v) => v.schoolId === x.school.id && v.yearId === y.id && v.groupId === g.id && v.kind === 'term' && v.termId === term.id);
  if (f) {
    f.status = 'ready';
    f.readyBy = x.person.id;
    f.readyAt = x.now;
  }
  return f;
}

export function seedExamDemo(db: MockDb, now: number): void {
  for (const school of db.schools) ensureGroups(db, school, (n) => `exg_seed_${school.id}_${n}`);
  const bop = db.schools.find((s) => s.id === 'sch_bop');
  const sat = db.schools.find((s) => s.id === 'sch_sat');
  const kiran = db.people.find((p) => p.id === 'per_kiran');
  if (bop && kiran) {
    const y = currentYear(db, bop);
    const x = ctxOf(db, bop, now);
    if (y && x) {
      const g12 = groupBy(db, bop, '1');
      const g35 = groupBy(db, bop, '3');
      const g68 = groupBy(db, bop, '6');
      const g910 = groupBy(db, bop, '9');
      const main = [g35, g68, g910].filter((g): g is ExamGroupRecord => !!g);
      for (const g of main) packOn(x, y, g);
      readyScheme(x, y, 'cbse_8', main.map((g) => g.id));
      readyScheme(x, y, 'cbse_co_3', [g12, ...main].filter((g): g is ExamGroupRecord => !!g).map((g) => g.id));
      if (g12) attachPreset(x, y, 'descriptive_3', g12.id);
      readyFormula(x, y, g910, 1);
      readyFormula(x, y, g68, 1);
      // Classes 3 to 5, Term 1: the term exam line is 70, so the weights add up to 90 (a draft with a problem)
      const t1 = y.terms[0];
      const short = g35 && t1 && db.termFormulas.find((f) => f.schoolId === bop.id && f.yearId === y.id && f.groupId === g35.id && f.kind === 'term' && f.termId === t1.id);
      const line = short?.lines.find((l) => l.source.kind === 'type_set' && l.source.examType === 'term_exam');
      if (line) line.contributes = 70;
      if (g35) {
        const staff = db.staff.find((s) => s.id === 'BOP-0003');
        const values = { ...EXAM_SETTINGS_DEFAULTS };
        db.examSettings.push({ schoolId: bop.id, values, members: staff ? [{ staffId: staff.id, scope: { kind: 'groups', groupIds: [g35.id] } }] : [], updatedBy: kiran.id, updatedAt: now - 20 * 86_400_000 });
      }
    }
  }
  if (sat) {
    const y = currentYear(db, sat);
    const x = ctxOf(db, sat, now);
    if (y && x) {
      const g35 = groupBy(db, sat, '3');
      const g68 = groupBy(db, sat, '6');
      const g910 = groupBy(db, sat, '9');
      packOn(x, y, g68);
      readyScheme(x, y, 'gseb_9', [g35, g68, g910].filter((g): g is ExamGroupRecord => !!g).map((g) => g.id));
      readyFormula(x, y, g68, 1);
    }
  }
}
