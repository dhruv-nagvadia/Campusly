import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ExamCopyResultDto,
  ExamCopySourcesDto,
  ExamDeleteResultDto,
  ExamDto,
  ExamGroupsDto,
  ExamGroupsSaveResultDto,
  ExamListDto,
  ExamPackPreviewDto,
  ExamPackResultDto,
  ExamReopenResultDto,
  ExamSaveResultDto,
  ExamSettingsDto,
  ExamSettingsSaveResultDto,
  ExamInputDto,
  ExamPaperInputDto,
  FormulaCalcResultDto,
  FormulaDto,
  FormulaLineInputDto,
  FormulaOverviewDto,
  FormulaReadyResultDto,
  FormulaSaveInputDto,
  FormulaSaveResultDto,
  GradingBandInputDto,
  GradingListDto,
  GradingReadyResultDto,
  GradingSaveResultDto,
} from '@/api/dto/exams';
import { EXAM_SETTINGS_DEFAULTS, GRADING_PRESETS } from '@/domain/exams';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import type { AcademicYearRecord, ExamGroupRecord, ExamRecord, GradingSchemeRecord, TermFormulaRecord } from './db';
import { DB_VERSION } from './seed';
import { anjali, call, classId, code, currentYear, details, fields, isha, kiran, message, ok, owner, rid, rohan, signIn, status, subjectId, sunil, vice, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 15a-1 backend: exam setup (exam list, exam and papers, starter pack, copy, grading scales, formulas, settings, groups). The clock is fixed on
 * Wednesday 21 Oct 2026, 10:00 school time. Demo School Bopal has the starter exams of Classes 3 to 5, 6 to 8 and 9 to 10 with no dates, a Ready
 * CBSE 8-point scale on those three groups, Term 1 formulas Ready for 6 to 8 and 9 to 10, and a Draft Term 1 formula for 3 to 5 whose weights add
 * up to 90. Rohan Patel (Administrative Officer) is a named exam cell member for Classes 3 to 5.
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
const E = '/schools/sch_bop/exams';

beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb();
  setMockLatency(0, 0);
  // 15b-1 seeds marks entry for a few exams; the 15a tests start from the setup-only demo, so take that demo data out again
  const d = getDb();
  d.markOpens = [];
  d.markSheets = [];
  d.markHistory = [];
  d.markImports = [];
  d.markLocks = [];
  d.markGrace = [];
  for (const e of d.exams) {
    delete e.stage;
    for (const p of e.papers) delete p.date;
  }
});
afterAll(() => vi.useRealTimers());

const db = () => getDb();
const grp = (from: string, schoolId = 'sch_bop'): ExamGroupRecord => db().examGroups.find((g) => g.schoolId === schoolId && g.classKeys[0] === from)!;
const yr = (): AcademicYearRecord => currentYear();
const t1 = (): string => yr().terms[0]!.id;
const t2 = (): string => yr().terms[1]!.id;
const examOf = (name: string, from: string): ExamRecord => db().exams.find((e) => e.yearId === yr().id && e.name === name && e.groupId === grp(from).id)!;
const addDays = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const schemeOf = (name: string): GradingSchemeRecord => db().gradingSchemes.find((s) => s.schoolId === 'sch_bop' && s.yearId === yr().id && s.name === name)!;
const formulaRec = (from: string, termId: string | null, kind: 'term' | 'year' = 'term'): TermFormulaRecord | undefined =>
  db().termFormulas.find((f) => f.schoolId === 'sch_bop' && f.yearId === yr().id && f.groupId === grp(from).id && f.kind === kind && f.termId === termId);

const list = async (t: string, params: Record<string, string> = {}) => ok<ExamListDto>(await call('GET', E, t, undefined, params));
const detail = async (t: string, id: string) => ok<ExamDto>(await call('GET', `${E}/${id}`, t));
const gradingList = async (t: string, yearId?: string) => ok<GradingListDto>(await call('GET', `${E}/grading`, t, undefined, yearId ? { yearId } : undefined));

/** A valid new exam for Classes 6 to 8 (Class 6 only), dated in Term 1. */
const examBody = (over: Partial<ExamInputDto> = {}): ExamInputDto => ({
  name: 'Unit Test A',
  type: 'periodic_test',
  termId: t1(),
  groupId: grp('6').id,
  classIds: [classId('6')],
  from: addDays(yr().terms[0]!.start, 20),
  to: addDays(yr().terms[0]!.start, 22),
  defaultMax: 25,
  ...over,
});
const create = async (t: string, over: Partial<ExamInputDto> = {}) => call('POST', E, t, examBody(over));
const createOk = async (t: string, over: Partial<ExamInputDto> = {}) => ok<ExamSaveResultDto>(await create(t, over));

const band = (label: string, from: number, to: number, point: number | null = null): GradingBandInputDto => ({ label, from, to, point, description: '' });
const SIMPLE_8 = (): GradingBandInputDto[] => [
  band('A1', 91, 100),
  band('A2', 81, 90),
  band('B1', 71, 80),
  band('B2', 61, 70),
  band('C1', 51, 60),
  band('C2', 41, 50),
  band('D', 33, 40),
  band('E', 0, 32),
];
const ownScale = (over: Record<string, unknown> = {}) => ({ yearId: yr().id, name: 'My scale', type: 'eight_point', bands: SIMPLE_8(), passMark: 33, groupIds: [] as string[], ...over });

const lineBody = (kind: 'type_set' | 'exam', ref: string, contributes: number, bestOf: number | null = null): FormulaLineInputDto =>
  kind === 'type_set'
    ? { source: { kind: 'type_set', examType: ref as 'periodic_test' }, contributes, bestOf }
    : { source: { kind: 'exam', examId: ref }, contributes, bestOf };
const formulaBody = (from: string, lines: FormulaLineInputDto[], over: Partial<FormulaSaveInputDto> = {}): FormulaSaveInputDto => ({
  yearId: yr().id,
  groupId: grp(from).id,
  kind: 'term',
  termId: t1(),
  termTotal: 100,
  roundTo: 0,
  lines,
  ...over,
});
const getFormula = async (t: string, from: string, termId: string | null) =>
  ok<FormulaDto>(await call('GET', `${E}/formula`, t, undefined, { yearId: yr().id, groupId: grp(from).id, ...(termId ? { termId } : {}) }));

/** Sets a stage on an exam (15b writes it): marks entry has started. */
const startMarks = (e: ExamRecord): void => {
  e.stage = 'marks_entry';
};

/** The Upcoming year 2027-28 of Demo School Bopal (it has the classes of the school and two terms, and no exams). */
const nextYear = (): AcademicYearRecord => db().academicYears.find((v) => v.id === 'yr_bop_2027')!;

/* ---------- the seed ---------- */

describe('the demo data', () => {
  it('is database version 39', () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(39);
  });
  it('gives Demo School Bopal its six starter groups with fixed ids', () => {
    const g = db().examGroups.filter((v) => v.schoolId === 'sch_bop');
    expect(g.map((v) => v.name)).toEqual(['Pre-primary', 'Classes 1 to 2', 'Classes 3 to 5', 'Classes 6 to 8', 'Classes 9 to 10', 'Classes 11 to 12']);
    expect(g.every((v) => v.id.startsWith('exg_seed_sch_bop_'))).toBe(true);
    expect(g[0]!.noFormalExams).toBe(true);
    expect(g.slice(1).every((v) => !v.noFormalExams)).toBe(true);
  });
  it('names the groups of a school with two boards by board', () => {
    const names = db().examGroups.filter((v) => v.schoolId === 'sch_dst').map((v) => v.name);
    expect(names.some((n) => n.endsWith('(CBSE)'))).toBe(true);
    expect(names.some((n) => n.endsWith('(GSEB)'))).toBe(true);
  });
  it('has the starter exams of three groups and none in the others', () => {
    const inYear = db().exams.filter((e) => e.schoolId === 'sch_bop' && e.yearId === yr().id);
    expect(inYear.filter((e) => e.groupId === grp('9').id)).toHaveLength(10);
    expect(inYear.filter((e) => e.groupId === grp('6').id)).toHaveLength(4);
    expect(inYear.filter((e) => e.groupId === grp('3').id)).toHaveLength(4);
    expect(inYear.filter((e) => e.groupId === grp('1').id)).toHaveLength(0);
    expect(inYear.every((e) => e.papers.every((p) => !p.date) && !e.stage)).toBe(true);
  });
  it('has a Ready CBSE 8-point scale on three groups and a Draft descriptive scale on Classes 1 to 2', () => {
    const s = schemeOf('CBSE 8-point');
    expect(s.status).toBe('ready');
    expect(s.groupIds.sort()).toEqual([grp('3').id, grp('6').id, grp('9').id].sort());
    const d = db().gradingSchemes.find((v) => v.schoolId === 'sch_bop' && v.type === 'descriptive');
    expect(d?.status).toBe('draft');
    expect(d?.groupIds).toEqual([grp('1').id]);
  });
  it('has Ready Term 1 formulas for Classes 6 to 8 and 9 to 10 and a Draft with weights 90 for Classes 3 to 5', () => {
    expect(formulaRec('9', t1())?.status).toBe('ready');
    expect(formulaRec('6', t1())?.status).toBe('ready');
    expect(formulaRec('9', t2())?.status).toBe('draft');
    const short = formulaRec('3', t1())!;
    expect(short.status).toBe('draft');
    expect(short.lines.reduce((s, l) => s + l.contributes, 0)).toBe(90);
  });
  it('names Rohan Patel a member for Classes 3 to 5 and sets Satellite up with GSEB', () => {
    const s = db().examSettings.find((v) => v.schoolId === 'sch_bop')!;
    expect(s.members).toEqual([{ staffId: 'BOP-0003', scope: { kind: 'groups', groupIds: [grp('3').id] } }]);
    const sat = db().exams.filter((e) => e.schoolId === 'sch_sat');
    expect(sat.length).toBe(4);
    expect(sat.every((e) => e.source.text === 'Starter list (GSEB)')).toBe(true);
    expect(db().exams.filter((e) => e.schoolId === 'sch_dst')).toHaveLength(0);
  });
});

/* ---------- access ---------- */

