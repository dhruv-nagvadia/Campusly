import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  BoardTemplateDetailDto,
  BoardTemplatesDto,
  CopySourcesDto,
  ImportCommitResultDto,
  ImportPreviewDto,
  ImportTemplateDto,
  PlannerDto,
  PublishResultDto,
  StartSyllabusInputDto,
  SyllabusChangesResultDto,
  SyllabusSavedDto,
  SyllabusSettingsInputDto,
  SyllabusSettingsResultDto,
  SyllabusSlotDto,
  SyllabusStartedDto,
  UnitInputDto,
} from '@/api/dto/syllabus';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import { resetProgressCounter, setProgressCounter } from './syllabusService';
import {
  anjali,
  call,
  classId,
  code,
  currentYear,
  details,
  divisionId,
  fields,
  isha,
  kiran,
  message,
  ok,
  owner,
  planner,
  rid,
  rohan,
  status,
  subjectId,
  sunil,
  SYL,
  syllabus,
  sylOf,
  teacherCodeOf,
  teacherOf,
  vice,
} from './syllabusTestKit';

pinWorkingDay();
beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterEach(() => resetProgressCounter());

const start = (t: string, over: Partial<StartSyllabusInputDto> & Pick<StartSyllabusInputDto, 'classId' | 'subjectId'>) => call('POST', `${SYL}/syllabi`, t, { stream: '', source: 'manual', clientRequestId: rid(), ...over });
const put = (t: string, id: string, units: UnitInputDto[]) => call('PUT', `${SYL}/syllabi/${id}/structure`, t, { units, clientRequestId: rid() });
const change = (t: string, id: string, reason: string, ops: unknown[], confirm?: boolean) => call('POST', `${SYL}/syllabi/${id}/changes`, t, { reason, ops, ...(confirm ? { confirm } : {}), clientRequestId: rid() });
const REASON = 'Board revised the unit for this year';
const draft8 = () => sylOf('8', 'MAT')!;
const sms = (needle: RegExp): number => getDb().outbox.filter((m) => needle.test(m.body)).length;

const topicsOf = (n: number): { name: string }[] => Array.from({ length: n }, (_, i) => ({ name: `Topic ${i + 1}` }));

describe('14c-1 seed', () => {
  it('has Published, Draft and no-syllabus subjects, planned dates, one locked term and one pending request', () => {
    const db = getDb();
    // two Class 4 syllabi (manual, Published) are added by the 14c-2 demo seed
    expect(db.syllabi.map((s) => [s.status, s.source]).sort()).toEqual([['draft', 'manual'], ['draft', 'template'], ['published', 'manual'], ['published', 'manual'], ['published', 'template'], ['published', 'template']]);
    expect(sylOf('7', 'MAT')).toMatchObject({ status: 'published', version: 1 });
    expect(sylOf('6', 'MAT')?.status).toBe('published');
    expect(sylOf('9', 'SCI')?.status).toBe('draft');
    expect(draft8().units[1]?.chapters[0]?.periods).toBeNull();
    // 7-A and 7-B are planned, 6-A only; 4-A and 4-B come from the 14c-2 demo seed
    const planned = new Set(db.chapterPlans.map((r) => r.divisionId));
    expect(planned).toEqual(new Set([divisionId('7', 'A'), divisionId('7', 'B'), divisionId('6', 'A'), divisionId('4', 'A'), divisionId('4', 'B')]));
    expect(db.planLocks).toHaveLength(1);
    expect(db.planLocks[0]).toMatchObject({ lockedBy: 'Anjali Mehta', termId: currentYear().terms[0]!.id });
    expect(db.planChangeRequests).toHaveLength(1);
    expect(db.planChangeRequests[0]).toMatchObject({ number: 'PCR/26/0001', status: 'pending', divisionId: divisionId('7', 'A') });
    expect(db.syllabusSettings).toEqual([]);
  });

  it('keeps the seed small: the six tables stay under 60 KB of JSON (the saved database is limited)', () => {
    const db = getDb();
    const size = [db.syllabi, db.syllabusChanges, db.chapterPlans, db.planLocks, db.planChangeRequests, db.syllabusSettings].reduce((n, t) => n + JSON.stringify(t).length, 0);
    expect(size).toBeLessThan(60_000);
  });

  it('keeps the units of the starter lists in two terms and never stores ids of the template', () => {
    const m7 = sylOf('7', 'MAT')!;
    const [t1, t2] = currentYear().terms;
    expect(m7.units.map((u) => u.termId)).toEqual([t1!.id, t1!.id, t2!.id]);
    expect(m7.units.every((u) => u.id.startsWith('syu_'))).toBe(true);
  });
});

