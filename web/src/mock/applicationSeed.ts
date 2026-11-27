import { addDaysIso } from '@/domain/academic';
import { ageCheck, type ApplicationStage, type Quota } from '@/domain/admissions';
import type { ClassKey } from '@/domain/school';
import type { StudentGender } from '@/domain/students';
import type { AdmissionSettingsRecord, ApplicationRecord, MockDb, SchoolRecord } from './db';
import { createApplication, seatsOf } from './admissionService';
import { confirmCore, divisionsFor, refreshEarlyStage } from './applicationService';

/**
 * Demo applications of Demo School Bopal for its Upcoming year (flow 10): about 30 across every stage, with registration
 * fees, papers in every state, interactions, offers (one ends in 2 days, one ended yesterday and is released by the first
 * read), a waitlist, two admitted children who became real students, and six RTE applications. All dates are relative to
 * `now`. Runs after enquirySeed: enquiries that are Registered but have no application get one here.
 */

const DAY = 86_400_000;
const PRINCIPAL = 'Kiran Desai';
const OFFICER = 'Rohan Patel';
const COUNSELLOR = 'Neha Shah';
const COORDINATOR = 'Anjali Mehta';
const PARENT = 'Parent (online)';

type DocPlan = 'none' | 'some' | 'uploaded' | 'verified' | 'rejected';

interface Spec {
  first: string;
  last: string;
  gender: StudentGender;
  cls: ClassKey;
  /** Age on the cut-off date in whole years (default: the minimum age of the class). */
  age?: number;
  quota?: Quota;
  stage: ApplicationStage;
  /** Days ago the application was made. */
  ago: number;
  docs: DocPlan;
  father: string;
  by?: string;
  prev?: string;
  category?: string;
  fee?: 'UPI' | 'Cash' | 'Card';
  note?: string;
  /** The father's mobile is already a guardian of a Bopal family: the child joins that family on admission. */
  link?: boolean;
}