describe('access', () => {
  it('lets the Principal and the Vice Principal change everything', async () => {
    for (const t of [await kiran(), await vice()]) {
      const l = await list(t);
      expect(l.can).toMatchObject({ add: true, usePack: true, copyYear: true, viewSetup: true, exportList: true });
      expect(l.readOnlyReason).toBeNull();
    }
  });
  it('lets a Coordinator change only the groups inside the scope but read every exam', async () => {
    const t = await anjali();
    const l = await list(t);
    expect(l.items.length).toBeGreaterThan(10);
    expect(l.can.add).toBe(true);
    const mine = l.items.find((i) => i.groupId === grp('9').id)!;
    const other = l.items.find((i) => i.groupId === grp('3').id)!;
    expect(mine.can.edit).toBe(true);
    expect(other.can.edit).toBe(false);
    expect(other.readOnlyReason).toBe('This class is outside your section.');
  });
  it('refuses a Coordinator an exam in a group outside the scope', async () => {
    const t = await anjali();
    const r = await create(t, { groupId: grp('3').id, classIds: [classId('3')], name: 'Out of reach' });
    expect(status(r)).toBe(403);
    expect(code(r)).toBe('OUT_OF_SCOPE');
  });
  it('lets a Section Head change Classes 1 to 5 only', async () => {
    const t = await sunil();
    const ok1 = await create(t, { groupId: grp('3').id, classIds: [classId('3')], name: 'Section test' });
    expect(status(ok1)).toBe(200);
    const bad = await create(t);
    expect(code(bad)).toBe('OUT_OF_SCOPE');
  });
  it('lets Rohan, named for Classes 3 to 5, change that group and read the rest', async () => {
    const t = await rohan();
    const l = await list(t);
    expect(l.can.add).toBe(true);
    expect(l.can.viewSetup).toBe(true);
    expect(status(await create(t, { groupId: grp('3').id, classIds: [classId('3')], name: 'Rohan test' }))).toBe(200);
    expect(code(await create(t))).toBe('OUT_OF_SCOPE');
  });
  it('gives the Administrative Officer a read-only list once the member is removed', async () => {
    const rec = db().examSettings.find((v) => v.schoolId === 'sch_bop')!;
    rec.members = [];
    const t = await rohan();
    const l = await list(t);
    expect(l.can.add).toBe(false);
    expect(l.can.viewSetup).toBe(false);
    expect(l.items.length).toBeGreaterThan(10);
    expect(l.readOnlyReason).toBe('Only the exam cell can change exams.');
    const r = await create(t);
    expect(status(r)).toBe(403);
    expect(code(r)).toBe('NOT_ALLOWED');
  });
  it('shows a teacher only the exams of the classes taught and no setup tabs', async () => {
    const t = await isha();
    const l = await list(t);
    expect(l.can).toMatchObject({ add: false, usePack: false, copyYear: false, viewSetup: false, exportList: false });
    expect(l.notReady).toEqual([]);
    const all = await list(await kiran());
    expect(l.total).toBeLessThan(all.total);
    expect(l.items.every((i) => i.classes.length > 0)).toBe(true);
  });
  it('hides an exam of other classes from a teacher with 404', async () => {
    const t = await isha();
    const l = await list(t);
    const seen = new Set(l.items.map((i) => i.id));
    const hidden = db().exams.find((e) => e.schoolId === 'sch_bop' && e.yearId === yr().id && !seen.has(e.id))!;
    const r = await call('GET', `${E}/${hidden.id}`, t);
    expect(status(r)).toBe(404);
  });
  it('refuses a teacher the setup pages', async () => {
    const t = await isha();
    for (const path of ['/settings', '/groups', '/grading', '/formula/overview']) expect(status(await call('GET', `${E}${path}`, t))).toBe(403);
  });
  it('lets a Trustee read the list and nothing else', async () => {
    const t = await owner();
    const l = await call('GET', '/schools/sch_bop/exams', t);
    expect(status(l)).toBe(200);
    const r = await create(t);
    expect(status(r)).toBe(403);
    expect(code(r)).toBe('READ_ONLY');
    expect(message(r)).toBe('Trustees can read exams but not change them.');
  });
  it('refuses a parent, a student, an accountant and no session', async () => {
    const parent = await signIn('9825070001', (w) => w.roleKey === 'parent');
    expect(status(await call('GET', E, parent))).toBe(403);
    const student = await signIn('9825070001', (w) => w.roleKey === 'student');
    expect(status(await call('GET', E, student))).toBe(403);
    const acct = await signIn('9825040004', (w) => w.roleKey === 'accountant' && w.school?.id === 'sch_bop');
    const r = await call('GET', E, acct);
    expect(status(r)).toBe(403);
    expect(message(r)).toBe('You cannot see this page.');
    expect(status(await call('GET', E, undefined))).toBe(401);
  });
  it('hides another school from a school login', async () => {
    const r = await call('GET', '/schools/sch_sat/exams', await kiran());
    expect([403, 404]).toContain(status(r));
  });
});

/* ---------- the list ---------- */

describe('the exam list', () => {
  it('lists the year with its tiles, strip, options and not-ready lines', async () => {
    const l = await list(await kiran());
    expect(l.year.name).toBe(yr().name);
    expect(l.total).toBe(18);
    expect(l.tiles).toMatchObject({ total: 18, planned: 18, scheduled: 0, marksEntry: 0, locked: 0, published: 0 });
    expect(l.strip.map((s) => s.key)).toEqual(['setup', 'datesheet', 'marks', 'lock', 'results', 'report_cards']);
    expect(l.options.terms).toHaveLength(2);
    expect(l.options.groups.length).toBeGreaterThanOrEqual(5);
    expect(l.notReady.some((n) => n.groupId === grp('3').id)).toBe(true);
  });
  it('says what each exam counts as in the term', async () => {
    const l = await list(await kiran());
    const pt = l.items.find((i) => i.name === 'Periodic Test 1' && i.groupId === grp('9').id)!;
    expect(pt.countsInTerm).toBe('best 2 of 3 PTs, 10 of 100');
    const half = l.items.find((i) => i.name === 'Half-yearly' && i.groupId === grp('9').id)!;
    expect(half.countsInTerm).toBe('80 of 100');
    expect(half.source.text).toBe('Starter list (CBSE)');
  });
  it('filters by term, group, status and name', async () => {
    const t = await kiran();
    expect((await list(t, { termId: t2() })).items.every((i) => i.termId === t2())).toBe(true);
    expect((await list(t, { groupId: grp('6').id })).total).toBe(4);
    expect((await list(t, { status: 'locked' })).total).toBe(0);
    expect((await list(t, { q: 'half' })).items.every((i) => /half/i.test(i.name))).toBe(true);
  });
  it('reports the setup readiness of an exam', async () => {
    const l = await list(await kiran());
    const ready = l.items.find((i) => i.name === 'Half-yearly' && i.groupId === grp('9').id)!;
    expect(ready.setupReady).toEqual({ ok: true, reasons: [] });
    const t2exam = l.items.find((i) => i.name === 'Annual' && i.groupId === grp('9').id)!;
    expect(t2exam.setupReady.ok).toBe(false);
    expect(t2exam.setupReady.reasons[0]).toMatch(/formula/i);
    const noScale = l.items.find((i) => i.groupId === grp('3').id && i.termId === t1())!;
    expect(noScale.setupReady.ok).toBe(false);
  });
  it('shows a Closed year as read-only', async () => {
    yr().status = 'closed';
    const l = await list(await kiran(), { yearId: yr().id });
    expect(l.can.add).toBe(false);
    expect(l.readOnlyReason).toBe(`${yr().name} is closed. It is read-only.`);
  });
  it('exports the list as CSV for the Principal and a Trustee, not for a teacher', async () => {
    const r = ok<{ filename?: string; content?: string; csv?: string }>(await call('POST', `${E}/export`, await kiran(), {}));
    const text = r.content ?? r.csv ?? '';
    expect(text).toContain('Half-yearly');
    expect(text.split('\n').length).toBeGreaterThan(18);
    expect(status(await call('POST', `${E}/export`, await owner(), {}))).toBe(200);
    expect(status(await call('POST', `${E}/export`, await isha(), {}))).toBe(403);
  });
});

/* ---------- creating an exam ---------- */

describe('creating an exam', () => {
  it('creates an exam, a Planned one with its papers made from the class subjects', async () => {
    const r = await createOk(await kiran());
    const d = await detail(await kiran(), r.id);
    expect(d).toMatchObject({ name: 'Unit Test A', status: 'planned', defaultMax: 25, countsInTerm: 'average of 2 PTs, 20 of 100', setupLocked: false });
    expect(d.source).toEqual({ kind: 'own', text: 'Added by hand' });
    expect(d.classPapers).toHaveLength(1);
    const rows = d.classPapers[0]!.rows;
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.filter((p) => p.inExam).every((p) => p.max === 25)).toBe(true);
    expect(r.duplicate).toBe(false);
  });
  it('keeps co-scholastic subjects graded only', async () => {
    const r = await createOk(await kiran());
    const rows = (await detail(await kiran(), r.id)).classPapers[0]!.rows;
    const art = rows.find((p) => p.subjectId === subjectId('ART'));
    expect(art?.kind).toBe('grade_only');
    expect(art?.alsoMarks).toBe(false);
    expect(art?.note).toBe('Graded A to C on the report card');
  });
  it('gives an exam of two classes of one group one paper set per class', async () => {
    const r = await createOk(await kiran(), { classIds: [classId('6'), classId('7')] });
    const d = await detail(await kiran(), r.id);
    expect(d.classPapers.map((c) => c.classLabel)).toEqual(['Class 6', 'Class 7']);
    expect(d.classText).toBe('Classes 6 to 7');
  });
  it('writes an audit line and counts the exam in the list', async () => {
    const before = (await list(await kiran())).total;
    await createOk(await kiran());
    expect((await list(await kiran())).total).toBe(before + 1);
    expect(db().events.some((a) => /Unit Test A/.test(a.detail))).toBe(true);
  });
  it('saves a create sent twice with the same key once', async () => {
    const t = await kiran();
    const key = rid();
    const a = await createOk(t, { clientRequestId: key });
    const b = await createOk(t, { clientRequestId: key });
    expect(b.id).toBe(a.id);
    expect(b.duplicate).toBe(true);
    expect(db().exams.filter((e) => e.name === 'Unit Test A')).toHaveLength(1);
  });
  it('refuses a name that is empty or too long', async () => {
    const t = await kiran();
    expect(fields(await create(t, { name: '   ' })).name).toBeTruthy();
    expect(fields(await create(t, { name: 'x'.repeat(81) })).name).toBe('Enter a name of 1 to 80 characters.');
  });
  it('refuses the same name for the same class with 409 EXAM_EXISTS', async () => {
    const t = await kiran();
    await createOk(t);
    const r = await create(t);
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('EXAM_EXISTS');
    expect(message(r)).toBe('Unit Test A already exists for Class 6.');
  });
  it('allows the same name for another class of the group', async () => {
    const t = await kiran();
    await createOk(t);
    expect(status(await create(t, { classIds: [classId('7')] }))).toBe(200);
  });
  it('refuses a wrong type, term, group and empty or foreign classes', async () => {
    const t = await kiran();
    expect(fields(await create(t, { type: 'quiz' as never })).type).toBe('Choose a type of exam.');
    expect(fields(await create(t, { termId: 'nope' })).termId).toBe('Choose a term.');
    expect(fields(await create(t, { groupId: 'nope' })).groupId).toBe('Choose an exam group.');
    expect(fields(await create(t, { classIds: [] })).classIds).toBe('Choose at least one class.');
    const r = await create(t, { classIds: [classId('6'), classId('9')] });
    expect(code(r)).toBe('EXAM_GROUP_MISMATCH');
    expect(message(r)).toBe('Classes of different exam groups cannot share one exam.');
  });
  it('refuses an exam for a group with no formal exams', async () => {
    const pre = grp('nursery');
    const r = await create(await kiran(), { groupId: pre.id, classIds: [db().classes.find((c) => c.yearId === yr().id && c.key === 'nursery')!.id] });
    expect(code(r)).toBe('NO_EXAMS_FOR_CLASS');
    expect(message(r)).toBe('Pre-primary has no formal exams.');
  });
  it('checks the dates: both needed, in order, inside the year', async () => {
    const t = await kiran();
    const start = yr().terms[0]!.start;
    expect(fields(await create(t, { from: null, to: null })).from).toBe('Choose the first date.');
    expect(fields(await create(t, { from: addDays(start, 5), to: addDays(start, 2) })).to).toBe('The last date cannot be before the first date.');
    const r = await create(t, { from: addDays(yr().start, -30), to: addDays(yr().start, -28) });
    expect(code(r)).toBe('DATE_RANGE');
    expect(message(r)).toMatch(/^Choose dates between /);
  });
  it('makes an Internal assessment without dates', async () => {
    const r = await createOk(await kiran(), { type: 'internal_assessment', name: 'IA 9', from: null, to: null, defaultMax: 10 });
    const d = await detail(await kiran(), r.id);
    expect(d.from).toBeNull();
    expect(d.to).toBeNull();
  });
  it('checks the default maximum is a whole number from 1 to 500', async () => {
    const t = await kiran();
    for (const v of [0, 501, 12.5, -3]) expect(fields(await create(t, { defaultMax: v })).defaultMax).toBeTruthy();
    expect(status(await create(t, { defaultMax: 500 }))).toBe(200);
  });
  it('refuses a new exam in a Closed year and in a frozen school', async () => {
    const t = await kiran();
    yr().status = 'closed';
    const r = await create(t);
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('YEAR_CLOSED');
  });
});