describe('14c-1 planner and slot (R1, R2, R4)', () => {
  it('shows the Principal every class with tiles, divisions, teachers and plan state', async () => {
    const p = await planner(await kiran());
    expect(p).toMatchObject({ yearStatus: 'current', scopeLine: null, can: { build: true }, readOnlyReason: null });
    expect(p.tiles.published).toBe(4);
    expect(p.tiles.draft).toBe(2);
    expect(p.tiles.noSyllabus).toBeGreaterThan(10);
    const c7 = p.classes.find((c) => c.classId === classId('7'))!;
    const m7 = c7.subjects.find((s) => s.subjectId === subjectId('MAT'))!;
    expect(m7).toMatchObject({ status: 'published', source: 'template', progress: { chaptersDone: 0, chaptersActive: 20, percent: 0 }, can: { open: true, start: false } });
    expect(m7.sourceName).toMatch(/Class 7/);
    expect(m7.divisions.map((d) => [d.label, d.planState, d.locked])).toEqual([['7-A', 'planned', true], ['7-B', 'planned', true]]);
    expect(m7.divisions[0]?.teacherName).toBeTruthy();
    const m6 = p.classes.find((c) => c.classId === classId('6'))!.subjects.find((s) => s.subjectId === subjectId('MAT'))!;
    expect(m6.divisions.map((d) => d.planState)).toEqual(['planned', 'no_plan']);
    const s9 = p.classes.find((c) => c.classId === classId('9'))!.subjects.find((s) => s.subjectId === subjectId('SCI'))!;
    expect(s9).toMatchObject({ status: 'draft', can: { open: true, start: false } });
    expect(s9.divisions.every((d) => d.planState === 'not_published')).toBe(true);
    const none = p.classes.find((c) => c.classId === classId('7'))!.subjects.find((s) => s.status === 'none')!;
    expect(none).toMatchObject({ syllabusId: null, counts: { units: 0, chapters: 0 }, can: { open: false, start: true } });
    expect(p.pendingRequests).toBe(1);
  });

  it('filters by class and by class group', async () => {
    const t = await kiran();
    const one = await planner(t, { classId: classId('7') });
    expect(one.classes.map((c) => c.classLabel)).toEqual(['Class 7']);
    const grp = await planner(t, { groupId: 'primary' });
    expect(grp.classes.every((c) => Number(c.classLabel.replace('Class ', '')) <= 5)).toBe(true);
    expect(grp.groups.map((g) => g.id)).toContain('senior_secondary');
  });

  it('limits a Coordinator and a Section Head to their scope and says why', async () => {
    const a = await planner(await anjali());
    expect(a.scopeLine).toMatch(/^Your scope: /);
    const c11 = a.classes.find((c) => c.classLabel === 'Class 11')!;
    expect(c11.subjects[0]).toMatchObject({ can: { start: false }, readOnlyReason: 'This class is outside your section.' });
    const c8 = a.classes.find((c) => c.classLabel === 'Class 8')!;
    expect(c8.subjects.find((s) => s.status === 'none')?.can.start).toBe(true);
    expect(a.pendingRequests).toBe(1);
    const s = await planner(await sunil());
    expect(s.classes.find((c) => c.classLabel === 'Class 7')!.subjects[0]?.can.start).toBe(false);
    expect(s.pendingRequests).toBe(0);
  });

  it('lets a Trustee read and nobody else outside the builders', async () => {
    const tr = await planner(await owner());
    expect(tr).toMatchObject({ can: { build: false }, readOnlyReason: 'Trustees can read the syllabus but not change it.' });
    expect(tr.classes.find((c) => c.classLabel === 'Class 7')!.subjects[0]?.can.start).toBe(false);
    expect(code(await call('GET', `${SYL}/planner`, await rohan()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${SYL}/planner`, await isha()))).toBe('NOT_ALLOWED');
    expect(status(await call('GET', `${SYL}/planner`, undefined))).toBe(401);
  });

  it('answers the slot of a class subject and refuses a subject the class does not take', async () => {
    const t = await kiran();
    const slot = ok<SyllabusSlotDto>(await call('GET', `${SYL}/slot`, t, undefined, { classId: classId('7'), subjectId: subjectId('MAT'), stream: '' }));
    expect(slot).toMatchObject({ status: 'published', classLabel: 'Class 7', can: { start: false }, syllabusId: sylOf('7', 'MAT')!.id });
    const free = getDb().classSubjects.find((s) => s.classId === classId('8') && s.subjectId !== subjectId('MAT') && !sylOf('8', getDb().subjects.find((x) => x.id === s.subjectId)!.code))!;
    const open = ok<SyllabusSlotDto>(await call('GET', `${SYL}/slot`, t, undefined, { classId: classId('8'), subjectId: free.subjectId, stream: free.stream }));
    expect(open).toMatchObject({ status: 'none', syllabusId: null, can: { start: true } });
    expect(code(await call('GET', `${SYL}/slot`, t, undefined, { classId: classId('8'), subjectId: 'sub_nope', stream: '' }))).toBe('NOT_A_CLASS_SUBJECT');
    expect(status(await call('GET', `${SYL}/slot`, t, undefined, { classId: 'cls_nope', subjectId: subjectId('MAT'), stream: '' }))).toBe(404);
  });
});

describe('14c-1 start a Draft (R1, R6, R7)', () => {
  const free = (key: string) => {
    const slot = getDb().classSubjects.find((s) => s.classId === classId(key) && !getDb().syllabi.some((y) => y.classId === s.classId && y.subjectId === s.subjectId && y.stream === s.stream))!;
    return { classId: classId(key), subjectId: slot.subjectId, stream: slot.stream };
  };

  it('starts an empty Draft by hand and answers the same one for the same request id', async () => {
    const t = await kiran();
    const target = free('8');
    const cid = rid();
    const a = ok<SyllabusStartedDto>(await start(t, { ...target, clientRequestId: cid }));
    expect(a.counts).toEqual({ units: 0, chapters: 0, topics: 0, outcomes: 0 });
    const d = await syllabus(t, a.syllabusId);
    expect(d).toMatchObject({ status: 'draft', source: 'manual', version: 1, can: { editDraft: true, delete: true, change: false, publish: false } });
    expect(d.publishProblems[0]?.code).toBe('NO_CHAPTERS');
    const again = ok<SyllabusStartedDto>(await start(t, { ...target, clientRequestId: cid }));
    expect(again.syllabusId).toBe(a.syllabusId);
    expect(getDb().syllabi.filter((s) => s.id === a.syllabusId)).toHaveLength(1);
  });

  it('refuses a second syllabus for the same class and subject', async () => {
    const r = await start(await kiran(), { classId: classId('7'), subjectId: subjectId('MAT') });
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('SYLLABUS_EXISTS');
    expect(details(r).syllabusId).toBe(sylOf('7', 'MAT')!.id);
  });

  it('starts from a board starter list, which has no dates and keeps the edition in the source name', async () => {
    const t = await kiran();
    const subjects = ok<BoardTemplatesDto>(await call('GET', `${SYL}/templates`, t, undefined, { classId: classId('6'), subjectId: subjectId('MAT') }));
    expect(subjects.items).toHaveLength(1);
    expect(subjects.items[0]).toMatchObject({ id: 'tpl_cbse_6_mat', edition: '2026-27', board: 'CBSE', sourceNote: 'Starter list. Confirm with a school before launch.' });
    const detail = ok<BoardTemplateDetailDto>(await call('GET', `${SYL}/templates/tpl_cbse_6_mat`, t));
    expect(detail.units.length).toBeGreaterThan(1);
    // Class 6 Mathematics already has a syllabus: the list is available, starting is refused
    expect(code(await start(t, { classId: classId('6'), subjectId: subjectId('MAT'), source: 'template', templateId: 'tpl_cbse_6_mat' }))).toBe('SYLLABUS_EXISTS');
    // remove the Draft of Class 9 Science and start it again from the list
    const s9 = sylOf('9', 'SCI')!;
    ok(await call('DELETE', `${SYL}/syllabi/${s9.id}`, t));
    const made = ok<SyllabusStartedDto>(await start(t, { classId: classId('9'), subjectId: subjectId('SCI'), source: 'template', templateId: 'tpl_cbse_9_sci' }));
    expect(made.message).toMatch(/^Draft started with \d+ chapters\.$/);
    const d = await syllabus(t, made.syllabusId);
    expect(d).toMatchObject({ source: 'template', status: 'draft' });
    expect(d.sourceName).toMatch(/Science, Class 9/);
  });

  it('says there is no starter list for a class subject without one, and refuses a list of another class', async () => {
    const t = await kiran();
    const none = ok<BoardTemplatesDto>(await call('GET', `${SYL}/templates`, t, undefined, { classId: classId('7'), subjectId: subjectId('SCI') }));
    expect(none.items).toEqual([]);
    expect(none.reason).toBe('No board template for CBSE Class 7 Science yet.');
    const target = free('8');
    const r = await start(t, { ...target, source: 'template', templateId: 'tpl_cbse_7_mat' });
    expect(code(r)).toBe('TEMPLATE_NOT_FOUND');
    expect(status(await call('GET', `${SYL}/templates/tpl_nope`, t))).toBe(404);
  });

  it('copies another syllabus without its dropped chapters, ticks or dates', async () => {
    const t = await kiran();
    const m7 = sylOf('7', 'MAT')!;
    const target = free('8');
    const sources = ok<CopySourcesDto>(await call('GET', `${SYL}/copy-sources`, t, undefined, { ...target, stream: target.stream }));
    const row = sources.items.find((i) => i.syllabusId === m7.id)!;
    expect(row).toMatchObject({ status: 'published', droppedLeftOut: 0, sameSlot: false });
    expect(row.counts.chapters).toBe(10);
    // drop one chapter of Class 7 Mathematics, then copy
    const chapter = m7.units[1]!.chapters[3]!;
    ok(await change(t, m7.id, REASON, [{ op: 'drop_chapter', chapterId: chapter.id }]));
    const again = ok<CopySourcesDto>(await call('GET', `${SYL}/copy-sources`, t, undefined, target));
    expect(again.items.find((i) => i.syllabusId === m7.id)).toMatchObject({ droppedLeftOut: 1, counts: { chapters: 9 } });
    const made = ok<SyllabusStartedDto>(await start(t, { ...target, source: 'copy', fromSyllabusId: m7.id }));
    expect(made.counts.chapters).toBe(9);
    const d = await syllabus(t, made.syllabusId);
    expect(d.source).toBe('copy');
    expect(d.sourceName).toMatch(/Class 7/);
    expect(d.units.flatMap((u) => u.chapters).every((c) => c.status === 'active' && c.divisionsWithProgress === 0)).toBe(true);
    expect(d.units.flatMap((u) => u.chapters).some((c) => c.id === chapter.id)).toBe(false);
    expect(getDb().chapterPlans.filter((r) => r.syllabusId === made.syllabusId)).toEqual([]);
  });

  it('reports an empty copy list, a missing source and a source outside the scope', async () => {
    const t = await kiran();
    const gone = getDb();
    gone.syllabi.splice(0, gone.syllabi.length);
    const empty = ok<CopySourcesDto>(await call('GET', `${SYL}/copy-sources`, t, undefined, { classId: classId('8'), subjectId: subjectId('MAT'), stream: '' }));
    expect(empty).toEqual({ items: [], reason: 'There is no earlier syllabus to copy.' });
    expect(status(await start(t, { classId: classId('8'), subjectId: subjectId('MAT'), source: 'copy', fromSyllabusId: 'syl_nope' }))).toBe(404);
  });

  it('keeps starting to builders inside their scope', async () => {
    const target = { classId: classId('11'), subjectId: getDb().classSubjects.find((s) => s.classId === classId('11'))!.subjectId, stream: getDb().classSubjects.find((s) => s.classId === classId('11'))!.stream };
    expect(code(await start(await anjali(), target))).toBe('OUT_OF_SCOPE');
    expect(code(await start(await owner(), target))).toBe('READ_ONLY');
    expect(code(await start(await rohan(), target))).toBe('NOT_ALLOWED');
    expect(code(await start(await isha(), target))).toBe('NOT_ALLOWED');
    const own = free('8');
    expect(ok<SyllabusStartedDto>(await start(await anjali(), own)).syllabusId).toBeTruthy();
  });
});

describe('14c-1 edit a Draft, delete a Draft (R5)', () => {
  const unit = (over: Partial<UnitInputDto> = {}): UnitInputDto => ({ name: 'Numbers', chapters: [{ name: 'Integers', periods: 8, topics: [{ name: 'Rules' }], outcomes: [{ text: 'Add integers', topicNames: ['Rules'] }] }], ...over });

  it('saves the tree, keeps ids on a second save and numbers outcome codes', async () => {
    const t = await kiran();
    const d0 = draft8();
    const saved = ok<SyllabusSavedDto>(await put(t, d0.id, [unit({ termId: currentYear().terms[0]!.id }), { name: 'Algebra', chapters: [{ name: 'Equations', periods: 6, topics: [], outcomes: [{ text: 'Solve' }, { text: 'Check' }] }] }]));
    expect(saved.totals).toMatchObject({ units: 2, chapters: 2, topics: 1, outcomes: 3, periods: 14 });
    expect(saved.message).toBe('Draft saved. 2 chapters.');
    const d1 = await syllabus(t, d0.id);
    const c = d1.units[0]!.chapters[0]!;
    expect(c.outcomes[0]).toMatchObject({ code: 'LO-1', topicIds: [c.topics[0]!.id] });
    expect(d1.units[1]!.chapters[0]!.outcomes.map((o) => o.code)).toEqual(['LO-1', 'LO-2']);
    // send it back with the ids and a renamed chapter: nothing is recreated
    const back = d1.units.map((u) => ({ id: u.id, name: u.name, termId: u.termId, chapters: u.chapters.map((ch) => ({ id: ch.id, name: ch.id === c.id ? 'Whole integers' : ch.name, periods: ch.periods, topics: ch.topics.map((x) => ({ id: x.id, name: x.name })), outcomes: ch.outcomes.map((o) => ({ id: o.id, code: o.code, text: o.text, topicIds: o.topicIds })) })) }));
    ok(await put(t, d0.id, back));
    const d2 = await syllabus(t, d0.id);
    expect(d2.units.map((u) => u.id)).toEqual(d1.units.map((u) => u.id));
    expect(d2.units[0]!.chapters[0]).toMatchObject({ id: c.id, name: 'Whole integers' });
    expect(d2.units[0]!.chapters[0]!.outcomes[0]!.id).toBe(c.outcomes[0]!.id);
  });

  it('answers field paths for every problem and a plain limit message', async () => {
    const t = await kiran();
    const id = draft8().id;
    const bad = await put(t, id, [{ name: '', chapters: [{ name: 'A', periods: 0, topics: [], outcomes: [{ text: '' }] }, { name: 'a', periods: null, topics: [], outcomes: [] }] }]);
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(bad)).sort()).toEqual(['units.0.chapters.0.outcomes.0.text', 'units.0.chapters.0.periods', 'units.0.chapters.1.name', 'units.0.name']);
    const wide = await put(t, id, [{ name: 'U', chapters: [{ name: 'C', periods: 1, topics: topicsOf(31), outcomes: [] }] }]);
    expect([status(wide), code(wide)]).toEqual([400, 'LIMIT_EXCEEDED']);
    expect(message(wide)).toBe('A chapter can have up to 30 topics.');
    const term = await put(t, id, [unit({ termId: 'trm_nope' })]);
    expect(fields(term)['units.0.termId']).toBeTruthy();
    expect(draft8().units.length).toBe(2);
  });

  it('refuses a Published syllabus, a closed year, a Trustee, a teacher and a Coordinator out of scope', async () => {
    const t = await kiran();
    const id8 = draft8().id;
    expect(code(await put(t, sylOf('7', 'MAT')!.id, [unit()]))).toBe('SYLLABUS_PUBLISHED');
    expect(code(await put(await owner(), id8, [unit()]))).toBe('READ_ONLY');
    expect(code(await put(await isha(), id8, [unit()]))).toBe('NOT_ALLOWED');
    expect(code(await put(await sunil(), id8, [unit()]))).toBe('OUT_OF_SCOPE');
    currentYear().status = 'closed';
    const r = await put(t, id8, [unit()]);
    expect([status(r), code(r)]).toEqual([409, 'YEAR_CLOSED']);
    expect(status(await put(t, 'syl_nope', [unit()]))).toBe(404);
  });

  it('deletes a Draft with its change log and never a Published syllabus', async () => {
    const t = await kiran();
    const s9 = sylOf('9', 'SCI')!;
    expect(getDb().syllabusChanges.some((c) => c.syllabusId === s9.id)).toBe(true);
    expect(message(await call('DELETE', `${SYL}/syllabi/${s9.id}`, await owner()))).toMatch(/read/i);
    expect(code(await call('DELETE', `${SYL}/syllabi/${s9.id}`, await sunil()))).toBe('OUT_OF_SCOPE');
    expect(code(await call('DELETE', `${SYL}/syllabi/${s9.id}`, await rohan()))).toBe('NOT_ALLOWED');
    expect(ok<{ message: string }>(await call('DELETE', `${SYL}/syllabi/${s9.id}`, t)).message).toBe('Draft deleted.');
    expect(getDb().syllabi.some((s) => s.id === s9.id)).toBe(false);
    expect(getDb().syllabusChanges.some((c) => c.syllabusId === s9.id)).toBe(false);
    expect(status(await call('GET', `${SYL}/syllabi/${s9.id}`, t))).toBe(404);
    expect(code(await call('DELETE', `${SYL}/syllabi/${sylOf('7', 'MAT')!.id}`, t))).toBe('SYLLABUS_PUBLISHED');
  });
});

describe('14c-1 publish (R3)', () => {
  it('lists what is missing, then publishes and tells the teachers once', async () => {
    const t = await kiran();
    const s8 = draft8();
    const blocked = await call('POST', `${SYL}/syllabi/${s8.id}/publish`, t);
    expect([status(blocked), code(blocked)]).toEqual([409, 'CHAPTERS_WITHOUT_PERIODS']);
    expect(details(blocked).chapterIds).toEqual([s8.units[1]!.chapters[0]!.id]);
    const d = await syllabus(t, s8.id);
    expect(d.publishProblems).toHaveLength(1);
    expect(d.can.publish).toBe(false);
    ok(await call('PUT', `${SYL}/syllabi/${s8.id}/structure`, t, { clientRequestId: rid(), units: d.units.map((u) => ({ id: u.id, name: u.name, termId: u.termId, chapters: u.chapters.map((c) => ({ id: c.id, name: c.name, periods: c.periods ?? 7, topics: c.topics.map((x) => ({ id: x.id, name: x.name })), outcomes: [] })) })) }));
    expect((await syllabus(t, s8.id)).can.publish).toBe(true);
    const before = sms(/Syllabus for Class 8 Mathematics is published/);
    const done = ok<PublishResultDto>(await call('POST', `${SYL}/syllabi/${s8.id}/publish`, t));
    expect(done.version).toBe(1);
    expect(done.notifiedTeachers).toBeGreaterThan(0);
    expect(done.message).toMatch(/^Syllabus published\. \d+ teachers? told\.$/);
    expect(sms(/Syllabus for Class 8 Mathematics is published/)).toBeGreaterThan(before);
    const after = await syllabus(t, s8.id);
    expect(after).toMatchObject({ status: 'published', publishedBy: 'Kiran Desai', can: { change: true, editDraft: false, publish: false, delete: false } });
    expect(after.changes[0]).toMatchObject({ kind: 'published', reason: null });
    expect(code(await call('POST', `${SYL}/syllabi/${s8.id}/publish`, t))).toBe('SYLLABUS_PUBLISHED');
  });

  it('refuses an empty Draft and duplicate names, and a person who may not publish', async () => {
    const t = await kiran();
    const s8 = draft8();
    getDb().syllabi.find((s) => s.id === s8.id)!.units = [];
    const none = await call('POST', `${SYL}/syllabi/${s8.id}/publish`, t);
    expect([status(none), code(none)]).toEqual([400, 'NO_CHAPTERS']);
    expect(code(await call('POST', `${SYL}/syllabi/${sylOf('9', 'SCI')!.id}/publish`, await sunil()))).toBe('OUT_OF_SCOPE');
    expect(code(await call('POST', `${SYL}/syllabi/${sylOf('9', 'SCI')!.id}/publish`, await owner()))).toBe('READ_ONLY');
    expect(code(await call('POST', `${SYL}/syllabi/${sylOf('9', 'SCI')!.id}/publish`, await isha()))).toBe('NOT_ALLOWED');
  });

  it('publishes anyway when a division has no teacher and names those divisions', async () => {
    const t = await kiran();
    const s9 = sylOf('9', 'SCI')!;
    getDb().subjectAllocations = getDb().subjectAllocations.filter((r) => !(r.divisionId === divisionId('9', 'B') && r.subjectId === s9.subjectId));
    const done = ok<PublishResultDto>(await call('POST', `${SYL}/syllabi/${s9.id}/publish`, t));
    expect(done.divisionsNoTeacher).toEqual(['9-B']);
    expect((await syllabus(t, s9.id)).divisionsNoTeacher).toEqual(['9-B']);
  });
});

describe('14c-1 reasoned changes to a Published syllabus (R9)', () => {
  const m7 = () => sylOf('7', 'MAT')!;

  it('needs a reason of 10 to 200 characters and at least one change', async () => {
    const t = await kiran();
    const ch = m7().units[0]!.chapters[0]!;
    const short = await change(t, m7().id, 'too short', [{ op: 'set_periods', chapterId: ch.id, periods: 9 }]);
    expect([status(short), code(short)]).toEqual([400, 'REASON_REQUIRED']);
    expect(fields(short).reason).toBeTruthy();
    expect(code(await change(t, m7().id, REASON, []))).toBe('VALIDATION_ERROR');
    expect(m7().version).toBe(1);
  });

  it('saves a batch under one reason, bumps the version once and logs every step', async () => {
    const t = await kiran();
    const s = m7();
    const [u1, u2] = s.units;
    const before = sms(/Syllabus for Class 7 Mathematics was changed/);
    const res = ok<SyllabusChangesResultDto>(
      await change(t, s.id, REASON, [
        { op: 'add_unit', name: 'Mensuration', termId: currentYear().terms[1]!.id },
        { op: 'add_chapter', unitId: u1!.id, name: 'Exponents', periods: 6, topics: ['Laws'], outcomes: [{ text: 'Use the laws', topicNames: ['Laws'] }] },
        { op: 'rename', target: 'chapter', id: u1!.chapters[0]!.id, name: 'Whole numbers and integers' },
        { op: 'set_periods', chapterId: u2!.chapters[0]!.id, periods: 12 },
        { op: 'add_topic', chapterId: u2!.chapters[0]!.id, name: 'Extra topic' },
        { op: 'drop_topic', topicId: u1!.chapters[1]!.topics[0]!.id },
      ]),
    );
    expect(res).toMatchObject({ version: 2, touched: [], orderChangedDivisions: [] });
    expect(res.message).toMatch(/^Changes saved\. \d+ teachers? told\.$/);
    expect(sms(/Syllabus for Class 7 Mathematics was changed/)).toBeGreaterThan(before);
    const d = await syllabus(t, s.id);
    expect(d.version).toBe(2);
    expect(d.units.map((u) => u.name)).toContain('Mensuration');
    expect(d.units[0]!.chapters.map((c) => c.name)).toEqual(expect.arrayContaining(['Exponents', 'Whole numbers and integers']));
    expect(d.units[1]!.chapters[0]!.periods).toBe(12);
    const kinds = d.changes.filter((c) => c.version === 2).map((c) => c.kind);
    expect(kinds).toEqual(expect.arrayContaining(['added_unit', 'added_chapter', 'renamed', 'periods_changed', 'topic_added', 'topic_dropped']));
    expect(d.changes.filter((c) => c.version === 2).every((c) => c.reason === REASON)).toBe(true);
    expect(d.changes.some((c) => c.version === 1)).toBe(true);
    expect(d.changes[0]?.version).toBe(2);
  });

  it('refuses the whole batch when one step is wrong, with the path of the step', async () => {
    const t = await kiran();
    const s = m7();
    const r = await change(t, s.id, REASON, [
      { op: 'set_periods', chapterId: s.units[0]!.chapters[0]!.id, periods: 9 },
      { op: 'add_chapter', unitId: s.units[0]!.id, name: s.units[0]!.chapters[1]!.name, periods: 100 },
      { op: 'rename', target: 'unit', id: s.units[1]!.id, name: ' ' },
    ]);
    expect([status(r), code(r)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(Object.keys(fields(r)).sort()).toEqual(['ops.1.name', 'ops.1.periods', 'ops.2.name']);
    expect(m7().version).toBe(1);
    expect(m7().units[0]!.chapters[0]!.periods).toBe(s.units[0]!.chapters[0]!.periods);
    expect(code(await change(t, s.id, REASON, [{ op: 'set_periods', chapterId: 'syc_nope', periods: 5 }]))).toBe('CHAPTER_NOT_FOUND');
  });

  it('marks a dropped chapter Dropped, keeps it with its reason and keeps the dates of the divisions', async () => {
    const t = await kiran();
    const s = m7();
    const ch = s.units[1]!.chapters[3]!;
    const rowsBefore = getDb().chapterPlans.filter((r) => r.chapterId === ch.id).length;
    ok(await change(t, s.id, REASON, [{ op: 'drop_chapter', chapterId: ch.id }]));
    const d = await syllabus(t, s.id);
    const dropped = d.units[1]!.chapters.find((c) => c.id === ch.id)!;
    expect(dropped).toMatchObject({ status: 'dropped', dropReason: REASON, droppedBy: 'Kiran Desai' });
    expect(d.totals.chapters).toBe(9);
    expect(getDb().chapterPlans.filter((r) => r.chapterId === ch.id)).toHaveLength(rowsBefore);
    // number of the other chapters never changes when one is dropped
    expect(d.units[2]!.chapters[0]!.number).toBe(9);
    expect(code(await change(t, s.id, REASON, [{ op: 'drop_chapter', chapterId: ch.id }]))).toBe('CHAPTER_NOT_FOUND');
  });

  it('keeps at least one chapter', async () => {
    const t = await kiran();
    const s = m7();
    const ids = s.units.flatMap((u) => u.chapters.map((c) => c.id));
    const r = await change(t, s.id, REASON, ids.map((chapterId) => ({ op: 'drop_chapter', chapterId })));
    expect(code(r)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(r))).toEqual(['ops.9.chapterId']);
  });

  it('asks to confirm when divisions have progress and keeps the count in the log (hook for 14c-2)', async () => {
    const t = await kiran();
    const s = m7();
    const ch = s.units[0]!.chapters[0]!;
    setProgressCounter((_db, chapterId) => (chapterId === ch.id ? 2 : 0));
    const ask = await change(t, s.id, REASON, [{ op: 'drop_chapter', chapterId: ch.id }]);
    expect([status(ask), code(ask)]).toEqual([409, 'CONFIRM_REQUIRED']);
    expect(details(ask).chapters).toEqual([{ chapterId: ch.id, chapterName: ch.name, divisions: 2 }]);
    expect(m7().units[0]!.chapters[0]!.status).toBe('active');
    const done = ok<SyllabusChangesResultDto>(await change(t, s.id, REASON, [{ op: 'drop_chapter', chapterId: ch.id }], true));
    expect(done.touched).toEqual([{ chapterId: ch.id, chapterName: ch.name, divisions: 2 }]);
    const d = await syllabus(t, s.id);
    expect(d.changes.find((c) => c.kind === 'dropped_chapter')?.divisionsWithProgress).toBe(2);
    expect(d.units[0]!.chapters[0]!.divisionsWithProgress).toBe(2);
  });

  it('names the divisions whose dates no longer follow the new order', async () => {
    const t = await kiran();
    const s = m7();
    const res = ok<SyllabusChangesResultDto>(await change(t, s.id, REASON, [{ op: 'move', target: 'chapter', id: s.units[0]!.chapters[0]!.id, toIndex: 3 }]));
    expect(res.orderChangedDivisions).toEqual(['7-A', '7-B']);
    const again = ok<SyllabusChangesResultDto>(await change(t, s.id, REASON, [{ op: 'rename', target: 'unit', id: s.units[0]!.id, name: 'Number work' }]));
    expect(again.orderChangedDivisions).toEqual([]);
  });

  it('refuses a Draft, a closed year and people who may not change it', async () => {
    const t = await kiran();
    const ch = m7().units[0]!.chapters[0]!;
    const id7 = m7().id;
    const op = [{ op: 'set_periods', chapterId: ch.id, periods: 9 }];
    expect(code(await change(t, draft8().id, REASON, op))).toBe('SYLLABUS_NOT_PUBLISHED');
    expect(code(await change(await owner(), id7, REASON, op))).toBe('READ_ONLY');
    expect(code(await change(await sunil(), id7, REASON, op))).toBe('OUT_OF_SCOPE');
    expect(code(await change(await rohan(), id7, REASON, op))).toBe('NOT_ALLOWED');
    expect(code(await change(await teacherOf(teacherCodeOf('7', 'A', 'MAT')!), id7, REASON, op))).toBe('NOT_ALLOWED');
    currentYear().status = 'closed';
    expect(code(await change(t, id7, REASON, op))).toBe('YEAR_CLOSED');
  });

  it('is limited by the Coordinator scope and allowed for a Coordinator inside it', async () => {
    const ch = sylOf('7', 'MAT')!.units[0]!.chapters[0]!;
    const res = ok<SyllabusChangesResultDto>(await change(await anjali(), sylOf('7', 'MAT')!.id, REASON, [{ op: 'set_periods', chapterId: ch.id, periods: 9 }]));
    expect(res.version).toBe(2);
  });
});

describe('14c-1 who reads the syllabus (R4)', () => {
  it('lets the teacher of a division read the Published syllabus but not change it, and hides Drafts', async () => {
    const dip = await teacherOf(teacherCodeOf('7', 'A', 'MAT')!);
    const d = await syllabus(dip, sylOf('7', 'MAT')!.id);
    expect(d).toMatchObject({ status: 'published', can: { editDraft: false, change: false, publish: false, delete: false }, readOnlyReason: 'Only the office changes the syllabus.' });
    expect(status(await call('GET', `${SYL}/syllabi/${sylOf('9', 'SCI')!.id}`, dip))).toBe(404);
    expect(status(await call('GET', `${SYL}/syllabi/${sylOf('7', 'MAT')!.id}`, await isha()))).toBe(404);
  });

  it('lets builders and Trustees read every syllabus with a reason when they cannot change it', async () => {
    const s9 = sylOf('9', 'SCI')!;
    expect(await syllabus(await owner(), s9.id)).toMatchObject({ can: { editDraft: false }, readOnlyReason: 'Trustees can read the syllabus but not change it.' });
    expect(await syllabus(await sunil(), s9.id)).toMatchObject({ can: { editDraft: false }, readOnlyReason: 'This class is outside your section.' });
    expect(await syllabus(await vice(), s9.id)).toMatchObject({ can: { editDraft: true } });
    expect(code(await call('GET', `${SYL}/syllabi/${s9.id}`, await rohan()))).toBe('NOT_ALLOWED');
  });

  it('shows a closed year as read only', async () => {
    const t = await kiran();
    const id9 = sylOf('9', 'SCI')!.id;
    currentYear().status = 'closed';
    const d = await syllabus(t, id9);
    expect(d).toMatchObject({ yearStatus: 'closed', can: { editDraft: false }, readOnlyReason: 'This year is closed.' });
    getDb().academicYears.filter((y) => y.schoolId === 'sch_bop' && y.status !== 'closed').forEach((y) => (y.status = 'closed'));
    expect((await planner(t)).readOnlyReason).toBe('This year is closed.');
  });

  it('keeps a suspended school read only', async () => {
    const t = await kiran();
    const id8 = draft8().id;
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    const r = await put(t, id8, [{ name: 'U', chapters: [] }]);
    expect([status(r), code(r)]).toEqual([403, 'SCHOOL_SUSPENDED']);
    expect((await planner(t)).can.build).toBe(false);
  });
});

describe('14c-1 import (R8)', () => {
  const HEAD = ['Unit', 'Chapter', 'Topic', 'Outcome', 'Periods', 'Term', 'Outcome code'];
  let fixed: { classId: string; subjectId: string; stream: string };
  beforeEach(() => {
    fixed = { classId: classId('8'), subjectId: getDb().classSubjects.find((s) => s.classId === classId('8') && s.subjectId !== subjectId('MAT') && !getDb().syllabi.some((y) => y.classId === s.classId && y.subjectId === s.subjectId))!.subjectId, stream: '' };
  });
  const target = () => fixed;
  const rows = (n = 3): string[][] => Array.from({ length: n }, (_, i) => ['Unit 1', `Chapter ${i + 1}`, `Topic ${i + 1}`, `Outcome ${i + 1}`, String(5 + i), 'Term 1', '']);
  const body = (over: Record<string, unknown> = {}) => ({ ...target(), fileName: 'maths.csv', headers: HEAD, rows: rows(), ...over });
  const commit = (t: string, over: Record<string, unknown> = {}) => call('POST', `${SYL}/import/commit`, t, { mode: 'replace', clientRequestId: rid(), ...body(over) });

  it('gives the template with its instruction lines', async () => {
    const tpl = ok<ImportTemplateDto>(await call('GET', `${SYL}/import/template`, await kiran()));
    expect(tpl.fileName).toBe('syllabus-import-template.csv');
    expect(tpl.csv.split('\n').filter((l) => /^"?#/.test(l)).length).toBeGreaterThanOrEqual(3);
    expect(tpl.csv).toContain('Unit,Chapter,Topic,Outcome,Periods,Term,Outcome code');
    expect(code(await call('GET', `${SYL}/import/template`, await owner()))).toBe('READ_ONLY');
    expect(code(await call('GET', `${SYL}/import/template`, await isha()))).toBe('NOT_ALLOWED');
  });

  it('previews without saving anything and counts valid and error rows', async () => {
    const t = await kiran();
    const before = getDb().syllabi.length;
    const p = ok<ImportPreviewDto>(await call('POST', `${SYL}/import/preview`, t, body({ rows: [...rows(2), ['Unit 1', 'Chapter 9', '', '', 'x', '', '']] })));
    expect(p).toMatchObject({ rowsRead: 3, validRows: 2, errorRows: 1, canImport: true, existingDraftId: null, existingDraftCounts: null, readOnlyReason: null });
    expect(p.errors).toEqual([expect.objectContaining({ row: 4, field: 'Periods' })]);
    expect(p.counts).toMatchObject({ units: 1, chapters: 2 });
    expect(p.tree[0]?.chapters.map((c) => c.name)).toEqual(['Chapter 1', 'Chapter 2']);
    expect(getDb().syllabi.length).toBe(before);
  });

  it('imports the valid rows as a Draft and hands back the error rows with a Problem column', async () => {
    const t = await kiran();
    const res = ok<ImportCommitResultDto>(await commit(t, { rows: [...rows(2), ['Unit 1', 'Chapter 9', '', '', 'x', '', '']] }));
    expect(res).toMatchObject({ rowsRead: 3, imported: 2, leftOut: 1, message: '3 rows read, 2 imported as Draft, 1 left out.', counts: { chapters: 2 } });
    expect(res.errorFile?.fileName).toBe('maths-errors.csv');
    expect(res.errorFile?.csv.split('\n')[0]).toBe('Unit,Chapter,Topic,Outcome,Periods,Term,Outcome code,Problem');
    expect(res.errorFile?.csv).toMatch(/Chapter 9/);
    const d = await syllabus(t, res.syllabusId);
    expect(d).toMatchObject({ status: 'draft', source: 'import', sourceName: 'maths.csv' });
    expect(d.changes[0]?.kind).toBe('imported');
    const again = ok<ImportCommitResultDto>(await call('POST', `${SYL}/import/commit`, t, { mode: 'replace', clientRequestId: getDb().syllabi.find((s) => s.id === res.syllabusId)!.clientRequestId, ...body() }));
    expect(again.syllabusId).toBe(res.syllabusId);
  });

  it('gives no error file when every row is valid', async () => {
    expect(ok<ImportCommitResultDto>(await commit(await kiran())).errorFile).toBeNull();
  });

  it('replaces or adds to an existing Draft', async () => {
    const t = await kiran();
    const first = ok<ImportCommitResultDto>(await commit(t));
    const p = ok<ImportPreviewDto>(await call('POST', `${SYL}/import/preview`, t, body({ rows: [['Unit 1', 'Chapter 1', 'Topic 1', '', '', '', ''], ['Unit 1', 'Chapter 4', '', '', '3', '', ''], ['Unit 2', 'Chapter 5', '', '', '4', '', '']] })));
    expect(p.existingDraftId).toBe(first.syllabusId);
    expect(p.existingDraftCounts).toMatchObject({ chapters: 3 });
    const add = ok<ImportCommitResultDto>(await commit(t, { mode: 'add', rows: [['Unit 1', 'Chapter 4', '', '', '3', '', ''], ['Unit 2', 'Chapter 5', '', '', '4', '', '']] }));
    expect(add.syllabusId).toBe(first.syllabusId);
    expect(add.counts).toMatchObject({ units: 2, chapters: 5 });
    const rep = ok<ImportCommitResultDto>(await commit(t, { mode: 'replace', rows: rows(1) }));
    expect(rep.counts).toMatchObject({ units: 1, chapters: 1 });
  });

  it('refuses a Published syllabus, a wrong file type, a file without headings, no valid row and too many rows', async () => {
    const t = await kiran();
    const pub = { classId: classId('7'), subjectId: subjectId('MAT'), stream: '' };
    const p = ok<ImportPreviewDto>(await call('POST', `${SYL}/import/preview`, t, body(pub)));
    expect(p).toMatchObject({ canImport: false });
    expect(p.readOnlyReason).toMatch(/published/);
    expect(code(await commit(t, pub))).toBe('SYLLABUS_PUBLISHED');
    expect(code(await commit(t, { fileName: 'maths.pdf' }))).toBe('FILE_TYPE');
    expect(code(await commit(t, { headers: ['Name', 'Age'], rows: [['a', '1']] }))).toBe('FILE_UNREADABLE');
    expect(code(await commit(t, { headers: ['Unit', 'Topic'], rows: [['a', 'b']] }))).toBe('HEADERS_MISSING');
    expect(code(await commit(t, { rows: [] }))).toBe('NO_ROWS');
    expect(code(await commit(t, { rows: [['Unit 1', 'Chapter 1', '', '', 'x', '', '']] }))).toBe('NOTHING_TO_IMPORT');
    const many = Array.from({ length: 2001 }, (_, i) => [`U${i % 20}`, `C${i}`, '', '', '1', '', '']);
    expect(code(await commit(t, { rows: many }))).toBe('TOO_MANY_ROWS');
    const part = ok<ImportCommitResultDto>(await commit(t, { rows: Array.from({ length: 2000 }, (_, i) => [`U${Math.floor(i / 100)}`, `C${i}`, '', '', '1', '', '']) }));
    expect(part).toMatchObject({ rowsRead: 2000, imported: 150, leftOut: 1850 });
    expect(part.errorFile?.csv.split('\n')).toHaveLength(1851);
  });

  it('stops at the limits of the syllabus and keeps the scope rules', async () => {
    const t = await kiran();
    // rows beyond 150 chapters are left out as error rows; adding to a full Draft is refused
    const many = Array.from({ length: 151 }, (_, i) => [`U${Math.floor(i / 10)}`, `C${i}`, '', '', '1', '', '']);
    const full = ok<ImportCommitResultDto>(await commit(t, { rows: many }));
    expect(full).toMatchObject({ imported: 150, leftOut: 1, counts: { units: 15, chapters: 150 } });
    expect(code(await commit(t, { mode: 'add', rows: [['Extra', 'One more', '', '', '2', '', '']] }))).toBe('LIMIT_EXCEEDED');
    const units = Array.from({ length: 31 }, (_, i) => ['U' + i, 'C' + i, '', '', '1', '', '']);
    expect(ok<ImportCommitResultDto>(await commit(t, { rows: units })).counts.units).toBe(30);
    expect(code(await commit(await owner()))).toBe('READ_ONLY');
    expect(code(await commit(await sunil()))).toBe('OUT_OF_SCOPE');
    expect(code(await commit(await isha()))).toBe('NOT_ALLOWED');
  });

  it('accepts instruction lines before the headings, as in the template, and an Excel-style number cell', async () => {
    const t = await kiran();
    const res = ok<ImportCommitResultDto>(await commit(t, { headers: ['# Campusly syllabus import'], rows: [['# more'], HEAD, ['Unit 1', 'Chapter 1', '', '', 8 as unknown as string, '', '']] }));
    expect(res).toMatchObject({ rowsRead: 1, imported: 1, leftOut: 0 });
  });
});

describe('14c-1 settings (R31)', () => {
  const good = (r: SyllabusSettingsResultDto): SyllabusSettingsInputDto => ({ ...r.settings });
  const save = (t: string, b: SyllabusSettingsInputDto) => call('PUT', `${SYL}/settings`, t, b);

  it('shows the standard settings until the Principal saves, with the default finish date and a preview', async () => {
    const r = ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, await kiran()));
    expect(r).toMatchObject({ saved: false, updatedBy: null, can: { edit: true }, readOnlyReason: null });
    expect(r.settings).toMatchObject({ lessonPlansFor: 'all', planFrequency: 'weekly', backDateDays: 7 });
    expect(r.plannedFinishDefault).toBe(r.settings.plannedFinish);
    expect(r.plannedFinishDefault.slice(0, 7)).toBe(`${currentYear().end.slice(0, 4)}-02`);
    expect(r.preview.length).toBeGreaterThanOrEqual(3);
    expect(r.yearStart).toBe(currentYear().start);
  });

  it('saves for the Principal only and answers a reason to the others', async () => {
    const t = await kiran();
    const r = ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, t));
    const next = { ...good(r), backDateDays: 3, teacherLagLevel: 3, principalLagLevel: 6 };
    const saved = ok<SyllabusSettingsResultDto>(await save(t, next));
    expect(saved).toMatchObject({ saved: true, updatedBy: 'Kiran Desai', settings: { backDateDays: 3, teacherLagLevel: 3, principalLagLevel: 6 } });
    expect(getDb().syllabusSettings).toHaveLength(1);
    expect(ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, t)).saved).toBe(true);
    const v = ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, await vice()));
    expect(v).toMatchObject({ saved: true, can: { edit: false }, readOnlyReason: 'Only the Principal changes these settings.' });
    expect(code(await save(await vice(), next))).toBe('NOT_ALLOWED');
    expect(code(await save(await anjali(), next))).toBe('NOT_ALLOWED');
    expect(code(await save(await owner(), next))).toBe('NOT_ALLOWED');
    expect(ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, await owner())).readOnlyReason).toBe('Trustees can read the syllabus but not change it.');
    expect(code(await call('GET', `${SYL}/settings`, await isha()))).toBe('NOT_ALLOWED');
  });

  it('answers a field for each bad value', async () => {
    const t = await kiran();
    const r = ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, t));
    const bad = await save(t, { ...good(r), dueTime: '25:61', alertRepeatDays: 31, plannedFinish: '2031-01-01', lessonPlansFor: 'sections', sections: [] });
    expect([status(bad), code(bad)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(Object.keys(fields(bad)).sort()).toEqual(['alertRepeatDays', 'dueTime', 'plannedFinish', 'sections']);
    expect(getDb().syllabusSettings).toEqual([]);
  });

  it('asks to confirm hiding Lesson plan and refuses Per chapter', async () => {
    const t = await kiran();
    const r = ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, t));
    const hide = await save(t, { ...good(r), lessonPlansFor: 'none' });
    expect([status(hide), code(hide)]).toEqual([409, 'CONFIRM_REQUIRED']);
    expect(message(hide)).toBe('Teachers will no longer see Lesson plan and no reminders will be sent.');
    expect(getDb().syllabusSettings).toEqual([]);
    expect(ok<SyllabusSettingsResultDto>(await save(t, { ...good(r), lessonPlansFor: 'none', confirm: true })).settings.lessonPlansFor).toBe('none');
    const freq = await save(t, { ...good(r), planFrequency: 'chapter' });
    expect([status(freq), code(freq)]).toEqual([400, 'FREQUENCY_NOT_AVAILABLE']);
  });

  it('is read only in a closed year and for a suspended school', async () => {
    const t = await kiran();
    const r = ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, t));
    const school = getDb().schools.find((s) => s.id === 'sch_bop')!;
    const was = school.status;
    school.status = 'suspended';
    expect(code(await save(t, good(r)))).toBe('SCHOOL_SUSPENDED');
    school.status = was;
    getDb().academicYears.filter((y) => y.schoolId === 'sch_bop').forEach((y) => (y.status = 'closed'));
    const closed = ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, t));
    expect(closed).toMatchObject({ can: { edit: false }, readOnlyReason: 'This year is closed.' });
    expect(code(await save(t, good(closed)))).toBe('YEAR_CLOSED');
  });
});

describe('14c-1 the planner as typed for the screens', () => {
  it('is typed as the contract says', async () => {
    const p: PlannerDto = await planner(await kiran());
    expect(Object.keys(p).sort()).toEqual(['can', 'classes', 'groups', 'pendingRequests', 'readOnlyReason', 'scopeLine', 'tiles', 'yearId', 'yearLabel', 'yearStatus']);
  });
});