const SPECS: Spec[] = [
  // Nursery (the RTE entry class: 6 of 25 seats are reserved)
  { first: 'Aarohi', last: 'Parmar', gender: 'female', cls: 'nursery', stage: 'registered', ago: 1, docs: 'none', father: 'Mukesh', fee: 'UPI' },
  { first: 'Vedant', last: 'Thakkar', gender: 'male', cls: 'nursery', stage: 'registered', ago: 2, docs: 'some', father: 'Ketan', fee: 'Cash' },
  { first: 'Riya', last: 'Solanki', gender: 'female', cls: 'nursery', quota: 'rte', stage: 'registered', ago: 4, docs: 'none', father: 'Suresh', category: 'SC' },
  { first: 'Om', last: 'Vaghela', gender: 'male', cls: 'nursery', quota: 'rte', stage: 'registered', ago: 3, docs: 'some', father: 'Dinesh', category: 'OBC' },
  { first: 'Jiya', last: 'Chauhan', gender: 'female', cls: 'nursery', quota: 'rte', stage: 'documents_verified', ago: 8, docs: 'verified', father: 'Hitesh', category: 'ST' },
  { first: 'Nirav', last: 'Rathod', gender: 'male', cls: 'nursery', quota: 'rte', stage: 'awaiting_principal', ago: 12, docs: 'verified', father: 'Jignesh', category: 'EWS' },
  { first: 'Mahi', last: 'Zala', gender: 'female', cls: 'nursery', quota: 'rte', stage: 'offer_sent', ago: 16, docs: 'verified', father: 'Kamlesh', category: 'SC' },
  { first: 'Trisha', last: 'Brahmbhatt', gender: 'female', cls: 'nursery', quota: 'rte', stage: 'admitted', ago: 24, docs: 'verified', father: 'Nilesh', category: 'OBC' },
  // Jr KG (seats free; one child waits although a seat is free, because an offer was withdrawn)
  { first: 'Meera', last: 'Joshi', gender: 'female', cls: 'jr_kg', stage: 'registered', ago: 5, docs: 'none', father: 'Paresh', fee: 'UPI' },
  { first: 'Zoya', last: 'Sheikh', gender: 'female', cls: 'jr_kg', stage: 'documents_verified', ago: 9, docs: 'verified', father: 'Imran', fee: 'Card', by: COUNSELLOR },
  { first: 'Prisha', last: 'Pandya', gender: 'female', cls: 'jr_kg', stage: 'waitlisted', ago: 14, docs: 'verified', father: 'Ritesh', fee: 'UPI', note: 'Waiting for a seat to be free' },
  { first: 'Heer', last: 'Menon', gender: 'female', cls: 'jr_kg', stage: 'withdrawn', ago: 18, docs: 'verified', father: 'Sanjay', fee: 'Cash', note: 'The family moved to another city' },
  // Sr KG (full: the waitlist is real; one child is below the minimum age)
  { first: 'Tara', last: 'Amin', gender: 'female', cls: 'sr_kg', age: 4, stage: 'awaiting_principal', ago: 11, docs: 'verified', father: 'Vijay', fee: 'UPI', note: 'The child turns 5 two months after the cut-off date. Parents ask for age relaxation.' },
  { first: 'Disha', last: 'Trivedi', gender: 'female', cls: 'sr_kg', stage: 'waitlisted', ago: 20, docs: 'verified', father: 'Amit', fee: 'UPI' },
  { first: 'Yash', last: 'Bhatt', gender: 'male', cls: 'sr_kg', stage: 'waitlisted', ago: 19, docs: 'verified', father: 'Bhavesh', fee: 'Cash' },
  { first: 'Fatima', last: 'Khan', gender: 'female', cls: 'sr_kg', stage: 'waitlisted', ago: 17, docs: 'verified', father: 'Faisal', fee: 'UPI' },
  { first: 'Myra', last: 'Patel', gender: 'female', cls: 'sr_kg', stage: 'admitted', ago: 27, docs: 'verified', father: 'Rajan', fee: 'UPI', link: true },
  { first: 'Krish', last: 'Patel', gender: 'male', cls: 'sr_kg', stage: 'offer_sent', ago: 15, docs: 'verified', father: 'Rajesh', fee: 'UPI' },
  // Class 1
  { first: 'Kabir', last: 'Solanki', gender: 'male', cls: '1', stage: 'registered', ago: 6, docs: 'rejected', father: 'Mahesh', prev: 'Little Flower School', fee: 'Cash' },
  { first: 'Anika', last: 'Raval', gender: 'female', cls: '1', stage: 'documents_verified', ago: 10, docs: 'verified', father: 'Kunal', prev: 'Navrachana School', fee: 'UPI' },
  { first: 'Dev', last: 'Chauhan', gender: 'male', cls: '1', stage: 'awaiting_principal', ago: 13, docs: 'verified', father: 'Sahil', prev: 'Zydus School for Excellence', fee: 'Card' },
  { first: 'Saanvi', last: 'Gandhi', gender: 'female', cls: '1', stage: 'offer_sent', ago: 12, docs: 'verified', father: 'Neel', prev: 'Little Flower School', fee: 'UPI' },
  { first: 'Gauri', last: 'Rathod', gender: 'female', cls: '1', stage: 'offer_sent', ago: 22, docs: 'verified', father: 'Ketan', prev: 'St. Xavier Primary School', fee: 'UPI' },
  { first: 'Rohit', last: 'Desai', gender: 'male', cls: '1', stage: 'admitted', ago: 26, docs: 'verified', father: 'Harsh', prev: 'Navrachana School', fee: 'Card' },
  // Class 5 (interaction from Class 1) and Class 9 (the Coordinator records the result)
  { first: 'Rudra', last: 'Dave', gender: 'male', cls: '5', stage: 'documents_verified', ago: 7, docs: 'verified', father: 'Mihir', prev: 'Little Flower School', fee: 'UPI' },
  { first: 'Pari', last: 'Mehta', gender: 'female', cls: '5', stage: 'interaction', ago: 8, docs: 'verified', father: 'Vivek', prev: 'Zydus School for Excellence', fee: 'Cash' },
  { first: 'Aditya', last: 'Kapadia', gender: 'male', cls: '5', quota: 'management', stage: 'awaiting_trustee', ago: 14, docs: 'verified', father: 'Dhaval', prev: 'St. Xavier Primary School', fee: 'Card' },
  { first: 'Meet', last: 'Singh', gender: 'male', cls: '5', age: 13, stage: 'rejected', ago: 28, docs: 'verified', father: 'Harpreet', prev: 'Government Primary School, Bopal', fee: 'Cash', note: 'The child is above the usual age for Class 5 and the interaction was not suitable.' },
  { first: 'Hriday', last: 'Modi', gender: 'male', cls: '9', stage: 'interaction', ago: 5, docs: 'verified', father: 'Chirag', prev: 'Navrachana School', fee: 'UPI' },
];