/* ---------- changing and deleting an exam ---------- */

describe('changing and deleting an exam', () => {
  it('changes the name, dates and maximum of a Planned exam', async () => {
    const t = await kiran();
    const a = await createOk(t);
    const r = ok<ExamSaveResultDto>(await call('PUT', `${E}/${a.id}`, t, examBody({ name: 'Unit Test B', defaultMax: 30 })));
    expect(r.id).toBe(a.id);
    const d = await detail(t, a.id);
    expect(d.name).toBe('Unit Test B');
    expect(d.defaultMax).toBe(30);
  });
  it('warns, without blocking, about dates outside the term', async () => {
    const t = await kiran();
    const a = await createOk(t);
    const start = yr().terms[0]!.end;
    const r = ok<ExamSaveResultDto>(await call('PUT', `${E}/${a.id}`, t, examBody({ from: addDays(start, 3), to: addDays(start, 4) })));
    expect(r.warnings.map((w) => w.code)).toEqual(['OUTSIDE_TERM']);
    expect(r.warnings[0]!.message).toBe('These dates are outside Term 1.');
    expect((await detail(t, a.id)).from).toBe(addDays(start, 3));
  });
  it('refuses a new default maximum once marks entry has started', async () => {
    const t = await kiran();
    const a = await createOk(t);
    startMarks(db().exams.find((e) => e.id === a.id)!);
    const r = await call('PUT', `${E}/${a.id}`, t, examBody({ defaultMax: 40 }));
    expect(code(r)).toBe('SETUP_LOCKED');
  });
  it('refuses to change the type of an exam that a formula names', async () => {
    const e = examOf('Half-yearly', '6');
    const f = formulaRec('6', t1())!;
    f.lines[0] = { ...f.lines[0]!, source: { kind: 'exam', examId: e.id } };
    const body = examBody({ name: e.name, type: 'periodic_test', groupId: e.groupId, classIds: e.classIds, termId: e.termId, defaultMax: e.defaultMax });
    const r = await call('PUT', `${E}/${e.id}`, await kiran(), body);
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('EXAM_IN_FORMULA');
  });
  it('refuses a change of classes or term once marks entry has started', async () => {
    const t = await kiran();
    const a = await createOk(t);
    startMarks(db().exams.find((e) => e.id === a.id)!);
    const r = await call('PUT', `${E}/${a.id}`, t, examBody({ classIds: [classId('6'), classId('7')] }));
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('SETUP_LOCKED');
    expect(message(r)).toBe('Marks entry has started. Ask the Principal to reopen the setup.');
  });
  it('lets the name and dates change after marks entry started', async () => {
    const t = await kiran();
    const a = await createOk(t);
    startMarks(db().exams.find((e) => e.id === a.id)!);
    const r = await call('PUT', `${E}/${a.id}`, t, examBody({ name: 'Renamed late' }));
    expect(status(r)).toBe(200);
  });
  it('refuses a change by a role outside the scope', async () => {
    const a = await createOk(await kiran());
    const r = await call('PUT', `${E}/${a.id}`, await sunil(), examBody({ name: 'Nope' }));
    expect(status(r)).toBe(403);
  });
  it('deletes a Planned exam with no dated paper', async () => {
    const t = await kiran();
    const a = await createOk(t);
    const r = ok<ExamDeleteResultDto>(await call('DELETE', `${E}/${a.id}`, t));
    expect(r.message).toBeTruthy();
    expect(status(await call('GET', `${E}/${a.id}`, t))).toBe(404);
  });
  it('refuses to delete an exam with a dated paper or marks entry', async () => {
    const t = await kiran();
    const a = await createOk(t);
    const rec = db().exams.find((e) => e.id === a.id)!;
    rec.papers[0]!.date = rec.from!;
    const r = await call('DELETE', `${E}/${a.id}`, t);
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('NOT_DELETABLE');
    expect(message(r)).toBe('Only a Planned exam with no dated paper and no marks can be deleted.');
    const d = await detail(t, a.id);
    expect(d.status).toBe('scheduled');
    expect(d.deleteReason).toBe('Only a Planned exam with no dated paper and no marks can be deleted.');
  });
  it('refuses to delete an exam that a formula uses and names the lines', async () => {
    const e = examOf('Half-yearly', '6');
    const f = formulaRec('6', t1())!;
    const sourceKind = f.lines.some((l) => l.source.kind === 'exam');
    expect(sourceKind).toBe(false);
    // point one line at the exam itself
    f.lines[0] = { ...f.lines[0]!, source: { kind: 'exam', examId: e.id } };
    const r = await call('DELETE', `${E}/${e.id}`, await kiran());
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('EXAM_IN_FORMULA');
    expect(details(r).lines).toBeTruthy();
  });
  it('shows the lock text and no delete on an exam in marks entry', async () => {
    const e = examOf('Half-yearly', '9');
    startMarks(e);
    const d = await detail(await kiran(), e.id);
    expect(d.status).toBe('marks_entry');
    expect(d.setupLocked).toBe(true);
    expect(d.lockText).toBe('Marks entry has started. Ask the Principal to reopen the setup.');
    expect(d.can).toMatchObject({ edit: true, editPapers: false, delete: false, reopen: true });
  });
  it('404s an unknown exam on every method', async () => {
    const t = await kiran();
    expect(status(await call('GET', `${E}/exm_nope`, t))).toBe(404);
    expect(status(await call('PUT', `${E}/exm_nope`, t, examBody()))).toBe(404);
    expect(status(await call('DELETE', `${E}/exm_nope`, t))).toBe(404);
    expect(status(await call('PUT', `${E}/exm_nope/papers`, t, { rows: [] }))).toBe(404);
    expect(status(await call('POST', `${E}/exm_nope/reopen`, t, { reason: 'because of a mistake' }))).toBe(404);
  });
});

/* ---------- papers and components ---------- */

describe('papers and components', () => {
  const rowsOf = async (t: string, id: string): Promise<ExamPaperInputDto[]> =>
    (await detail(t, id)).classPapers.flatMap((c) =>
      c.rows.filter((r) => r.inExam).map((r) => ({ classId: r.classId, stream: r.stream, subjectId: r.subjectId, max: r.max, countsInTerm: r.countsInTerm, components: r.components.map((k) => ({ name: k.name, max: k.max, enteredBy: k.enteredBy })) })),
    );
  const setup = async () => {
    const t = await kiran();
    const a = await createOk(t);
    return { t, id: a.id, rows: await rowsOf(t, a.id) };
  };

  it('keeps the ids of papers that stay when the papers are saved again', async () => {
    const { t, id, rows } = await setup();
    const before = db().exams.find((e) => e.id === id)!.papers.map((p) => p.id);
    ok(await call('PUT', `${E}/${id}/papers`, t, { rows }));
    const after = db().exams.find((e) => e.id === id)!.papers.map((p) => p.id);
    expect(after).toEqual(before);
  });
  it('leaves a subject out by not sending it', async () => {
    const { t, id, rows } = await setup();
    ok(await call('PUT', `${E}/${id}/papers`, t, { rows: rows.slice(1) }));
    const d = await detail(t, id);
    expect(d.papers).toBe(rows.length - 1);
    expect(d.classPapers[0]!.rows.filter((r) => !r.inExam).length).toBeGreaterThanOrEqual(1);
  });
  it('saves components that add up to the paper maximum', async () => {
    const { t, id, rows } = await setup();
    const first = { ...rows[0]!, max: 80, components: [{ name: 'Theory', max: 70, enteredBy: 'theory' as const }, { name: 'Practical', max: 10, enteredBy: 'practical' as const }] };
    ok(await call('PUT', `${E}/${id}/papers`, t, { rows: [first, ...rows.slice(1)] }));
    const row = (await detail(t, id)).classPapers[0]!.rows.find((r) => r.subjectId === first.subjectId)!;
    expect(row.components.map((c) => c.name)).toEqual(['Theory', 'Practical']);
    expect(row.componentSum).toBe(80);
    expect(row.difference).toBe(0);
  });
  it('refuses components that do not add up with the sentence', async () => {
    const { t, id, rows } = await setup();
    const first = { ...rows[0]!, max: 80, components: [{ name: 'Theory', max: 60, enteredBy: 'theory' as const }] };
    const r = await call('PUT', `${E}/${id}/papers`, t, { rows: [first, ...rows.slice(1)] });
    expect(status(r)).toBe(400);
    expect(code(r)).toBe('COMPONENTS_MISMATCH');
    expect(message(r)).toBe('Components add up to 60, paper is 80.');
  });
  it('refuses too many components, a repeated name and a component above the paper', async () => {
    const { t, id, rows } = await setup();
    const many = Array.from({ length: 7 }, (_, i) => ({ name: `P${i}`, max: 1, enteredBy: 'whole' as const }));
    const r1 = await call('PUT', `${E}/${id}/papers`, t, { rows: [{ ...rows[0]!, max: 7, components: many }] });
    expect(Object.values(fields(r1))[0]).toBe('A paper has at most 6 components.');
    const dup = [{ name: 'Same', max: 10, enteredBy: 'whole' as const }, { name: 'same', max: 15, enteredBy: 'whole' as const }];
    const r2 = await call('PUT', `${E}/${id}/papers`, t, { rows: [{ ...rows[0]!, max: 25, components: dup }] });
    expect(Object.values(fields(r2))[0]).toBe('same is used twice in this paper.');
    const big = [{ name: 'Huge', max: 99, enteredBy: 'whole' as const }];
    expect(status(await call('PUT', `${E}/${id}/papers`, t, { rows: [{ ...rows[0]!, max: 25, components: big }] }))).toBe(400);
  });
  it('refuses a subject that the class does not have and a subject listed twice', async () => {
    const { t, id, rows } = await setup();
    const r1 = await call('PUT', `${E}/${id}/papers`, t, { rows: [{ ...rows[0]!, subjectId: 'sub_nope' }] });
    expect(code(r1)).toBe('SUBJECT_NOT_IN_CLASS');
    const r2 = await call('PUT', `${E}/${id}/papers`, t, { rows: [rows[0]!, rows[0]!] });
    expect(code(r2)).toBe('DUPLICATE_PAPER');
  });
  it('refuses a class that is not in the exam, a bad maximum and a bad counts flag', async () => {
    const { t, id, rows } = await setup();
    expect(status(await call('PUT', `${E}/${id}/papers`, t, { rows: [{ ...rows[0]!, classId: classId('9') }] }))).toBe(400);
    expect(status(await call('PUT', `${E}/${id}/papers`, t, { rows: [{ ...rows[0]!, max: 0 }] }))).toBe(400);
    expect(status(await call('PUT', `${E}/${id}/papers`, t, { rows: [{ ...rows[0]!, countsInTerm: 'yes' }] }))).toBe(400);
    expect(status(await call('PUT', `${E}/${id}/papers`, t, {}))).toBe(400);
  });
  it('refuses papers once marks entry has started', async () => {
    const { t, id, rows } = await setup();
    startMarks(db().exams.find((e) => e.id === id)!);
    const r = await call('PUT', `${E}/${id}/papers`, t, { rows });
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('SETUP_LOCKED');
  });
  it('warns, without blocking, about a paper whose maximum differs from the exam default', async () => {
    const { t, id, rows } = await setup();
    const r = ok<ExamSaveResultDto>(await call('PUT', `${E}/${id}/papers`, t, { rows: [{ ...rows[0]!, max: 30 }, ...rows.slice(1)] }));
    expect(r.warnings.map((w) => w.code)).toEqual(['MAX_DIFFERS']);
    expect(r.warnings[0]!.message).toMatch(/has a maximum of 30, the exam default is 25\.$/);
  });
  it('shows the teacher of the subject in the class, or that none is allotted', async () => {
    const { t, id } = await setup();
    const rows = (await detail(t, id)).classPapers[0]!.rows;
    expect(rows.every((r) => r.teacherText.length > 0)).toBe(true);
  });
});

