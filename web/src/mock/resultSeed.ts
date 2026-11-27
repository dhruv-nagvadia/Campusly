import { decide } from './approvalService';
import type { ExamRecord, MarkSheetRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { marksAccess } from './marksAccess';
import { requestMarksChange } from './marksChange';
import { dayOf, marksLock, ownerOf, rosterIndex, sheetState, sheetsOfExam, subjectNameOf, type MarksX } from './marksCore';
import { assignedPrincipalX, rid, teacherX } from './marksSeed';
import { divisionResults, newCache } from './resultCore';
import { markInformed, setResultsLimit, saveRemarks } from './resultDesk';
import { acknowledgeResult, familyView, recheckRequest, type FamilyAuth } from './resultFamily';
import { publishResults, sendResults } from './resultPublish';
import { replyRecheck } from './resultRecheck';

/**
 * Demo of Flow 15c-1, run through the real services like the other demos (then the outbox, the audit events and the repeat keys of the seed itself are removed).
 * It is part of `buildSeed()`, called after `seedMarksDemo` and `seedSeatingDemo`. Publishing a division of Class 9 closes grace and unlock for that class (RS19)
 * and the waiting 15b-2 marks change is decided here (a division with a change waiting cannot be published), so a test that needs Class 9 locked, unpublished and
 * with a change waiting starts from `useFreshMockDb({ resultsDemo: false })`.
 *
 * Demo School Bopal, Periodic Test 1, Class 9 (locked in 15b-2):
 * - a new demo parent, Ritu Bhansali (98250 70099, Parent and Student logins), owns the family of the 9-A student at roll 12 (the surname of the family becomes
 *   Bhansali). Nirav Sharma and his Class 2 child are not touched: the other flows depend on them and no exam covers Class 2;
 * - 9-A is Published (version 1): that family has not opened it (the "New" tag); the family of roll 3 has acknowledged it; roll 3 has one Open re-check and
 *   roll 4 one Answered re-check; roll 5 has an AB paper and roll 6 an ML paper; English and Mathematics have remarks for a few students; one mark was corrected
 *   after publishing; roll 8 was informed in person;
 * - 9-B is Awaiting Principal with one `result_publish` request made by the Vice Principal;
 * - one guardian of 9-B (roll 2, not a cast name) has "No access to results" (proposed by the Administrative Officer, approved by the Principal).
 */

const HOUR = 3_600_000;
const PARENT_ID = 'per_ritu';
const PARENT_NAME = 'Ritu Bhansali';
const PARENT_SURNAME = 'Bhansali';
const PARENT_MOBILE = '9825070099';

const asRole = (db: MockDb, school: SchoolRecord, roleKey: string, now: number): MarksX | null => {
  const assignment = db.assignments.find((a) => a.roleKey === roleKey && a.schoolId === school.id && a.kind === 'school');
  const person = db.people.find((p) => p.id === assignment?.personId);
  if (!assignment || !person) return null;
  const today = dayOf(now);
  const acc = marksAccess({ kind: 'school', assignment, person, db, today }, school);
  return acc ? { db, school, person, acc, now, today, lock: marksLock(db, school, now) } : null;
};

const familyOf = (db: MockDb, st: StudentRecord, now: number, mode: 'parent' = 'parent', school?: SchoolRecord): FamilyAuth | null => {
  const g = db.guardians.find((v) => v.familyId === st.familyId && v.primary) ?? db.guardians.find((v) => v.familyId === st.familyId);
  const s = school ?? db.schools.find((v) => v.id === st.schoolId);
  if (!g || !s) return null;
  return { c: { db, school: s, now, today: dayOf(now) }, kids: [st], mode, mobile: g.mobile, personId: `seed_${g.id}`, by: g.name };
};

export function seedResultsDemo(db: MockDb, now: number): void {
  const outbox = [...db.outbox];
  const events = [...db.events];
  const bop = db.schools.find((s) => s.id === 'sch_bop');
  const year = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current');
  const k9 = db.classes.find((c) => c.schoolId === 'sch_bop' && c.yearId === year?.id && c.key === '9');
  const e: ExamRecord | undefined = db.exams.find((v) => v.schoolId === 'sch_bop' && v.yearId === year?.id && v.name === 'Periodic Test 1' && !!k9 && v.classIds.includes(k9.id));
  if (!bop || !k9 || !e || !db.markLocks.some((l) => l.examId === e.id && l.classId === k9.id && l.unlockedAt === undefined)) return;
  const today = dayOf(now);
  const px = assignedPrincipalX(db, bop, now - 5 * HOUR);
  const vx = asRole(db, bop, 'vice_principal', now - 4 * HOUR);
  const ox = asRole(db, bop, 'administrative_officer', now - 3 * HOUR);
  const divA = db.divisions.find((d) => d.classId === k9.id && d.name === 'A');
  const divB = db.divisions.find((d) => d.classId === k9.id && d.name === 'B');
  if (!px || !vx || !ox || !divA || !divB) return;
  const cache = newCache();
  const a = divisionResults(db, e, divA.id, today, cache).students;
  const b = divisionResults(db, e, divB.id, today, cache).students;
  const at = (i: number): StudentRecord | undefined => a[i - 1]?.st;
  const aarav = at(12);
  if (!aarav) return;

  // 0. the marks change that waited since 15b-2 is decided (a division with a change waiting cannot be published, RS3)
  for (const r of db.approvalRequests.filter((v) => v.action === 'marks_change' && v.schoolId === bop.id && (v.status === 'Pending' || v.status === 'Info requested'))) {
    decide(db, r, px.person, 'Approved', { note: 'Checked the answer sheet.' }, now - 6 * HOUR, today);
  }

  // 1. a new demo parent (Ritu Bhansali) signs in with an OTP for the 9-A student at roll 12; Nirav Sharma and his child are not touched
  const own = db.guardians.find((g) => g.familyId === aarav.familyId && g.primary) ?? db.guardians.find((g) => g.familyId === aarav.familyId);
  if (!own || db.people.some((p) => p.id === PARENT_ID || p.mobile === PARENT_MOBILE) || db.guardians.some((g) => g !== own && g.mobile === PARENT_MOBILE)) return;
  for (const st of db.students) if (st.familyId === aarav.familyId) st.lastName = PARENT_SURNAME;
  own.name = PARENT_NAME;
  own.mobile = PARENT_MOBILE;
  own.relation = 'Mother';
  own.receivesMessages = true;
  const classLabel = `Class 9-${divA.name}`;
  db.people.push({
    id: PARENT_ID,
    name: PARENT_NAME,
    mobile: PARENT_MOBILE,
    status: 'active',
    language: 'en',
    privacyAcceptedVersion: null,
    parentConsentPurposes: null,
    studentLogins: [{ studentId: aarav.id, name: `${aarav.firstName} ${aarav.lastName}`, className: classLabel }],
  });
  const asg = { personId: PARENT_ID, startsOn: year?.start ?? '2026-04-01', orgId: bop.orgId, schoolId: bop.id, studentId: aarav.id };
  db.assignments.push({ id: 'asg_ritu_parent_bop', roleKey: 'parent', kind: 'parent', ...asg }, { id: 'asg_ritu_student_bop', roleKey: 'student', kind: 'student', ...asg });

  // 2. an AB and an ML paper (the sheet is locked: written directly, as the seed of 15b-1 would have entered them)
  const english = sheetsOfExam(db, e.id).find((s) => s.divisionId === divA.id && subjectNameOf(db, s.subjectId) === 'English');
  if (english) {
    const comp = sheetState(db, e, english, rosterIndex(db, e.yearId), today).comps[0];
    const ab = at(5);
    const ml = at(6);
    if (comp && ab) (english.values[ab.id] ??= {})[comp.id] = ['AB', now - 22 * HOUR, english.revision, px.person.id];
    if (comp && ml) (english.values[ml.id] ??= {})[comp.id] = ['ML', now - 22 * HOUR, english.revision, px.person.id];
  }

  // 3. subject remarks by the subject teachers
  const remarksBy = (subject: string, texts: [number, string][]): void => {
    const sheet = sheetsOfExam(db, e.id).find((s) => s.divisionId === divA.id && subjectNameOf(db, s.subjectId) === subject);
    if (!sheet) return;
    const owner = ownerOf(db, sheet, today);
    const tx = owner.staffId ? teacherX(db, bop, owner.staffId, now - 4 * HOUR) : null;
    if (!tx) return;
    const remarks = texts.flatMap(([i, text]) => (at(i) ? [{ studentId: (at(i) as StudentRecord).id, text }] : []));
    saveRemarks(tx, { examId: e.id, divisionId: divA.id, subjectId: sheet.subjectId, remarks, clientRequestId: rid() });
  };
  remarksBy('English', [
    [12, 'Reads well. Write longer answers in the grammar section.'],
    [3, 'Careful with spelling.'],
    [4, 'Good effort in the unseen passage.'],
  ]);
  remarksBy('Mathematics', [
    [12, 'Strong in algebra. Revise mensuration.'],
    [3, 'Shows every step of the working.'],
  ]);

  // 4. 9-B waits for the Principal, 9-A is published
  sendResults(vx, { examId: e.id, classId: k9.id, divisionId: divB.id, clientRequestId: rid() });
  publishResults({ ...px, now: now - 2 * HOUR }, { examId: e.id, classId: k9.id, divisionId: divA.id, clientRequestId: rid() });
  const pub = db.resultPublications.find((p) => p.examId === e.id && p.divisionId === divA.id && p.status === 'published');

  // 5. one family acknowledges, two ask for a re-check (one is answered), one is told in person
  const second = at(3);
  const third = at(4);
  const fam2 = second ? familyOf(db, second, now - HOUR) : null;
  const fam3 = third ? familyOf(db, third, now - HOUR) : null;
  if (pub && second && fam2) familyView(fam2, pub.id, second.id);
  if (pub && third && fam3) familyView(fam3, pub.id, third.id);
  if (pub && second && fam2) acknowledgeResult(fam2, pub.id, { childId: second.id, clientRequestId: rid() });
  const subjectId = english?.subjectId;
  if (pub && second && fam2 && subjectId) recheckRequest(fam2, pub.id, { childId: second.id, subjectId, reason: 'The total looks lower than the marks I saw on the paper.', clientRequestId: rid() });
  if (pub && third && fam3 && subjectId) {
    recheckRequest(fam3, pub.id, { childId: third.id, subjectId, reason: 'Please check question 7 again.', clientRequestId: rid() });
    const rc = db.resultRechecks.find((r) => r.studentId === third.id);
    const owner = english ? ownerOf(db, english, today) : null;
    const tx = owner?.staffId ? teacherX(db, bop, owner.staffId, now - 30 * 60_000) : null;
    if (rc && tx) replyRecheck(tx, rc.id, { reply: 'Checked again. The total is correct. Question 7 was marked as per the key.', clientRequestId: rid() });
  }
  const told = at(8);
  if (pub && told) markInformed({ ...px, now: now - 20 * 60_000 }, pub.id, { studentId: told.id, method: 'in_person', clientRequestId: rid() });

  // 6. one mark corrected after publishing (the Principal approves the teacher's request)
  const science = sheetsOfExam(db, e.id).find((s) => s.divisionId === divA.id && subjectNameOf(db, s.subjectId) === 'Science');
  if (pub && science) {
    const owner = ownerOf(db, science, today);
    const tx = owner.staffId ? teacherX(db, bop, owner.staffId, now - 90 * 60_000) : null;
    const st = sheetState(db, e, science, rosterIndex(db, e.yearId), today);
    const row = st.counted[9];
    const comp = st.comps[0];
    if (tx && row && comp) {
      const asked = requestMarksChange(tx, e, science as MarkSheetRecord, { studentId: row.student.id, componentId: comp.id, newValue: String(Math.max(0, comp.max - 2)), reason: 'The second page was not added up.', clientRequestId: rid() });
      const req = db.approvalRequests.find((r) => r.id === asked.requestId);
      if (req) decide(db, req, px.person, 'Approved', { note: 'Checked the answer sheet.' }, now - 60 * 60_000, today);
    }
  }

  // 7. one guardian of 9-B has no access to results
  const limited = b[1]?.st;
  const guardian = limited ? (db.guardians.find((g) => g.familyId === limited.familyId && !g.primary) ?? db.guardians.find((g) => g.familyId === limited.familyId)) : undefined;
  if (limited && guardian) {
    const res = setResultsLimit(ox, limited, guardian, { blocked: true, reason: 'The school holds a court order on this guardian.', letterRef: 'LTR-2026-14', clientRequestId: rid() });
    const req = db.approvalRequests.find((r) => r.id === res.limit.requestId);
    if (req) decide(db, req, px.person, 'Approved', { note: 'Court order is on file.' }, now - 30 * 60_000, today);
  }

  db.outbox.splice(0, db.outbox.length, ...outbox);
  db.events.splice(0, db.events.length, ...events);
  db.markRequests.length = 0;
}