export function applicationSeed(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  const st = school && db.admissionSettings.find((x) => x.schoolId === school.id);
  const year = st && db.academicYears.find((y) => y.id === st.yearId);
  if (!school || !st || !year) return;
  const today = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const cutoffYear = Number(st.cutoffDate.slice(0, 4));

  // Sr KG is full on purpose: capacity = children who continue + 1 admitted + 1 offer held
  const srCls = db.classes.find((c) => c.yearId === year.id && c.key === 'sr_kg');
  const srDiv = srCls && db.divisions.find((d) => d.classId === srCls.id);
  if (srDiv) srDiv.capacity = seatsOf(db, school, st, 'sr_kg', today).continuing + 2;

  let n = 0;
  const mobile = (): string => `97310${String(10000 + (n++) * 3).slice(-5)}`;
  const made: { rec: ApplicationRecord; spec: Spec }[] = [];
  let receipts = 0;

  const sibling = db.guardians.find((g) => db.families.some((f) => f.id === g.familyId && f.schoolId === school.id) && db.students.some((x) => x.familyId === g.familyId));
  const siblingFamily = sibling && db.families.find((f) => f.id === sibling.familyId);

  for (const raw of SPECS) {
    const spec: Spec = raw.link && sibling && siblingFamily ? { ...raw, last: siblingFamily.name.replace(/ family$/, ''), father: sibling.name.split(' ')[0] ?? raw.father } : raw;
    const created = now - spec.ago * DAY;
    const age = spec.age ?? ageCheck('2000-01-01', spec.cls, '2000-01-01', st.minAge).minYears;
    const dob = `${cutoffYear - age - 1}-08-12`;
    const phone = raw.link && sibling ? sibling.mobile : mobile();
    const category = spec.category;
    const rec = createApplication(db, school, st, {
      firstName: spec.first,
      lastName: spec.last,
      gender: spec.gender,
      dob,
      classKey: spec.cls,
      ...(spec.prev ? { previousSchool: { name: spec.prev, classKey: spec.cls === '1' ? 'Sr KG' : String(Number(spec.cls) - 1) } } : {}),
      father: { name: raw.link && sibling ? sibling.name : `${spec.father} ${spec.last}`, mobile: phone, occupation: 'Business' },
      mother: { name: `Hetal ${spec.last}`, mobile: `97320${String(10000 + n * 3).slice(-5)}`, occupation: 'Homemaker' },
      mobile: phone,
      address: { line1: `${10 + n} Sarjan Society`, area: 'Bopal', city: 'Ahmedabad', state: 'Gujarat', pin: '380058' },
      source: ['Walk-in', 'Website form', 'Parent referral', 'QR at reception'][n % 4] ?? 'Walk-in',
      extras: { ...(category ? { category } : {}), motherTongue: 'Gujarati' },
      extrasConsent: !!category,
      quota: spec.quota ?? 'general',
      ...(spec.stage === 'awaiting_principal' && spec.age === 4 ? { ageRelaxationReason: 'The child turns 5 on 2 June 2027, two months after the cut-off date.' } : {}),
      by: spec.by ?? (spec.ago > 12 ? OFFICER : COUNSELLOR),
      now: created,
      today: addDaysIso(today, -spec.ago),
    });
    rec.timeline[0] = { at: created, by: rec.createdBy, text: 'Registered' };
    if (spec.quota !== 'rte' && spec.fee) {
      receipts++;
      rec.fee = { amount: st.registrationFee, mode: spec.fee, reference: spec.fee === 'Cash' ? 'Cash' : `${spec.fee === 'UPI' ? 'UPI' : 'CARD'}${700000 + receipts * 137}`, receiptNo: `REG/${today.slice(2, 4)}/${String(receipts).padStart(4, '0')}`, collectedBy: rec.createdBy, at: created, status: 'received' };
      rec.timeline.push({ at: created + 60_000, by: rec.createdBy, text: `Registration fee ₹ ${st.registrationFee} received by ${spec.fee}, receipt ${rec.fee.receiptNo}` });
    }
    // an enquiry that was waiting as Registered gets this application (same first name, else none)
    const enq = db.enquiries.find((e) => e.schoolId === school.id && e.stage === 'registered' && !e.applicationId && e.firstName === spec.first);
    if (enq) {
      rec.enquiryId = enq.id;
      enq.applicationId = rec.id;
    }
    setDocuments(rec, spec.docs, created);
    made.push({ rec, spec });
  }

  for (const { rec, spec } of made) advance(db, school, st, rec, spec, now, today);
  linkLeftoverEnquiries(db, school, st, now, today, mobile);

}