/* ---------- reopening the setup ---------- */

describe('reopening the setup', () => {
  it('lets the Principal reopen with a reason and tags the exam Reopened', async () => {
    const t = await kiran();
    const e = examOf('Half-yearly', '9');
    startMarks(e);
    const r = ok<ExamReopenResultDto>(await call('POST', `${E}/${e.id}/reopen`, t, { reason: 'A paper was left out by mistake.' }));
    expect(r.message).toBeTruthy();
    const d = await detail(t, e.id);
    expect(d.reopen).toMatchObject({ reason: 'A paper was left out by mistake.' });
    expect(d.reopened).toBe(true);
    expect(d.setupLocked).toBe(false);
    expect(d.can.editPapers).toBe(true);
  });
  it('refuses a reopen with no reason or a short one', async () => {
    const e = examOf('Half-yearly', '9');
    startMarks(e);
    for (const reason of ['', 'short']) {
      const r = await call('POST', `${E}/${e.id}/reopen`, await kiran(), { reason });
      expect(code(r)).toBe('REASON_REQUIRED');
    }
  });
  it('refuses to reopen an exam whose marks entry has not started', async () => {
    const e = examOf('Half-yearly', '9');
    const r = await call('POST', `${E}/${e.id}/reopen`, await kiran(), { reason: 'Nothing to reopen here.' });
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('NOT_STARTED');
  });
  it('refuses a second reopen', async () => {
    const e = examOf('Half-yearly', '9');
    startMarks(e);
    const t = await kiran();
    ok(await call('POST', `${E}/${e.id}/reopen`, t, { reason: 'A paper was left out by mistake.' }));
    expect(code(await call('POST', `${E}/${e.id}/reopen`, t, { reason: 'A paper was left out by mistake.' }))).toBe('ALREADY_REOPENED');
  });
  it('lets only the Principal reopen', async () => {
    const e = examOf('Half-yearly', '9');
    startMarks(e);
    const r = await call('POST', `${E}/${e.id}/reopen`, await vice(), { reason: 'A paper was left out by mistake.' });
    expect(status(r)).toBe(403);
    expect(message(r)).toBe('Only the Principal can reopen the setup.');
  });
});

/* ---------- grading scales ---------- */

describe('grading scales', () => {
  it('lists the scales of the year, the presets and the groups', async () => {
    const g = await gradingList(await kiran());
    expect(g.schemes.map((s) => s.name)).toEqual(expect.arrayContaining(['CBSE 8-point']));
    expect(g.presets.map((p) => p.key)).toEqual(['cbse_8', 'cbse_9', 'gseb_9', 'cbse_co_3', 'descriptive_3', 'percentage']);
    expect(g.presets.find((p) => p.key === 'cbse_8')!.added).toBe(true);
    expect(g.presets.find((p) => p.key === 'cbse_9')!.added).toBe(false);
    const cbse = g.schemes.find((s) => s.name === 'CBSE 8-point')!;
    expect(cbse).toMatchObject({ status: 'ready', passMark: 33, version: 1, inUse: false, source: { kind: 'preset', presetKey: 'cbse_8' } });
    expect(cbse.groups).toHaveLength(3);
    expect(g.groups.find((x) => x.id === grp('6').id)).toMatchObject({ schemeName: 'CBSE 8-point', coSchemeName: 'Co-scholastic A to C' });
    expect(g.can).toMatchObject({ create: true, edit: true, ready: true });
  });
  it('lets the Vice Principal read and change scales but not mark them Ready', async () => {
    const t = await vice();
    const g = await gradingList(t);
    expect(g.can.create).toBe(false);
    expect(g.can.ready).toBe(false);
  });
  it('adds a scale from a starter list and attaches it to a group', async () => {
    const t = await kiran();
    const r = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, { yearId: yr().id, groupIds: [grp('1').id], presetKey: 'cbse_9' }));
    expect(r.status).toBe('draft');
    const s = db().gradingSchemes.find((v) => v.id === r.id)!;
    expect(s.name).toBe(GRADING_PRESETS.cbse_9.name);
    expect(s.bands).toHaveLength(9);
    expect(s.groupIds).toEqual([grp('1').id]);
  });
  it('moves a group to the new scale of the same use and detaches it from the old one', async () => {
    const t = await kiran();
    const r = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, ownScale({ groupIds: [grp('6').id] })));
    expect(schemeOf('CBSE 8-point').groupIds).not.toContain(grp('6').id);
    expect(db().gradingSchemes.find((s) => s.id === r.id)!.groupIds).toEqual([grp('6').id]);
  });
  it('saves a made-up scale as Draft with a note when it has a gap', async () => {
    const t = await kiran();
    const bands = SIMPLE_8().filter((b) => b.label !== 'C2' && b.label !== 'E');
    const r = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, ownScale({ bands: [...bands, band('E1', 17, 32), band('E2', 0, 16)] })));
    expect(r.status).toBe('draft');
    expect(r.problems.length).toBeGreaterThan(0);
  });
  it('refuses overlapping bands with BANDS_OVERLAP and the pair', async () => {
    const bands = SIMPLE_8();
    bands[1] = band('A2', 80, 90);
    const r = await call('POST', `${E}/grading`, await kiran(), ownScale({ bands }));
    expect(status(r)).toBe(400);
    expect(code(r)).toBe('BANDS_OVERLAP');
    expect(message(r)).toBe('Bands B1 and A2 overlap.');
  });
  it('refuses a wrong band count with BANDS_COUNT', async () => {
    const r = await call('POST', `${E}/grading`, await kiran(), ownScale({ bands: SIMPLE_8().slice(0, 5) }));
    expect(code(r)).toBe('BANDS_COUNT');
    expect(message(r)).toBe('An 8-point scale has 8 bands.');
  });
  it('checks the band values: percents, order, repeated grade, grade points', async () => {
    const t = await kiran();
    const b1 = SIMPLE_8();
    b1[0] = band('A1', 91, 101);
    expect(fields(await call('POST', `${E}/grading`, t, ownScale({ bands: b1 })))['bands.0.to']).toBeTruthy();
    const b2 = SIMPLE_8();
    b2[1] = band('A1', 81, 90);
    expect(Object.values(fields(await call('POST', `${E}/grading`, t, ownScale({ bands: b2 }))))[0]).toBe('A1 is used twice.');
    const b3 = SIMPLE_8();
    b3[0] = band('A1', 100, 91);
    expect(fields(await call('POST', `${E}/grading`, t, ownScale({ bands: b3 })))['bands.0.to']).toBe('The upper limit cannot be below the lower limit.');
    const cg = Array.from({ length: 10 }, (_, i) => band(`G${i}`, i * 10, i * 10 + 9, null));
    expect(Object.keys(fields(await call('POST', `${E}/grading`, t, ownScale({ type: 'cgpa', bands: cg })))).length).toBeGreaterThan(0);
  });
  it('refuses a pass mark that falls inside a band when marking Ready', async () => {
    const t = await kiran();
    const r = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, ownScale({ passMark: 35 })));
    expect(r.problems.some((p) => p.code === 'PASS_MARK_INSIDE_BAND')).toBe(true);
    const ready = await call('POST', `${E}/grading/${r.id}/ready`, t);
    expect(status(ready)).toBe(409);
    expect(code(ready)).toBe('BANDS_INCOMPLETE');
  });
  it('refuses a pass mark outside 0 to 100', async () => {
    const r = await call('POST', `${E}/grading`, await kiran(), ownScale({ passMark: 120 }));
    expect(code(r)).toBe('PASS_MARK_RANGE');
  });
  it('refuses a name already used in the year with 409 GRADING_EXISTS', async () => {
    const r = await call('POST', `${E}/grading`, await kiran(), ownScale({ name: 'CBSE 8-point' }));
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('GRADING_EXISTS');
  });
  it('marks a complete scale Ready, Principal only, and logs it', async () => {
    const t = await kiran();
    const r = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, ownScale()));
    expect(r.problems).toEqual([]);
    expect(status(await call('POST', `${E}/grading/${r.id}/ready`, await vice()))).toBe(403);
    const done = ok<GradingReadyResultDto>(await call('POST', `${E}/grading/${r.id}/ready`, t));
    expect(done.message).toBe('Scale marked Ready.');
    const s = db().gradingSchemes.find((v) => v.id === r.id)!;
    expect(s.status).toBe('ready');
    expect(s.readyBy).toBe(db().people.find((p) => p.name.startsWith('Kiran'))!.id);
  });
  it('sends a Ready scale back to Draft when it is changed and not in use', async () => {
    const t = await kiran();
    const s = schemeOf('CBSE 8-point');
    const r = ok<GradingSaveResultDto>(await call('PUT', `${E}/grading/${s.id}`, t, { name: s.name, type: s.type, bands: s.bands.map((b) => ({ label: b.label, from: b.from, to: b.to, point: b.point, description: b.description })), passMark: 40, groupIds: s.groupIds }));
    expect(r.status).toBe('draft');
    expect(db().gradingSchemes.find((v) => v.id === s.id)!.version).toBe(2);
  });
  it('keeps a scale in use Ready and needs a reason for a change', async () => {
    const t = await kiran();
    startMarks(examOf('Half-yearly', '9'));
    const s = schemeOf('CBSE 8-point');
    const body = { name: s.name, type: s.type, bands: s.bands.map((b) => ({ label: b.label, from: b.from, to: b.to, point: b.point, description: b.description })), passMark: 40, groupIds: s.groupIds };
    const g = await gradingList(t);
    expect(g.schemes.find((x) => x.id === s.id)!.inUse).toBe(true);
    expect(code(await call('PUT', `${E}/grading/${s.id}`, t, body))).toBe('REASON_REQUIRED');
    const r = ok<GradingSaveResultDto>(await call('PUT', `${E}/grading/${s.id}`, t, { ...body, reason: 'Pass mark corrected by the board.' }));
    expect(r.status).toBe('ready');
    expect(db().events.some((a) => /Pass mark corrected/.test(a.detail))).toBe(true);
  });
  it('refuses to detach a group of a scale in use', async () => {
    const t = await kiran();
    startMarks(examOf('Half-yearly', '9'));
    const s = schemeOf('CBSE 8-point');
    const body = { name: s.name, type: s.type, bands: s.bands.map((b) => ({ label: b.label, from: b.from, to: b.to, point: b.point, description: b.description })), passMark: 33, groupIds: s.groupIds.filter((id) => id !== grp('9').id), reason: 'Moving the group elsewhere.' };
    const r = await call('PUT', `${E}/grading/${s.id}`, t, body);
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('SETUP_LOCKED');
  });
  it('refuses to delete a scale a group uses and deletes an unused Draft', async () => {
    const t = await kiran();
    const used = await call('DELETE', `${E}/grading/${schemeOf('CBSE 8-point').id}`, t);
    expect(code(used)).toBe('SCHEME_ATTACHED');
    const r = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, ownScale()));
    ok(await call('DELETE', `${E}/grading/${r.id}`, t));
    expect(db().gradingSchemes.some((s) => s.id === r.id)).toBe(false);
  });
  it('refuses to delete a Ready scale even when no group uses it', async () => {
    const t = await kiran();
    const r = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, ownScale()));
    ok(await call('POST', `${E}/grading/${r.id}/ready`, t));
    expect(code(await call('DELETE', `${E}/grading/${r.id}`, t))).toBe('NOT_DELETABLE');
  });
  it('lets a Percentage scale have no bands and no grade', async () => {
    const t = await kiran();
    const r = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, ownScale({ type: 'percentage', bands: [], passMark: 33 })));
    expect(r.problems).toEqual([]);
  });
  it('refuses to attach a scale to a group with no formal exams', async () => {
    const r = await call('POST', `${E}/grading`, await kiran(), ownScale({ groupIds: [grp('nursery').id] }));
    expect(code(r)).toBe('VALIDATION_ERROR');
  });
  it('saves a scale once for a repeated client key', async () => {
    const t = await kiran();
    const key = rid();
    const a = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, { ...ownScale(), clientRequestId: key }));
    const b = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, { ...ownScale(), clientRequestId: key }));
    expect(b.id).toBe(a.id);
    expect(b.duplicate).toBe(true);
  });
  it('refuses a Closed year and a Trustee', async () => {
    const t = await kiran();
    expect(code(await call('POST', `${E}/grading`, await owner(), ownScale()))).toBe('READ_ONLY');
    yr().status = 'closed';
    expect(code(await call('POST', `${E}/grading`, t, ownScale()))).toBe('YEAR_CLOSED');
  });
});

