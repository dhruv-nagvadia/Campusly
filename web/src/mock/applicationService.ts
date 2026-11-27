import type { ConfirmResultDto, SeatRowDto } from '@/api/dto/admissions';
import { addDaysIso, daysBetween } from '@/domain/academic';
import {
  APPLICATION_STAGE_LABELS,
  DOC_REMINDER_DAYS,
  OFFER_REMINDER_DAYS,
  STUDENT_DOC_OF,
  interactionApplies,
  isEarlyStage,
  isRteClass,
  payNeedsReference,
  type OfferLanguage,
  type PayMode,
} from '@/domain/admissions';
import { CLASS_LABELS, type ClassKey } from '@/domain/school';
import { CONSENT_WORDING_VERSION, GUARDIAN_RELATIONS, MAX_GUARDIANS, CATEGORIES, RELIGIONS, fullName } from '@/domain/students';
import { id } from '@/lib/ids';
import { toPaise } from '@/domain/fees';
import { ensureBilled } from './feeService';
import type { AcademicYearRecord, AdmissionSettingsRecord, ApplicationRecord, DivisionRecord, EnrolmentRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { badRequest, HttpError } from './http';
import { fieldError } from './handlers/schools';
import { parentOfferPath, seatsOf, type SeatRow } from './admissionService';
import { logEvent, sendMessage } from './services';
import { classLabelOf, divisionLabelOf } from './studentRules';
import { createStudent, familyOfMobile, findDuplicate, nextAdmissionNo, nextRoll, placedIn, recount, seatsLeft } from './studentService';

/**
 * Flow 10 (D): the rules the application handlers and the demo seed share (sweep of expired offers, early stages, offers,
 * waitlist positions, confirming an admission). Brief: docs/flows/10-enquiry-registration-admission/0-requirements.md
 */

export const LINK_INVALID = 'This link is not valid. Ask the school for a new link.';
const SITE = 'https://app.campusly.example';

export const appName = (a: Pick<ApplicationRecord, 'firstName' | 'middleName' | 'lastName'>): string => fullName(a);
export const appTag = (a: ApplicationRecord): string => `${a.number} ${appName(a)}`;
export const stageLabel = (a: ApplicationRecord): string => APPLICATION_STAGE_LABELS[a.stage];

export function addTimeline(a: ApplicationRecord, by: string, text: string, now: number): void {
  a.timeline.push({ at: now, by, text });
}

/** A message to the parent on WhatsApp (and on SMS when `sms` is set). Phone messages only; staff notices are events. */
export function tellParent(a: ApplicationRecord, text: string, sms = false): void {
  sendMessage('whatsapp', a.mobile, text);
  if (sms) sendMessage('sms', a.mobile, text);
}

export const offerLink = (a: ApplicationRecord): string => `${SITE}${parentOfferPath(a.token)}`;

export const isRteApp = (a: ApplicationRecord): boolean => a.quota === 'rte';

/* ---------- sweep: offers expire by themselves, reminders (D7, D8) ---------- */

/**
 * Called by every handler that lists applications, offers or seats. An offer is valid to the end of its last day: the first
 * read after that sets the application to Expired (the seat is free again) and the Administrative Officer is told through
 * the event log. Reminders to the parent (documents missing after 3 days, offer expiring in 2 days) are written once.
 */
export function sweepAdmissions(db: MockDb, school: SchoolRecord, now: number, today: string): void {
  for (const a of db.applications) {
    if (a.schoolId !== school.id) continue;
    if (a.stage === 'offer_sent' && a.offer) {
      if (a.offer.validUntil < today) {
        a.offer.status = 'expired';
        a.stage = 'expired';
        a.closedReason = 'The offer expired before it was accepted';
        addTimeline(a, 'System', `Offer expired on ${a.offer.validUntil}. The seat is free again.`, now);
        logEvent('offer_expired', `${appTag(a)}: the offer expired and the seat was released. Administrative Officer notified.`);
        tellParent(a, `The admission offer for ${appName(a)} has expired. Please contact ${school.name}.`);
      } else if (daysBetween(today, a.offer.validUntil) <= OFFER_REMINDER_DAYS && !a.timeline.some((t) => t.text.startsWith('Reminder sent: offer'))) {
        const left = daysBetween(today, a.offer.validUntil);
        addTimeline(a, 'System', `Reminder sent: offer ends in ${left} day${left === 1 ? '' : 's'}`, now);
        tellParent(a, `The admission offer for ${appName(a)} ends in ${left} day${left === 1 ? '' : 's'}. Open ${offerLink(a)} to pay and keep the seat.`);
      }
    }
    if (a.stage === 'registered' && a.documents.some((d) => d.mandatory && d.status === 'missing') && today >= addDaysIso(new Date(a.createdAt + 5.5 * 3_600_000).toISOString().slice(0, 10), DOC_REMINDER_DAYS) && !a.timeline.some((t) => t.text.startsWith('Reminder sent: papers'))) {
      addTimeline(a, 'System', 'Reminder sent: papers are still missing', now);
      tellParent(a, `Some papers for ${appName(a)} are still missing. Please upload them at ${SITE}/admission/documents/${a.token}.`);
    }
  }
}

/* ---------- papers and the early stages ---------- */

export const docsSummary = (a: ApplicationRecord): { mandatory: number; verified: number; uploaded: number; missing: number } => {
  const mandatory = a.documents.filter((d) => d.mandatory);
  return {
    mandatory: mandatory.length,
    verified: mandatory.filter((d) => d.status === 'verified').length,
    uploaded: mandatory.filter((d) => d.status === 'uploaded').length,
    missing: mandatory.filter((d) => d.status === 'missing' || d.status === 'rejected').length,
  };
};

export const allMandatoryVerified = (a: ApplicationRecord): boolean => a.documents.filter((d) => d.mandatory).every((d) => d.status === 'verified');

export const interactionAppliesTo = (a: ApplicationRecord, st: AdmissionSettingsRecord): boolean => interactionApplies(a.quota, a.classKey, st.interactionFromClass);

/** "Needs another round" does not count as a result: the interaction is held again. */
export const interactionDone = (a: ApplicationRecord): boolean => !!a.interaction?.result && a.interaction.result !== 'Needs another round';

/** Sets Registered, Documents verified or Interaction from what is true now (only while the application is in these stages). */
export function refreshEarlyStage(a: ApplicationRecord, st: AdmissionSettingsRecord): void {
  if (!isEarlyStage(a.stage)) return;
  const scheduled = interactionAppliesTo(a, st) && !!a.interaction && !a.interaction.result;
  a.stage = scheduled ? 'interaction' : allMandatoryVerified(a) ? 'documents_verified' : 'registered';
}

/* ---------- seats ---------- */

export function seatDto(db: MockDb, school: SchoolRecord, st: AdmissionSettingsRecord, classKey: ClassKey, today: string): SeatRowDto {
  const row: SeatRow = seatsOf(db, school, st, classKey, today);
  const mine = db.applications.filter((a) => a.schoolId === school.id && a.yearId === st.yearId && a.classKey === classKey);
  return {
    classKey,
    classLabel: classTitle(classKey),
    capacity: row.capacity,
    continuing: row.continuing,
    admitted: row.admitted,
    offersHeld: row.offersHeld,
    rteReservedFree: row.rteReservedFree,
    rteReserved: row.rteReserved,
    free: row.free,
    managementLimit: row.managementLimit,
    managementTaken: row.managementTaken,
    open: mine.filter((a) => a.stage === 'registered' || a.stage === 'documents_verified' || a.stage === 'interaction' || a.stage === 'awaiting_principal' || a.stage === 'awaiting_trustee').length,
    waitlisted: mine.filter((a) => a.stage === 'waitlisted').length,
  };
}

export const classTitle = (key: ClassKey): string => (/^\d+$/.test(key) ? `Class ${key}` : CLASS_LABELS[key]);

/** Why an Approve (or an offer) is not possible now, or null. RTE uses only the reserved seats (FR-15-08). */
export function seatBlock(a: ApplicationRecord, seat: SeatRow, st: AdmissionSettingsRecord): string | null {
  const title = classTitle(a.classKey);
  if (a.quota === 'rte') {
    if (!isRteClass(a.classKey, st.rteClass)) return 'RTE seats are only in the entry class set in Admission settings.';
    return seat.rteReservedFree > 0 ? null : `No reserved RTE seat is free in ${title}.`;
  }
  if (seat.free <= 0) return `No seat in ${title}`;
  if (a.quota === 'management' && seat.managementLimit !== null && seat.managementTaken >= seat.managementLimit) {
    return `The management quota of ${title} is full (limit ${seat.managementLimit}).`;
  }
  return null;
}

/** An application before the offer for which the class has no seat. */
export function isNoSeat(a: ApplicationRecord, seat: SeatRow, st: AdmissionSettingsRecord): boolean {
  if (!(a.stage === 'registered' || a.stage === 'documents_verified' || a.stage === 'interaction' || a.stage === 'awaiting_principal' || a.stage === 'awaiting_trustee')) return false;
  if (a.quota === 'rte') return isRteClass(a.classKey, st.rteClass) && seat.rteReservedFree <= 0;
  return seat.free <= 0;
}

/* ---------- waitlist ---------- */

/** The waitlisted children of a class and pool (RTE children wait for the reserved seats, the others for the rest). Position 1 is the longest waiting. */
export function waitlistOf(db: MockDb, schoolId: string, yearId: string | null, classKey: ClassKey, rte: boolean): ApplicationRecord[] {
  return db.applications
    .filter((a) => a.schoolId === schoolId && a.yearId === yearId && a.classKey === classKey && a.stage === 'waitlisted' && (a.quota === 'rte') === rte)
    .sort((x, y) => (x.waitlist?.since ?? 0) - (y.waitlist?.since ?? 0) || x.number.localeCompare(y.number));
}

export const positionOf = (db: MockDb, a: ApplicationRecord): number => waitlistOf(db, a.schoolId, a.yearId, a.classKey, a.quota === 'rte').findIndex((x) => x.id === a.id) + 1;

/* ---------- offers ---------- */

export interface OfferTerms {
  days: number;
  amount: number;
  language: OfferLanguage;
}

/** Puts the offer on the application and holds the seat. The caller has already checked the seat. */
export function putOffer(school: SchoolRecord, a: ApplicationRecord, terms: OfferTerms, byName: string, now: number, today: string): void {
  const amount = a.quota === 'rte' ? 0 : terms.amount;
  const validUntil = addDaysIso(today, terms.days);
  a.offer = { sentAt: now, validUntil, days: terms.days, amount, language: terms.language, status: 'active' };
  a.stage = 'offer_sent';
  delete a.waitlist;
  delete a.closedReason;
  addTimeline(a, byName, `Offer sent, valid until ${validUntil}${amount > 0 ? `, ₹ ${amount.toLocaleString('en-IN')}` : ', no fee'}`, now);
  tellParent(
    a,
    `Admission offer from ${school.name}: ${appName(a)} is offered a seat in ${classTitle(a.classKey)}. ${amount > 0 ? `Pay ₹ ${amount.toLocaleString('en-IN')} to keep the seat. ` : ''}Valid until ${validUntil}. ${offerLink(a)}`,
    true,
  );
  logEvent('offer_sent', `${appTag(a)}, valid until ${validUntil}, by ${byName}`);
}

/* ---------- confirm admission (screen 13, D6) ---------- */

const intakeAllows = (intake: SchoolRecord['intake'], gender: StudentRecord['gender']): boolean => intake === 'coed' || (intake === 'boys' ? gender !== 'female' : gender !== 'male');

export const admissionYear = (db: MockDb, st: AdmissionSettingsRecord): AcademicYearRecord | undefined => db.academicYears.find((y) => y.id === st.yearId);

/** The divisions of the application's class in the admitting year, with room left. */
export function divisionsFor(db: MockDb, st: AdmissionSettingsRecord, a: ApplicationRecord): { division: DivisionRecord; left: number }[] {
  const classIds = db.classes.filter((c) => c.yearId === st.yearId && c.key === a.classKey).map((c) => c.id);
  return db.divisions
    .filter((d) => classIds.includes(d.classId))
    .sort((x, y) => x.name.localeCompare(y.name))
    .map((division) => ({ division, left: seatsLeft(db, division) }));
}

export const docsToCopy = (a: ApplicationRecord): number => a.documents.filter((d) => d.status === 'verified' && STUDENT_DOC_OF[d.type]).length;

/** The next admission number from the Flow 9 sequence (shown on the confirm modal as a preview; given only on confirmation). */
export function nextNumberFor(db: MockDb, school: SchoolRecord, st: AdmissionSettingsRecord): string {
  const year = admissionYear(db, st);
  return nextAdmissionNo(db, school, Number((year?.start ?? new Date().toISOString()).slice(0, 4)));
}

export interface ConfirmInput {
  divisionId: string;
  fee?: { mode: PayMode; reference?: string | undefined; date?: string | undefined } | undefined;
}

/**
 * Creates the student, family link, enrolment, roll number and papers, and closes the application as Admitted. It checks
 * everything first and writes after; if a write fails, every row it added is removed again (all or nothing, BR-15-10).
 */
export function confirmCore(db: MockDb, school: SchoolRecord, st: AdmissionSettingsRecord, a: ApplicationRecord, input: ConfirmInput, byName: string, now: number, today: string, silent = false): ConfirmResultDto {
  if (a.stage !== 'offer_sent' || !a.offer || a.offer.status !== 'active') throw new HttpError(409, 'NOT_OFFERED', 'Only a child with an active offer can be admitted.');
  const year = admissionYear(db, st);
  if (!year) throw badRequest('NO_YEAR', 'Choose the academic year in Admission settings first.');
  const classIds = db.classes.filter((c) => c.yearId === year.id && c.key === a.classKey && c.schoolId === school.id).map((c) => c.id);
  const division = db.divisions.find((d) => d.id === input.divisionId && d.schoolId === school.id && classIds.includes(d.classId));
  if (!division) throw fieldError('divisionId', `Choose a division of ${classTitle(a.classKey)}`);
  if (seatsLeft(db, division) <= 0) throw fieldError('divisionId', `${divisionLabelOf(db, division.id) ?? division.name} is full (${division.capacity})`, 'DIVISION_FULL');
  if (!intakeAllows(school.intake, a.gender)) throw fieldError('divisionId', school.intake === 'boys' ? `${school.name} admits boys only.` : `${school.name} admits girls only.`, 'GENDER_NOT_ALLOWED');
  const dup = findDuplicate(db, school.id, a.firstName, a.lastName, a.dob);
  if (dup) throw new HttpError(409, 'STUDENT_EXISTS', `A student named ${fullName(dup)} (${dup.admissionNo}) with the same date of birth is already in the school. Check before admitting.`);

  const needFee = !isRteApp(a) && a.offer.amount > 0 && !a.offer.paid;
  let paid = a.offer.paid;
  if (needFee) {
    if (!input.fee) throw fieldError('fee.mode', 'Record the admission fee received', 'FEE_NEEDED');
    if (payNeedsReference(input.fee.mode) && !(input.fee.reference ?? '').trim()) throw fieldError('fee.reference', 'Enter the reference of the payment', 'REFERENCE_NEEDED');
    const date = input.fee.date ?? today;
    if (date > today) throw fieldError('fee.date', 'The date cannot be in the future');
    paid = { mode: input.fee.mode, reference: (input.fee.reference ?? '').trim() || 'Cash', at: now, by: byName };
  }

  // the parents become guardians: the father (else the guardian, else the mother) is the primary one
  const parties: { name: string; mobile: string; relation: string; occupation?: string }[] = [];
  if (a.father) parties.push({ name: a.father.name, mobile: a.father.mobile, relation: 'Father', ...(a.father.occupation ? { occupation: a.father.occupation } : {}) });
  if (a.guardian) parties.push({ name: a.guardian.name, mobile: a.guardian.mobile, relation: (GUARDIAN_RELATIONS as readonly string[]).includes(a.guardian.relation ?? '') ? (a.guardian.relation as string) : 'Guardian' });
  if (a.mother) parties.push({ name: a.mother.name, mobile: a.mother.mobile, relation: 'Mother', ...(a.mother.occupation ? { occupation: a.mother.occupation } : {}) });
  const first = parties[0];
  if (!first) throw badRequest('NO_GUARDIAN', 'This application has no parent or guardian with a mobile number.');
  const admissionNo = nextAdmissionNo(db, school, Number(year.start.slice(0, 4)));
  const joinedOn = year.status === 'upcoming' ? year.start : today;

  const before = {
    families: db.families.length,
    guardians: db.guardians.length,
    students: db.students.length,
    enrolments: db.enrolments.length,
    docs: db.studentDocuments.length,
    consents: db.studentConsents.length,
  };
  let result: ConfirmResultDto;
  try {
    const x = a.extras;
    const record: Parameters<typeof createStudent>[3]['student'] = {
      admissionNo,
      firstName: a.firstName,
      lastName: a.lastName,
      gender: a.gender,
      dob: a.dob,
      nationality: x.nationality || 'Indian',
      medium: a.medium,
      bpl: x.bpl === 'yes',
      rte: a.quota === 'rte',
      apaarStatus: x.apaar ? 'generated' : 'not_started',
      joinedOn,
      currentAddress: { line1: a.address.line1, ...(a.address.area ? { area: a.address.area } : {}), city: a.address.city, state: a.address.state, pin: a.address.pin },
      permanentAddress: null,
    };
    if (a.middleName) record.middleName = a.middleName;
    if (x.category && (CATEGORIES as readonly string[]).includes(x.category)) record.category = x.category;
    if (x.religion && (RELIGIONS as readonly string[]).includes(x.religion)) record.religion = x.religion;
    if (x.motherTongue) record.motherTongue = x.motherTongue;
    if (x.cwsn) record.cwsn = x.cwsn;
    if (x.medicalAlert) record.medicalAlert = x.medicalAlert;
    if (x.aadhaar) record.aadhaarLast4 = x.aadhaar.slice(-4);
    if (x.apaar) record.apaarId = x.apaar;
    if (a.previousSchool?.name) record.previousSchool = a.previousSchool.name;

    const made = createStudent(db, school, year, {
      student: record,
      guardian: { name: first.name, relation: first.relation, mobile: first.mobile, ...(first.occupation ? { occupation: first.occupation } : {}) },
      classId: division.classId,
      divisionId: division.id,
      by: byName,
      now,
    });
    const { student, family } = made;
    // the other parents, unless their number belongs to another family or the guardian limit is reached
    for (const p of parties.slice(1)) {
      if (db.guardians.some((g) => g.familyId === family.id && g.mobile === p.mobile)) continue;
      const owner = familyOfMobile(db, school.id, p.mobile);
      if (owner && owner.id !== family.id) continue;
      if (db.guardians.filter((g) => g.familyId === family.id).length >= MAX_GUARDIANS) break;
      db.guardians.push({ id: id('grd'), familyId: family.id, name: p.name, relation: p.relation, mobile: p.mobile, ...(p.occupation ? { occupation: p.occupation } : {}), primary: false, emergency: false, canPickUp: true, receivesMessages: true });
    }
    const en = db.enrolments.find((e: EnrolmentRecord) => e.studentId === student.id && e.yearId === year.id);
    if (en) en.roll = nextRoll(db, division.id);

    // consent for the sensitive fields that were collected with the consent line
    const by = db.guardians.find((g) => g.familyId === family.id && g.mobile === first.mobile);
    const purposes: ('category' | 'religion' | 'aadhaar' | 'apaar')[] = [];
    if (record.category) purposes.push('category');
    if (record.religion) purposes.push('religion');
    if (record.aadhaarLast4) purposes.push('aadhaar');
    if (record.apaarId) purposes.push('apaar');
    for (const purpose of purposes) {
      db.studentConsents.push({ id: id('csn'), studentId: student.id, guardianId: by?.id ?? '', purpose, method: 'app', date: today, wordingVersion: CONSENT_WORDING_VERSION, recordedBy: byName, recordedAt: now });
    }

    // verified papers become the student's papers
    let copied = 0;
    for (const d of a.documents) {
      const type = STUDENT_DOC_OF[d.type];
      if (d.status !== 'verified' || !type || db.studentDocuments.some((s) => s.studentId === student.id && s.type === type)) continue;
      db.studentDocuments.push({
        id: id('sdc'),
        studentId: student.id,
        type,
        fileName: d.fileName ?? `${d.type}.pdf`,
        size: d.size ?? 100_000,
        version: 1,
        status: 'verified',
        uploadedBy: d.uploadedBy ?? 'Parent',
        uploadedAt: d.uploadedAt ?? now,
        verifiedBy: d.verifiedBy ?? byName,
        verifiedAt: d.verifiedAt ?? now,
        previous: [],
      });
      copied++;
    }

    division.enrolled = placedIn(db, division.id).length;
    school.numbersIssued = true;
    if (year.status === 'current') recount(db, school.id);

    a.admission = { studentId: student.id, admissionNo: student.admissionNo, divisionId: division.id, at: now, by: byName };
    a.stage = 'admitted';
    a.offer.status = 'accepted';
    if (paid) a.offer.paid = paid;
    // Flow 11 (Q5): the advance is kept as a credit and set against the Admission fee once the child is billed
    if (a.offer.paid && !isRteApp(a) && a.offer.amount > 0) {
      db.feeCredits.push({ id: id('fcr'), studentId: student.id, yearId: year.id, amount: toPaise(a.offer.amount), reason: 'Admission fee paid at admission', kind: 'admission_advance', at: now });
    }
    ensureBilled(db, student.id, year.id, now);
    delete a.closedReason;
    addTimeline(a, byName, `Admission confirmed. Admission no. ${student.admissionNo}, ${divisionLabelOf(db, division.id) ?? division.name}`, now);
    result = {
      studentId: student.id,
      admissionNo: student.admissionNo,
      name: fullName(student),
      classLabel: classLabelOf(db, division.classId),
      divisionLabel: divisionLabelOf(db, division.id) ?? division.name,
      roll: en?.roll ?? null,
      familyId: family.id,
      linkedFamily: made.newFamily ? null : family.name,
      documentsCopied: copied,
    };
  } catch (e) {
    db.families.length = before.families;
    db.guardians.length = before.guardians;
    db.students.length = before.students;
    db.enrolments.length = before.enrolments;
    db.studentDocuments.length = before.docs;
    db.studentConsents.length = before.consents;
    throw e;
  }
  if (!silent) {
    logEvent('admission_confirmed', `${appTag(a)} admitted as ${result.admissionNo} to ${result.divisionLabel}, by ${byName}`);
    tellParent(a, `${appName(a)} is admitted to ${result.divisionLabel} at ${school.name}. Admission no. ${result.admissionNo}. Welcome!`, true);
  }
  return result;
}