/* ---------- papers ---------- */

function setDocuments(rec: ApplicationRecord, plan: DocPlan, at: number): void {
  rec.documents.forEach((d, i) => {
    const file = `${d.type}.${d.type === 'passport_photo' ? 'jpg' : 'pdf'}`;
    const up = () => {
      d.status = 'uploaded';
      d.fileName = file;
      d.size = 180_000 + i * 21_000;
      d.uploadedBy = PARENT;
      d.uploadedAt = at + 3_600_000;
    };
    const verify = () => {
      up();
      d.status = 'verified';
      d.verifiedBy = 'Rohan Patel';
      d.verifiedAt = at + 2 * 3_600_000;
    };
    if (plan === 'verified') {
      if (d.mandatory || i % 2 === 0) verify();
    } else if (plan === 'uploaded') {
      up();
    } else if (plan === 'some') {
      if (i < 2) up();
    } else if (plan === 'rejected') {
      if (i === 0) {
        up();
        d.status = 'rejected';
        d.rejectReason = 'The photo is blurred. Upload a clear copy.';
      } else verify();
    }
  });
}

/* ---------- moving an application to its stage ---------- */

function advance(db: MockDb, school: SchoolRecord, st: AdmissionSettingsRecord, rec: ApplicationRecord, spec: Spec, now: number, today: string): void {
  const t0 = rec.createdAt;
  const at = (days: number) => t0 + days * DAY;
  const log = (days: number, by: string, text: string) => rec.timeline.push({ at: Math.min(now - 60_000, at(days)), by, text });
  if (spec.docs === 'verified') log(1, OFFICER, 'Every mandatory paper verified');
  if (spec.docs === 'rejected') log(1, OFFICER, 'Birth certificate rejected: The photo is blurred. Upload a clear copy.');
  refreshEarlyStage(rec, st);

  const interactionFrom = st.interactionFromClass;
  const needsInteraction = rec.quota !== 'rte' && !!interactionFrom && ['1', '5', '9'].includes(rec.classKey);
  const holdInteraction = (result: string | null, whenDays: number) => {
    const date = addDaysIso(today, whenDays);
    rec.interaction = { date, time: '10:30', mode: 'In person' };
    if (result) {
      rec.interaction.result = result;
      rec.interaction.remarks = 'Speaks clearly, confident and curious. Reads simple words.';
      rec.interaction.recordedBy = rec.classKey === '9' ? COORDINATOR : OFFICER;
      rec.interaction.recordedAt = now - 2 * DAY;
    }
    log(Math.max(1, spec.ago - 3), COUNSELLOR, `Interaction scheduled on ${date} at 10:30 (In person)`);
  };

  switch (spec.stage) {
    case 'registered':
    case 'documents_verified':
      if (spec.stage === 'documents_verified' && rec.classKey === '1') holdInteraction('Suitable', -2);
      refreshEarlyStage(rec, st);
      break;
    case 'interaction':
      holdInteraction(null, rec.classKey === '9' ? 0 : 3);
      refreshEarlyStage(rec, st);
      break;
    case 'awaiting_principal':
      if (needsInteraction) holdInteraction('Suitable', -3);
      rec.stage = 'awaiting_principal';
      log(spec.ago - 2, OFFICER, 'Sent to the Principal');
      break;
    case 'awaiting_trustee':
      holdInteraction('Suitable', -4);
      rec.decisions.push({ kind: 'approve', by: 'principal', byName: PRINCIPAL, at: now - DAY, note: 'Within the management limit for Class 5.', terms: { days: st.offerDays, amount: 10_000, language: 'English' } });
      rec.stage = 'awaiting_trustee';
      log(spec.ago - 2, OFFICER, 'Sent to the Principal');
      log(spec.ago - 1, PRINCIPAL, 'Approved by the Principal. Sent to Trustee for approval.');
      break;
    case 'offer_sent':
    case 'admitted': {
      if (needsInteraction) holdInteraction('Suitable', -spec.ago + 5);
      const rte = rec.quota === 'rte';
      const sentDaysAgo = spec.stage === 'admitted' ? spec.ago - 6 : spec.ago <= 12 ? 5 : spec.ago >= 22 ? 9 : 3;
      const sent = now - sentDaysAgo * DAY;
      const days = 7;
      // Saanvi's offer ends in 2 days, Gauri's ended yesterday (the first read releases it), the others have time left
      const left = spec.first === 'Saanvi' ? 2 : spec.first === 'Gauri' ? -1 : spec.first === 'Mahi' ? 5 : spec.first === 'Krish' ? 4 : 3;
      rec.decisions.push({ kind: 'approve', by: 'principal', byName: PRINCIPAL, at: sent - 3_600_000, terms: { days, amount: rte ? 0 : 10_000, language: 'English' } });
      rec.offer = { sentAt: sent, validUntil: addDaysIso(today, left), days, amount: rte ? 0 : 10_000, language: spec.first === 'Krish' ? 'Gujarati' : 'English', status: 'active' };
      if (spec.first === 'Krish') rec.offer.paid = { mode: 'UPI', reference: 'UPI938201746352', at: now - DAY, by: PARENT };
      rec.stage = 'offer_sent';
      log(spec.ago - 2, OFFICER, 'Sent to the Principal');
      rec.timeline.push({ at: sent - 3_600_000, by: PRINCIPAL, text: 'Approved by the Principal' });
      rec.timeline.push({ at: sent, by: PRINCIPAL, text: `Offer sent, valid until ${rec.offer.validUntil}${rte ? ', no fee' : ', ₹ 10,000'}` });
      if (spec.first === 'Krish') rec.timeline.push({ at: now - DAY, by: PARENT, text: 'Admission fee ₹ 10,000 paid online (UPI UPI938201746352)' });
      if (spec.first === 'Gauri') rec.timeline.push({ at: now - 3 * DAY, by: 'System', text: 'Reminder sent: offer ends in 2 days' });
      if (spec.stage === 'admitted') admit(db, school, st, rec, now, today);
      break;
    }
    case 'waitlisted': {
      const days = spec.ago - 8;
      rec.decisions.push({ kind: 'waitlist', by: 'principal', byName: PRINCIPAL, at: now - days * DAY, note: spec.note ?? 'No seat in this class now' });
      rec.stage = 'waitlisted';
      rec.waitlist = { since: now - days * DAY, reason: spec.note ?? 'No seat in this class now' };
      log(spec.ago - 3, OFFICER, 'Sent to the Principal');
      rec.timeline.push({ at: now - days * DAY, by: PRINCIPAL, text: `Waitlisted: ${rec.waitlist.reason}` });
      break;
    }
    case 'rejected':
      rec.decisions.push({ kind: 'reject', by: 'principal', byName: PRINCIPAL, at: now - 12 * DAY, note: spec.note ?? 'Not suitable' });
      rec.stage = 'rejected';
      rec.closedReason = spec.note ?? 'Not suitable';
      holdInteraction('Not suitable', -spec.ago + 4);
      rec.timeline.push({ at: now - 12 * DAY, by: PRINCIPAL, text: `Rejected: ${rec.closedReason}` });
      break;
    case 'withdrawn':
      rec.stage = 'withdrawn';
      rec.closedReason = spec.note ?? 'Withdrawn by the parent';
      rec.offer = { sentAt: now - 10 * DAY, validUntil: addDaysIso(today, -3), days: 7, amount: 10_000, language: 'English', status: 'withdrawn' };
      rec.decisions.push({ kind: 'approve', by: 'principal', byName: PRINCIPAL, at: now - 10 * DAY, terms: { days: 7, amount: 10_000, language: 'English' } });
      rec.timeline.push({ at: now - 10 * DAY, by: PRINCIPAL, text: 'Offer sent, valid until ' + rec.offer.validUntil });
      rec.timeline.push({ at: now - 2 * DAY, by: OFFICER, text: `Withdrawn: ${rec.closedReason}` });
      break;
    default:
      break;
  }
  if (spec.age === 4 && spec.stage === 'awaiting_principal') {
    // the age relaxation request waits for the Principal
    rec.timeline.push({ at: t0 + 30_000, by: rec.createdBy, text: 'Age relaxation requested' });
  }
  if (spec.ago >= 3 && rec.stage === 'registered' && rec.documents.some((d) => d.mandatory && d.status === 'missing')) {
    rec.timeline.push({ at: t0 + 3 * DAY, by: 'System', text: 'Reminder sent: papers are still missing' });
  }
  rec.timeline.sort((a, b) => a.at - b.at);
}