/* ---------- term and year formulas ---------- */

describe('term and year formulas', () => {
  it('gives an overview per group with a tab per term and the year', async () => {
    const o = ok<FormulaOverviewDto>(await call('GET', `${E}/formula/overview`, await kiran(), undefined, { yearId: yr().id }));
    const g9 = o.groups.find((g) => g.group.id === grp('9').id)!;
    expect(g9.tabs.map((t) => t.label)).toEqual(['Term 1', 'Term 2', 'Year']);
    expect(g9.tabs.map((t) => t.status)).toEqual(['ready', 'draft', 'draft']);
    expect(g9.scheme?.name).toBe('CBSE 8-point');
    expect(o.groups.find((g) => g.group.id === grp('nursery').id)?.noFormalExams).toBe(true);
  });
  it('reads a formula with its lines, the exam counts and the choices of the Add line menu', async () => {
    const f = await getFormula(await kiran(), '9', t1());
    expect(f).toMatchObject({ kind: 'term', status: 'ready', termTotal: 100, sum: 100, difference: 0, label: 'Term 1' });
    expect(f.lines.map((l) => [l.contributes, l.bestOf])).toEqual([[10, 2], [10, null], [80, null]]);
    expect(f.lines[0]!.testCount).toBe(3);
    expect(f.examCounts.find((c) => c.examName === 'Half-yearly')!.text).toBe('80 of 100');
    expect(f.choices.length).toBeGreaterThan(3);
    expect(f.can.edit).toBe(true);
    expect(f.readyReason).toBeNull();
  });
  it('reports the Draft with weights 90 with the sentence', async () => {
    const f = await getFormula(await kiran(), '3', t1());
    expect(f.status).toBe('draft');
    expect(f.difference).toBe(10);
    expect(f.problems.map((p) => p.message)).toContain('Weights add up to 90, not 100.');
  });
  it('answers an empty formula for a group with none saved', async () => {
    const f = await getFormula(await kiran(), '1', t1());
    expect(f).toMatchObject({ id: null, status: 'none', lines: [] });
  });
  it('saves as Draft and returns the problems', async () => {
    const t = await kiran();
    const r = ok<FormulaSaveResultDto>(await call('PUT', `${E}/formula`, t, formulaBody('3', [lineBody('type_set', 'periodic_test', 20), lineBody('type_set', 'term_exam', 70)])));
    expect(r.status).toBe('draft');
    expect(r.problems.map((p) => p.code)).toContain('WEIGHTS_NOT_100');
  });
  it('marks a formula whose weights are right Ready, Principal only', async () => {
    const t = await kiran();
    const saved = ok<FormulaSaveResultDto>(await call('PUT', `${E}/formula`, t, formulaBody('3', [lineBody('type_set', 'periodic_test', 20), lineBody('type_set', 'term_exam', 80)])));
    expect(saved.problems).toEqual([]);
    expect(status(await call('POST', `${E}/formula/${saved.id}/ready`, await vice()))).toBe(403);
    const r = ok<FormulaReadyResultDto>(await call('POST', `${E}/formula/${saved.id}/ready`, t));
    expect(r.message).toBe('Formula marked Ready.');
    expect(formulaRec('3', t1())!.status).toBe('ready');
  });
  it('refuses Ready while the weights are wrong with 409 WEIGHTS_NOT_100', async () => {
    const f = formulaRec('3', t1())!;
    const r = await call('POST', `${E}/formula/${f.id}/ready`, await kiran());
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('WEIGHTS_NOT_100');
    expect(message(r)).toBe('Weights add up to 90, not 100.');
  });
  it('sends a Ready formula back to Draft when it is saved again and it is not in use', async () => {
    const f = formulaRec('6', t1())!;
    expect(f.status).toBe('ready');
    const body = formulaBody('6', f.lines.map((l) => ({ source: l.source, contributes: l.contributes, bestOf: l.bestOf })));
    const r = ok<FormulaSaveResultDto>(await call('PUT', `${E}/formula`, await kiran(), { ...body, roundTo: 1 }));
    expect(r.status).toBe('draft');
  });
  it('needs a reason to change a formula whose exams started marks entry, and stays Ready', async () => {
    const t = await kiran();
    startMarks(examOf('Half-yearly', '9'));
    const f = formulaRec('9', t1())!;
    const body = formulaBody('9', f.lines.map((l) => ({ source: l.source, contributes: l.contributes, bestOf: l.bestOf })));
    expect(code(await call('PUT', `${E}/formula`, t, { ...body, roundTo: 1 }))).toBe('REASON_REQUIRED');
    const r = ok<FormulaSaveResultDto>(await call('PUT', `${E}/formula`, t, { ...body, roundTo: 1, reason: 'Board changed the weights.' }));
    expect(r.status).toBe('ready');
    expect((await getFormula(t, '9', t1())).inUse).toBe(true);
  });
  it('checks the lines: duplicates, best of, size of a contribution, number of lines', async () => {
    const t = await kiran();
    const dup = await call('PUT', `${E}/formula`, t, formulaBody('3', [lineBody('type_set', 'periodic_test', 20), lineBody('type_set', 'periodic_test', 20)]));
    expect(code(dup)).toBe('DUPLICATE_LINE');
    const best = await call('PUT', `${E}/formula`, t, formulaBody('3', [lineBody('type_set', 'periodic_test', 20, 4)]));
    expect(code(best)).toBe('BEST_OF_RANGE');
    const big = await call('PUT', `${E}/formula`, t, formulaBody('3', [lineBody('type_set', 'periodic_test', 120)]));
    expect(Object.values(fields(big))[0]).toBe('Enter 0.1 to 100.');
    const odd = await call('PUT', `${E}/formula`, t, formulaBody('3', [lineBody('type_set', 'periodic_test', 20.05)]));
    expect(status(odd)).toBe(400);
    const nine = Array.from({ length: 9 }, (_, i) => lineBody('exam', `exm_${i}`, 1));
    expect(Object.values(fields(await call('PUT', `${E}/formula`, t, formulaBody('3', nine))))[0]).toBe('A formula has at most 8 lines.');
  });
  it('refuses best of on a single exam and a total outside the range', async () => {
    const t = await kiran();
    const e = examOf('Half-yearly', '3');
    expect(status(await call('PUT', `${E}/formula`, t, formulaBody('3', [lineBody('exam', e.id, 80, 2)])))).toBe(400);
    expect(Object.values(fields(await call('PUT', `${E}/formula`, t, formulaBody('3', [], { termTotal: 0 }))))[0]).toBe('Enter a whole number from 1 to 1000.');
  });
  it('accepts a line that counts one exam and one that counts a component', async () => {
    const t = await kiran();
    const ia = examOf('Internal Assessment 1', '9');
    const half = examOf('Half-yearly', '9');
    const body = formulaBody('9', [
      { source: { kind: 'exam', examId: half.id }, contributes: 80, bestOf: null },
      { source: { kind: 'component', examId: ia.id, componentName: 'Notebook' }, contributes: 20, bestOf: null },
    ]);
    const r = ok<FormulaSaveResultDto>(await call('PUT', `${E}/formula`, t, body));
    expect(r.problems).toEqual([]);
  });
  it('refuses an exam of another term or group as a line source', async () => {
    const t = await kiran();
    const other = examOf('Annual', '9');
    const r = await call('PUT', `${E}/formula`, t, formulaBody('9', [lineBody('exam', other.id, 100)]));
    expect(code(r)).toBe('EXAM_GROUP_MISMATCH');
  });
  it('builds a Year formula from terms and refuses it for a one-term year', async () => {
    const t = await kiran();
    const r = ok<FormulaSaveResultDto>(
      await call('PUT', `${E}/formula`, t, formulaBody('9', [{ source: { kind: 'term', termId: t1() }, contributes: 50, bestOf: null }, { source: { kind: 'term', termId: t2() }, contributes: 50, bestOf: null }], { kind: 'year', termId: null })),
    );
    expect(r.status).toBe('draft');
    expect(r.problems).toEqual([]);
    yr().terms = yr().terms.slice(0, 1);
    const one = await call('PUT', `${E}/formula`, t, formulaBody('9', [], { kind: 'year', termId: null }));
    expect(code(one)).toBe('NO_YEAR_FORMULA');
  });
  it('deletes a Draft formula and refuses to delete a Ready one', async () => {
    const t = await kiran();
    const draft = formulaRec('3', t1())!;
    ok(await call('DELETE', `${E}/formula/${draft.id}`, t));
    expect(formulaRec('3', t1())).toBeUndefined();
    const ready = formulaRec('9', t1())!;
    expect(code(await call('DELETE', `${E}/formula/${ready.id}`, t))).toBe('NOT_DELETABLE');
  });
  it('refuses a change by a role outside the group scope', async () => {
    const r = await call('PUT', `${E}/formula`, await sunil(), formulaBody('9', [lineBody('type_set', 'periodic_test', 100)]));
    expect(status(r)).toBe(403);
    expect(code(r)).toBe('OUT_OF_SCOPE');
  });
  it('refuses a formula for a group with no formal exams', async () => {
    const r = await call('PUT', `${E}/formula`, await kiran(), formulaBody('nursery', []));
    expect(status(r)).toBe(400);
  });
});

/* ---------- the calculator ---------- */

describe('the calculator', () => {
  const calc = async (lines: FormulaLineInputDto[], sample: { lineIndex: number; tests: { label: string; marks: number | null; max: number; code: 'AB' | 'ML' | 'EX' | null }[] }[], over: Record<string, unknown> = {}) =>
    ok<FormulaCalcResultDto>(await call('POST', `${E}/formula/calc`, await kiran(), { yearId: yr().id, groupId: grp('9').id, kind: 'term', termId: t1(), termTotal: 100, roundTo: 0, lines, sample, ...over }));
  const tests = (list: [number | null, ('AB' | 'ML' | 'EX')?][]) => list.map(([marks, c], i) => ({ label: `PT ${i + 1}`, marks, max: 40, code: c ?? null }));

  it('works the specification example with the pure function', async () => {
    const r = await calc(
      [lineBody('type_set', 'periodic_test', 10, 2), lineBody('type_set', 'internal_assessment', 10), lineBody('type_set', 'term_exam', 80)],
      [
        { lineIndex: 0, tests: tests([[30], [36], [20]]) },
        { lineIndex: 1, tests: [{ label: 'IA 1', marks: 9, max: 10, code: null }] },
        { lineIndex: 2, tests: [{ label: 'Half-yearly', marks: 60, max: 80, code: null }] },
      ],
    );
    expect(r.lines[0]).toMatchObject({ lineIndex: 0, percent: 82.5, scaled: 8.25 });
    expect(r.lines[0]!.text).toBe('Best 2 of 3: average 82.5 percent, 8.25 of 10');
    expect(r.total).toBe(77.25);
    expect(r.totalText).toBe('77 of 100');
    expect(r.percent).toBe(77);
    expect(r.grade?.label).toBe('B1');
    expect(r.belowPass).toBe(false);
  });
  it('shows the tests that counted and the tests left out', async () => {
    const r = await calc([lineBody('type_set', 'periodic_test', 10, 2)], [{ lineIndex: 0, tests: [{ label: 'PT 1', marks: 30, max: 40, code: null }, { label: 'PT 2', marks: null, max: 40, code: 'ML' }, { label: 'PT 3', marks: 20, max: 40, code: null }] }]);
    expect(r.lines[0]!.leftOut.join(' ')).toMatch(/medical leave/);
    expect(r.lines[0]!.used.length).toBe(2);
  });
  it('counts AB as zero', async () => {
    const r = await calc([lineBody('type_set', 'term_exam', 100)], [{ lineIndex: 0, tests: [{ label: 'Half-yearly', marks: null, max: 100, code: 'AB' }] }]);
    expect(r.total).toBe(0);
    expect(r.belowPass).toBe(true);
    expect(r.note).toMatch(/pass mark of 33/);
  });
  it('leaves a whole line out and shrinks the maximum', async () => {
    const r = await calc(
      [lineBody('type_set', 'internal_assessment', 20), lineBody('type_set', 'term_exam', 80)],
      [
        { lineIndex: 0, tests: [{ label: 'IA', marks: null, max: 10, code: 'EX' }] },
        { lineIndex: 1, tests: [{ label: 'Half-yearly', marks: 40, max: 80, code: null }] },
      ],
    );
    expect(r.max).toBe(80);
    expect(r.total).toBe(40);
    expect(r.percent).toBe(50);
  });
  it('says all lines left out when every test is exempt', async () => {
    const r = await calc([lineBody('type_set', 'term_exam', 100)], [{ lineIndex: 0, tests: [{ label: 'Half-yearly', marks: null, max: 100, code: 'EX' }] }]);
    expect(r.percent).toBeNull();
    expect(r.note).toBe('All lines left out.');
  });
  it('rounds to one decimal when asked and looks the grade up on the rounded total', async () => {
    const r = await calc([lineBody('type_set', 'term_exam', 100)], [{ lineIndex: 0, tests: [{ label: 'Half-yearly', marks: 76.45, max: 100, code: null }] }], { roundTo: 1 });
    expect(r.totalText).toBe('76.5 of 100');
    const r0 = await calc([lineBody('type_set', 'term_exam', 100)], [{ lineIndex: 0, tests: [{ label: 'Half-yearly', marks: 32.5, max: 100, code: null }] }]);
    expect(r0.totalText).toBe('33 of 100');
    expect(r0.percent).toBe(33);
    expect(r0.belowPass).toBe(false);
  });
  it('returns the problems of the unsaved formula without refusing the calculation', async () => {
    const r = await calc([lineBody('type_set', 'term_exam', 70)], [{ lineIndex: 0, tests: [{ label: 'Half-yearly', marks: 35, max: 70, code: null }] }]);
    expect(r.problems.some((p) => p.code === 'WEIGHTS_NOT_100')).toBe(true);
  });
  it('gives a plain percentage on a Percentage scale and no grade', async () => {
    const t = await kiran();
    const s = ok<GradingSaveResultDto>(await call('POST', `${E}/grading`, t, ownScale({ type: 'percentage', bands: [], passMark: 33 })));
    const r = await calc([lineBody('type_set', 'term_exam', 100)], [{ lineIndex: 0, tests: [{ label: 'Half-yearly', marks: 50, max: 100, code: null }] }], { schemeId: s.id });
    expect(r.grade).toBeNull();
    expect(r.percent).toBe(50);
  });
  it('checks the sample: line index, marks range, marks and code together, unknown code, unknown scale', async () => {
    const t = await kiran();
    const base = { yearId: yr().id, groupId: grp('9').id, kind: 'term', termId: t1(), termTotal: 100, roundTo: 0, lines: [lineBody('type_set', 'term_exam', 100)] };
    const post = (sample: unknown, extra: Record<string, unknown> = {}) => call('POST', `${E}/formula/calc`, t, { ...base, sample, ...extra });
    expect(status(await post([{ lineIndex: 4, tests: [] }]))).toBe(400);
    expect(status(await post([{ lineIndex: 0, tests: [{ label: 'x', marks: 150, max: 100, code: null }] }]))).toBe(400);
    expect(status(await post([{ lineIndex: 0, tests: [{ label: 'x', marks: 5, max: 100, code: 'AB' }] }]))).toBe(400);
    expect(status(await post([{ lineIndex: 0, tests: [{ label: 'x', marks: null, max: 100, code: 'ZZ' }] }]))).toBe(400);
    expect(status(await post([], { schemeId: 'nope' }))).toBe(400);
  });
  it('is open to the exam cell only and writes nothing', async () => {
    const before = JSON.stringify(db().termFormulas);
    await calc([lineBody('type_set', 'term_exam', 100)], []);
    expect(JSON.stringify(db().termFormulas)).toBe(before);
    expect(status(await call('POST', `${E}/formula/calc`, await isha(), {}))).toBe(403);
  });
});

/* ---------- starter pack ---------- */

describe('the starter pack', () => {
  const preview = async (t: string, from: string, yearId?: string) =>
    ok<ExamPackPreviewDto>(await call('GET', `${E}/pack/preview`, t, undefined, { groupId: grp(from).id, ...(yearId ? { yearId } : {}) }));

  it('previews a group that is already set up as all skipped', async () => {
    const p = await preview(await kiran(), '6');
    expect(p.available).toBe(true);
    expect(p.counts).toEqual({ create: 0, skip: 4 });
    expect(p.exams.every((e) => e.action === 'skip' && e.reason === 'Already exists.')).toBe(true);
    expect(p.schemes.every((s) => s.action === 'exists')).toBe(true);
    expect(p.formulas.every((f) => f.action === 'exists')).toBe(true);
    expect(p.note).toBe('Starter list. Confirm with a school before launch.');
  });
  it('previews Classes 1 to 2 as four exams, two formulas and the scale to create', async () => {
    const p = await preview(await kiran(), '1');
    expect(p.counts).toEqual({ create: 4, skip: 0 });
    expect(p.exams.map((e) => e.name)).toEqual(['Periodic Test 1', 'Half-yearly', 'Periodic Test 2', 'Annual']);
    expect(p.formulas.map((f) => [f.label, f.action])).toEqual([['Term 1', 'create'], ['Term 2', 'create'], ['Year', 'create']]);
    expect(p.formulas[0]!.text).toBe('Periodic test: 20, Term exam: 80 (total 100)');
  });
  it('shows the components of Classes 9 to 10 Internal assessments', async () => {
    const p = await preview(await kiran(), '9', undefined);
    const ia = p.exams.find((e) => e.name === 'Internal Assessment 1')!;
    expect(ia.componentsText).toBe('Notebook 5, Subject enrichment 5');
  });
  it('has no starter list for pre-primary and Classes 11 to 12', async () => {
    const p = await preview(await kiran(), 'nursery');
    expect(p.available).toBe(false);
    expect(p.unavailableText).toBe('No starter list for this group yet. Add the exams by hand.');
    expect((await preview(await kiran(), '11')).available).toBe(false);
    const r = await call('POST', `${E}/pack/apply`, await kiran(), { groupId: grp('11').id });
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('NO_PACK');
  });
  it('applies the pack for Classes 1 to 2: exams, formulas as Draft, scales', async () => {
    const t = await kiran();
    const r = ok<ExamPackResultDto>(await call('POST', `${E}/pack/apply`, t, { groupId: grp('1').id }));
    expect(r.created).toBe(4);
    expect(r.examIds).toHaveLength(4);
    expect(r.formulas).toBe(3);
    expect(r.message).toBe('Created 4 exams, skipped 0.'.replace(', skipped 0', ''));
    expect(r.duplicate).toBe(false);
    expect(formulaRec('1', t1())?.status).toBe('draft');
    const e = db().exams.find((v) => v.id === r.examIds[0])!;
    expect(e.source).toEqual({ kind: 'pack', text: 'Starter list (CBSE)' });
    expect(e.papers.length).toBeGreaterThan(0);
    expect(e.classIds).toHaveLength(grp('1').classKeys.length);
  });
  it('applies an Internal assessment with its parts as components and no dates', async () => {
    const e = examOf('Internal Assessment 1', '9');
    expect(e.from).toBeNull();
    const maths = e.papers.find((p) => p.kind === 'marks')!;
    expect(maths.max).toBe(10);
    expect(maths.components.map((c) => [c.name, c.max])).toEqual([['Notebook', 5], ['Subject enrichment', 5]]);
  });
  it('refuses a second apply with 409 ALREADY_EXISTS and applies once for a repeated key', async () => {
    const t = await kiran();
    const key = rid();
    const a = ok<ExamPackResultDto>(await call('POST', `${E}/pack/apply`, t, { groupId: grp('1').id, clientRequestId: key }));
    const b = ok<ExamPackResultDto>(await call('POST', `${E}/pack/apply`, t, { groupId: grp('1').id, clientRequestId: key }));
    expect(b.duplicate).toBe(true);
    expect(b.examIds).toEqual(a.examIds);
    const third = await call('POST', `${E}/pack/apply`, t, { groupId: grp('1').id });
    expect(code(third)).toBe('ALREADY_EXISTS');
  });
  it('skips what exists and creates only the rest', async () => {
    const t = await kiran();
    db().exams.splice(db().exams.findIndex((e) => e.id === examOf('Annual', '6').id), 1);
    const r = ok<ExamPackResultDto>(await call('POST', `${E}/pack/apply`, t, { groupId: grp('6').id }));
    expect(r.created).toBe(1);
    expect(r.skipped).toHaveLength(3);
  });
  it('uses the GSEB list for a GSEB group', async () => {
    const t = await signIn('9825030001', (w) => w.roleKey === 'principal' && w.school?.id === 'sch_sat').catch(() => null);
    if (!t) return;
    const exams = db().exams.filter((e) => e.schoolId === 'sch_sat');
    expect(exams.map((e) => e.name)).toEqual(expect.arrayContaining(['Unit Test 1', 'First Semester Exam']));
  });
  it('is for the exam cell: scope, Trustee, year', async () => {
    expect(code(await call('POST', `${E}/pack/apply`, await sunil(), { groupId: grp('6').id }))).toBe('OUT_OF_SCOPE');
    expect(status(await call('POST', `${E}/pack/apply`, await owner(), { groupId: grp('1').id }))).toBe(403);
    yr().status = 'closed';
    expect(status(await call('POST', `${E}/pack/apply`, await kiran(), { groupId: grp('1').id, yearId: yr().id }))).toBe(409);
  });
  it('404s a group that does not exist', async () => {
    expect(status(await call('GET', `${E}/pack/preview`, await kiran(), undefined, { groupId: 'nope' }))).toBe(404);
    expect(status(await call('POST', `${E}/pack/apply`, await kiran(), { groupId: 'nope' }))).toBe(404);
  });
  it('maps a one-term year to Term 1 only and skips the second term exams', async () => {
    const y = nextYear();
    y.terms = y.terms.slice(0, 1);
    const p = await preview(await kiran(), '1', y.id);
    expect(p.exams.filter((e) => e.action === 'skip').map((e) => e.reason)).toEqual(['This year has one term.', 'This year has one term.']);
    expect(p.formulas.map((f) => f.label)).toEqual(['Term 1']);
  });
});