/** Confirms the admission with the same code as the Confirm admission screen, into the first division with room. */
function admit(db: MockDb, school: SchoolRecord, st: AdmissionSettingsRecord, rec: ApplicationRecord, now: number, today: string): void {
  const room = divisionsFor(db, st, rec).find((d) => d.left > 0);
  if (!room) return;
  confirmCore(db, school, st, rec, { divisionId: room.division.id, fee: rec.quota === 'rte' ? undefined : { mode: 'Card', reference: 'CARD551204', date: today } }, OFFICER, now - 2 * DAY, today, true);
}

/** Registered enquiries that still have no application (Agent C seeds some) get one, so the enquiry link is true. */
function linkLeftoverEnquiries(db: MockDb, school: SchoolRecord, st: AdmissionSettingsRecord, now: number, today: string, mobile: () => string): void {
  const pending = db.enquiries.filter((e) => e.schoolId === school.id && e.stage === 'registered' && !e.applicationId);
  pending.forEach((e, i) => {
    const classKey = e.classKey ?? 'nursery';
    if (!db.classes.some((c) => c.yearId === st.yearId && c.key === classKey)) return;
    const age = ageCheck('2000-01-01', classKey, '2000-01-01', st.minAge).minYears;
    const rec = createApplication(db, school, st, {
      enquiryId: e.id,
      firstName: e.firstName,
      lastName: e.lastName,
      gender: e.gender ?? 'male',
      dob: e.dob ?? `${Number(st.cutoffDate.slice(0, 4)) - age - 1}-08-12`,
      classKey,
      father: { name: e.parentName, mobile: e.mobile || mobile(), occupation: 'Business' },
      mobile: e.mobile || mobile(),
      address: { line1: `${40 + i} Shreeji Residency`, area: 'Bopal', city: 'Ahmedabad', state: 'Gujarat', pin: '380058' },
      source: e.source,
      quota: 'general',
      by: COUNSELLOR,
      now: now - (i + 1) * DAY,
      today,
    });
    e.applicationId = rec.id;
    if (st.registrationFee > 0) {
      const no = db.applications.filter((a) => a.fee).length + 1;
      rec.fee = { amount: st.registrationFee, mode: 'UPI', reference: `UPI${810000 + no * 91}`, receiptNo: `REG/${today.slice(2, 4)}/${String(no).padStart(4, '0')}`, collectedBy: COUNSELLOR, at: rec.createdAt, status: 'received' };
    }
    setDocuments(rec, i % 2 === 0 ? 'some' : 'none', rec.createdAt);
  });
}