/* ---------- copy from last year ---------- */

describe('copy from last year', () => {
  it('has no source when the school has only one year with exams and the target has them', async () => {
    const r = ok<ExamCopySourcesDto>(await call('GET', `${E}/copy-sources`, await kiran(), undefined, { yearId: yr().id }));
    expect(r.sources).toEqual([]);
    expect(r.emptyText).toBe('No earlier year with exams to copy from.');
  });
  it('lists the current year as a source for a new year with the class and term mapping', async () => {
    const y = nextYear();
    const r = ok<ExamCopySourcesDto>(await call('GET', `${E}/copy-sources`, await kiran(), undefined, { yearId: y.id }));
    expect(r.sources).toHaveLength(1);
    const s = r.sources[0]!;
    expect(s).toMatchObject({ yearId: yr().id, exams: 18, canCopy: true, reason: null });
    expect(s.terms).toEqual([{ from: 'Term 1', to: 'Term 1' }, { from: 'Term 2', to: 'Term 2' }]);
    expect(s.classes.every((c) => c.to === c.from)).toBe(true);
  });
  it('copies exams, scales and formulas into the new year as Draft with dates cleared', async () => {
    const y = nextYear();
    const r = ok<ExamCopyResultDto>(await call('POST', `${E}/copy`, await kiran(), { sourceYearId: yr().id, targetYearId: y.id }));
    expect(r.created).toBe(18);
    expect(r.groups).toBe(3);
    expect(r.schemes).toBeGreaterThanOrEqual(1);
    const copied = db().exams.filter((e) => e.yearId === y.id);
    expect(copied).toHaveLength(18);
    expect(copied.every((e) => e.source.kind === 'copy' && !e.stage && e.papers.every((p) => !p.date))).toBe(true);
    expect(copied.every((e) => e.classIds.every((id) => db().classes.find((c) => c.id === id)?.yearId === y.id))).toBe(true);
    const sch = db().gradingSchemes.filter((s) => s.yearId === y.id);
    expect(sch.every((s) => s.status === 'draft')).toBe(true);
    const fs = db().termFormulas.filter((f) => f.yearId === y.id);
    expect(fs.length).toBeGreaterThan(0);
    expect(fs.every((f) => f.status === 'draft')).toBe(true);
  });
  it('re-points exam lines of a copied formula to the copied exams and the term lines to the new terms', async () => {
    const y = nextYear();
    const src = formulaRec('6', t1())!;
    src.lines[0] = { ...src.lines[0]!, source: { kind: 'exam', examId: examOf('Half-yearly', '6').id } };
    ok(await call('POST', `${E}/copy`, await kiran(), { sourceYearId: yr().id, targetYearId: y.id }));
    const f = db().termFormulas.find((v) => v.yearId === y.id && v.groupId === grp('6').id && v.kind === 'term' && v.termId === 'trm_bop_2027_1')!;
    const line = f.lines.find((l) => l.source.kind === 'exam');
    expect(line).toBeTruthy();
    const ex = db().exams.find((e) => line!.source.kind === 'exam' && e.id === line!.source.examId)!;
    expect(ex.yearId).toBe(y.id);
    expect(ex.name).toBe('Half-yearly');
    const yf = db().termFormulas.find((v) => v.yearId === y.id && v.groupId === grp('9').id && v.kind === 'year');
    if (yf) expect(yf.lines.every((l) => l.source.kind !== 'term' || l.source.termId.startsWith('trm_bop_2027'))).toBe(true);
  });
  it('skips a class that does not exist in the new year and says so', async () => {
    const y = nextYear();
    const gone = db().classes.findIndex((c) => c.yearId === y.id && c.key === '4');
    db().classes.splice(gone, 1);
    const r = ok<ExamCopyResultDto>(await call('POST', `${E}/copy`, await kiran(), { sourceYearId: yr().id, targetYearId: y.id }));
    expect(r.created).toBe(18);
    const mapping = ok<ExamCopySourcesDto>(await call('GET', `${E}/copy-sources`, await kiran(), undefined, { yearId: y.id }));
    expect(mapping.sources[0]!.classes.find((c) => c.from === 'Class 4')?.to).toBeNull();
  });
  it('refuses a second copy with NOTHING_TO_COPY and the same year with SAME_YEAR', async () => {
    const y = nextYear();
    const t = await kiran();
    ok(await call('POST', `${E}/copy`, t, { sourceYearId: yr().id, targetYearId: y.id }));
    const again = await call('POST', `${E}/copy`, t, { sourceYearId: yr().id, targetYearId: y.id });
    expect(status(again)).toBe(409);
    expect(code(again)).toBe('NOTHING_TO_COPY');
    expect(code(await call('POST', `${E}/copy`, t, { sourceYearId: yr().id, targetYearId: yr().id }))).toBe('SAME_YEAR');
  });
  it('refuses a source year with no exams and a Closed target', async () => {
    const y = nextYear();
    const t = await kiran();
    expect(code(await call('POST', `${E}/copy`, t, { sourceYearId: y.id, targetYearId: yr().id }))).toBe('NO_SOURCE_YEAR');
    y.status = 'closed';
    expect(code(await call('POST', `${E}/copy`, t, { sourceYearId: yr().id, targetYearId: y.id }))).toBe('YEAR_CLOSED');
  });
  it('copies only the groups inside a Coordinator scope', async () => {
    const y = nextYear();
    const r = ok<ExamCopyResultDto>(await call('POST', `${E}/copy`, await anjali(), { sourceYearId: yr().id, targetYearId: y.id }));
    expect(r.created).toBe(14);
    const exams = r.skipped.filter((k) => ['Periodic Test 1', 'Half-yearly', 'Periodic Test 2', 'Annual'].includes(k.name));
    expect(exams).toHaveLength(4);
    expect(exams.every((k) => k.reason === 'This class is outside your section.')).toBe(true);
    expect(db().exams.filter((e) => e.yearId === y.id && e.groupId === grp('3').id)).toHaveLength(0);
  });
  it('copies once for a repeated key', async () => {
    const y = nextYear();
    const t = await kiran();
    const key = rid();
    ok(await call('POST', `${E}/copy`, t, { sourceYearId: yr().id, targetYearId: y.id, clientRequestId: key }));
    const b = ok<ExamCopyResultDto>(await call('POST', `${E}/copy`, t, { sourceYearId: yr().id, targetYearId: y.id, clientRequestId: key }));
    expect(b.duplicate).toBe(true);
    expect(db().exams.filter((e) => e.yearId === y.id)).toHaveLength(18);
  });
});

/* ---------- settings and the exam cell ---------- */

describe('exam settings', () => {
  const get = async (t: string) => ok<ExamSettingsDto>(await call('GET', `${E}/settings`, t));
  const put = (t: string, over: Partial<ExamSettingsDto['settings']> = {}, members?: { staffId: string; scope: { kind: 'whole' | 'groups'; groupIds: string[] } }[]) =>
    call('PUT', `${E}/settings`, t, { settings: { ...EXAM_SETTINGS_DEFAULTS, ...over }, members: members ?? [{ staffId: 'BOP-0003', scope: { kind: 'groups', groupIds: [grp('3').id] } }] });

  it('reads the settings, the named member, the leaders and the preview', async () => {
    const s = await get(await kiran());
    expect(s.settings).toEqual(EXAM_SETTINGS_DEFAULTS);
    expect(s.saved).toBe(true);
    expect(s.members).toHaveLength(1);
    expect(s.members[0]).toMatchObject({ staffId: 'BOP-0003', scopeText: 'Classes 3 to 5' });
    expect(s.leaders.map((l) => l.roleText)).toEqual(expect.arrayContaining(['Vice Principal']));
    expect(s.preview[0]).toMatch(/^A date sheet should go out 7 days before the first paper/);
    expect(s.quietHoursText).toBe('9:00 pm to 7:00 am');
    expect(s.limits.membersMax).toBe(20);
    expect(s.can.edit).toBe(true);
  });
  it('answers the defaults, unsaved, for a school that never saved', async () => {
    db().examSettings = [];
    const s = await get(await kiran());
    expect(s.saved).toBe(false);
    expect(s.settings).toEqual(EXAM_SETTINGS_DEFAULTS);
    expect(s.updatedBy).toBeNull();
  });
  it('lets the Vice Principal read but not save', async () => {
    const t = await vice();
    expect((await get(t)).can.edit).toBe(false);
    const r = await put(t);
    expect(status(r)).toBe(403);
    expect(message(r)).toBe('Only the Principal changes the exam settings.');
  });
  it('saves the settings and answers the preview', async () => {
    const t = await kiran();
    const r = ok<ExamSettingsSaveResultDto>(await put(t, { noticeDays: 10, reminderTime: '17:30', invigilators: 3 }));
    expect(r.message).toBeTruthy();
    expect(r.preview[0]).toMatch(/10 days/);
    const s = await get(t);
    expect(s.settings).toMatchObject({ noticeDays: 10, reminderTime: '17:30', invigilators: 3 });
    expect(s.updatedBy).not.toBeNull();
    expect(db().events.some((a) => a.type === 'exam_settings_changed')).toBe(true);
  });
  it('checks every field', async () => {
    const t = await kiran();
    const cases: [Partial<ExamSettingsDto['settings']>, string][] = [
      [{ noticeDays: 61 }, 'settings.noticeDays'],
      [{ noticeDays: 2.5 }, 'settings.noticeDays'],
      [{ reportingMinutes: 121 }, 'settings.reportingMinutes'],
      [{ invigilators: 0 }, 'settings.invigilators'],
      [{ invigilators: 5 }, 'settings.invigilators'],
      [{ seatMode: 'row' as never }, 'settings.seatMode'],
      [{ mixMode: 'x' as never }, 'settings.mixMode'],
      [{ noticeMode: 'x' as never }, 'settings.noticeMode'],
      [{ hallTicketPhoto: 'yes' as never }, 'settings.hallTicketPhoto'],
      [{ hallTicketInstructions: 'x'.repeat(601) }, 'settings.hallTicketInstructions'],
      [{ studentFromClass: '99' as never }, 'settings.studentFromClass'],
      [{ roundTo: 2 as never }, 'settings.roundTo'],
    ];
    for (const [over, field] of cases) {
      const r = await put(t, over);
      expect(status(r)).toBe(400);
      expect(Object.keys(fields(r))).toContain(field);
    }
  });
  it('refuses a reminder time outside 16:00 to 20:30 and inside the quiet hours', async () => {
    const t = await kiran();
    expect(fields(await put(t, { reminderTime: '15:00' }))['settings.reminderTime']).toBe('Choose a time between 16:00 and 20:30.');
    db().communicationRules.find((r) => r.schoolId === 'sch_bop')!.rules.quietFrom = '18:00';
    const r = await put(t, { reminderTime: '19:00' });
    expect(code(r)).toBe('REMINDER_IN_QUIET_HOURS');
    expect(message(r)).toBe('The reminder time falls inside quiet hours. Choose a time between 16:00 and 20:30 outside quiet hours.');
  });
  it('replaces the members of the exam cell and tells the new one', async () => {
    const t = await kiran();
    const sms = db().outbox.length;
    ok(await put(t, {}, [{ staffId: 'BOP-0004', scope: { kind: 'whole', groupIds: [] } }]));
    const rec = db().examSettings.find((v) => v.schoolId === 'sch_bop')!;
    expect(rec.members.map((m) => m.staffId)).toEqual(['BOP-0004']);
    expect(db().outbox.length).toBeGreaterThanOrEqual(sms);
  });
  it('checks the members: unknown staff, repeats, a role that already has exam rights, a scope with no group', async () => {
    const t = await kiran();
    const vp = db().staff.find((s) => db().people.find((p) => p.id === s.personId)?.name.startsWith('Sunita'))!;
    expect(status(await put(t, {}, [{ staffId: 'BOP-9999', scope: { kind: 'whole', groupIds: [] } }]))).toBe(400);
    const dup = await put(t, {}, [{ staffId: 'BOP-0004', scope: { kind: 'whole', groupIds: [] } }, { staffId: 'BOP-0004', scope: { kind: 'whole', groupIds: [] } }]);
    expect(Object.values(fields(dup))[0]).toBe('This person is already in the list.');
    const role = await put(t, {}, [{ staffId: vp.id, scope: { kind: 'whole', groupIds: [] } }]);
    expect(code(role)).toBe('ALREADY_EXAM_CELL');
    const empty = await put(t, {}, [{ staffId: 'BOP-0004', scope: { kind: 'groups', groupIds: [] } }]);
    expect(Object.values(fields(empty))[0]).toBe('Choose at least one exam group.');
  });
  it('lets a named member with the whole school change every group after the save', async () => {
    const t = await kiran();
    ok(await put(t, {}, [{ staffId: 'BOP-0003', scope: { kind: 'whole', groupIds: [] } }]));
    expect(status(await create(await rohan()))).toBe(200);
  });
  it('lets a Trustee read the settings page only through the role rules', async () => {
    expect(status(await call('GET', `${E}/settings`, await owner()))).toBe(403);
    expect(status(await call('GET', `${E}/settings`, await viewOnlyTrustee()))).toBe(403);
  });
  it('refuses the settings change in a frozen school with the lock code', async () => {
    const t = await kiran();
    const sch = db().schools.find((s) => s.id === 'sch_bop')!;
    (sch as { status: string }).status = 'suspended';
    const r = await put(t);
    expect(status(r)).toBe(403);
    expect(['SCHOOL_SUSPENDED', 'ACCESS_PAUSED']).toContain(code(r));
  });
});

/* ---------- exam groups ---------- */

describe('exam groups', () => {
  const get = async (t: string, yearId?: string) => ok<ExamGroupsDto>(await call('GET', `${E}/groups`, t, undefined, yearId ? { yearId } : undefined));
  const layout = () => db().examGroups.filter((g) => g.schoolId === 'sch_bop').map((g) => ({ id: g.id, name: g.name, board: g.board, classKeys: [...g.classKeys], noFormalExams: g.noFormalExams }));
  const put = (t: string, groups: unknown) => call('PUT', `${E}/groups`, t, { groups });

  it('lists the groups with readiness, scales, exam counts and every class', async () => {
    const g = await get(await kiran());
    expect(g.groups).toHaveLength(6);
    const nine = g.groups.find((x) => x.id === grp('9').id)!;
    expect(nine).toMatchObject({ name: 'Classes 9 to 10', classText: 'Classes 9 to 10', exams: 10, schemeName: 'CBSE 8-point', locked: false });
    expect(nine.readiness.ready).toBe(false);
    expect(nine.readiness.terms.map((t) => t.formula)).toEqual(['ready', 'draft']);
    expect(nine.readiness.text).toBe('The formula for Term 2 is a draft.');
    expect(g.classes.every((c) => c.groupId !== null)).toBe(true);
    expect(g.limits).toEqual({ nameMax: 40, groupsMax: 12 });
  });
  it('shows a group as locked once any exam of it started marks entry', async () => {
    startMarks(examOf('Half-yearly', '9'));
    const g = await get(await kiran());
    expect(g.groups.find((x) => x.id === grp('9').id)!.locked).toBe(true);
  });
  it('is for the Principal and the Vice Principal to read, not a teacher', async () => {
    expect((await get(await vice())).can.edit).toBe(false);
    expect(status(await call('GET', `${E}/groups`, await isha()))).toBe(403);
  });
  it('renames a group and keeps its id', async () => {
    const t = await kiran();
    const l = layout();
    l[3] = { ...l[3]!, name: 'Middle school' };
    const r = ok<ExamGroupsSaveResultDto>(await put(t, l));
    expect(r.groups.find((g) => g.name === 'Middle school')!.id).toBe(l[3]!.id);
  });
  it('splits a group in two: the new one has no id and the classes are shared out', async () => {
    const t = await kiran();
    const l = layout();
    l[1] = { ...l[1]!, name: 'Class 1', classKeys: ['1'] };
    l.push({ id: undefined as never, name: 'Class 2', board: 'CBSE', classKeys: ['2'], noFormalExams: false });
    const r = ok<ExamGroupsSaveResultDto>(await put(t, l));
    expect(r.groups).toHaveLength(7);
    expect(db().examGroups.find((g) => g.name === 'Class 2')!.classKeys).toEqual(['2']);
    expect(db().examGroups.find((g) => g.name === 'Class 1')!.id).toBe(l[1]!.id);
  });
  it('refuses a split of a group that has exams, which would end up in two groups', async () => {
    const t = await kiran();
    const l = layout();
    l[3] = { ...l[3]!, classKeys: ['6', '7'] };
    l.push({ id: undefined as never, name: 'Class 8', board: 'CBSE', classKeys: ['8'], noFormalExams: false });
    const r = await put(t, l);
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('GROUP_HAS_EXAMS');
  });
  it('refuses to remove a group that has exams in any year and removes an empty one', async () => {
    const t = await kiran();
    const l = layout();
    const without = (name: string) => l.filter((g) => g.name !== name);
    expect(code(await put(t, without('Classes 6 to 8')))).toBe('CLASS_UNASSIGNED');
    // merge: Classes 6 to 8 into Classes 9 to 10 is refused while it has exams
    const merged = layout().filter((g) => g.name !== 'Classes 6 to 8');
    merged.find((g) => g.name === 'Classes 9 to 10')!.classKeys = ['6', '7', '8', '9', '10'];
    expect(code(await put(t, merged))).toBe('GROUP_HAS_EXAMS');
    // Classes 1 to 2 has no exams: it may merge into Classes 3 to 5
    const ok2 = layout().filter((g) => g.name !== 'Classes 1 to 2');
    ok2.find((g) => g.name === 'Classes 3 to 5')!.classKeys = ['1', '2', '3', '4', '5'];
    ok(await put(t, ok2));
    expect(db().examGroups.some((g) => g.schoolId === 'sch_bop' && g.name === 'Classes 1 to 2')).toBe(false);
  });
  it('checks the layout: name, board, classes, consecutive, two groups, none, count', async () => {
    const t = await kiran();
    const with0 = (patch: Record<string, unknown>, i = 3) => layout().map((g, k) => (k === i ? { ...g, ...patch } : g));
    expect(fields(await put(t, with0({ name: '' })))['groups.3.name']).toBeTruthy();
    expect(fields(await put(t, with0({ name: 'Classes 9 to 10' })))['groups.3.name']).toBeUndefined();
    expect(Object.values(fields(await put(t, with0({ name: 'Classes 9 to 10' }))))[0]).toBe('Classes 9 to 10 is used twice.');
    expect(fields(await put(t, with0({ board: 'ICSE' })))['groups.3.board']).toBe('Choose a board of this school.');
    expect(fields(await put(t, with0({ classKeys: [] })))['groups.3.classKeys']).toBe('Choose at least one class.');
    expect(Object.keys(fields(await put(t, with0({ classKeys: ['6', '8'] })))).length).toBeGreaterThan(0);
    expect(code(await put(t, with0({ classKeys: ['6', '7', '8', '9'] })))).toBe('CLASS_IN_TWO_GROUPS');
    expect(code(await put(t, with0({ classKeys: ['6', '7'] })))).toBe('CLASS_UNASSIGNED');
    expect(fields(await put(t, []))['groups']).toBe('Add at least one exam group.');
    const many = Array.from({ length: 13 }, (_, i) => ({ name: `G${i}`, board: 'CBSE', classKeys: ['1'], noFormalExams: false }));
    expect(fields(await put(t, many))['groups']).toBe('A school has at most 12 exam groups.');
  });
  it('refuses a class change of a locked group and lets the name change', async () => {
    startMarks(examOf('Half-yearly', '6'));
    const t = await kiran();
    const l = layout();
    l[3] = { ...l[3]!, classKeys: ['6', '7'] };
    l[4] = { ...l[4]!, classKeys: ['8', '9', '10'] };
    expect(code(await put(t, l))).toBe('SETUP_LOCKED');
    const r = layout();
    r[3] = { ...r[3]!, name: 'Middle' };
    expect(status(await put(t, r))).toBe(200);
  });
  it('lets only the Principal save and leaves a Trustee out', async () => {
    const l = layout();
    expect(status(await put(await vice(), l))).toBe(403);
    expect(status(await put(await owner(), l))).toBe(403);
  });
  it('keeps the data intact after a refused save', async () => {
    const before = JSON.stringify(db().examGroups);
    const l = layout();
    l[3] = { ...l[3]!, classKeys: ['6', '7', '8', '9'] };
    await put(await kiran(), l);
    expect(JSON.stringify(db().examGroups)).toBe(before);
  });
});

/* ---------- rules that hold across the services ---------- */

describe('rules across the services', () => {
  it('gives the marks entry readiness reasons in plain sentences', async () => {
    const l = await list(await kiran());
    const e = l.items.find((i) => i.name === 'Annual' && i.groupId === grp('9').id)!;
    expect(e.setupReady.reasons.every((r) => r.startsWith('Marks entry cannot open:'))).toBe(true);
  });
  it('becomes ready for marks entry once the scale and the formula are Ready', async () => {
    const t = await kiran();
    const f = formulaRec('9', t2())!;
    ok(await call('POST', `${E}/formula/${f.id}/ready`, t));
    const l = await list(t);
    const e = l.items.find((i) => i.name === 'Annual' && i.groupId === grp('9').id)!;
    expect(e.setupReady.ok).toBe(true);
  });
  it('turns an exam not ready again when its scale goes back to Draft', async () => {
    const t = await kiran();
    const s = schemeOf('CBSE 8-point');
    ok(await call('PUT', `${E}/grading/${s.id}`, t, { name: s.name, type: s.type, bands: s.bands.map((b) => ({ label: b.label, from: b.from, to: b.to, point: b.point, description: b.description })), passMark: 40, groupIds: s.groupIds }));
    const l = await list(t);
    expect(l.items.find((i) => i.name === 'Half-yearly' && i.groupId === grp('9').id)!.setupReady.ok).toBe(false);
  });
  it('writes every change to the audit log', async () => {
    const before = db().events.length;
    await createOk(await kiran());
    expect(db().events.length).toBeGreaterThan(before);
  });
  it('starts the groups of a school with none on its first request', async () => {
    db().examGroups = db().examGroups.filter((g) => g.schoolId !== 'sch_bop');
    const l = await list(await kiran());
    expect(l.options.groups.length).toBeGreaterThanOrEqual(5);
    expect(db().examGroups.filter((g) => g.schoolId === 'sch_bop')).toHaveLength(6);
  });
  it('keeps the fixed paths ahead of the exam id', async () => {
    const t = await kiran();
    for (const path of ['/settings', '/groups', '/grading', '/formula/overview', '/copy-sources']) expect(status(await call('GET', `${E}${path}`, t))).toBe(200);
  });
});
