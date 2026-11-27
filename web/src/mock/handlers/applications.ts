import type {
  AgeCheckDto,
  AppDocumentDto,
  ApplicationDto,
  ApplicationListDto,
  ApplicationRowDto,
  ConfirmPreviewDto,
  DecisionPanelDto,
  InteractionDto,
  OfferDto,
  ParentLine,
  RegisterResultDto,
  RegistrationCheckDto,
  RegistrationOptionsDto,
  SeatsDto,
  YearBriefDto,
} from '@/api/dto/admissions';
import {
  AGE_STATUS_LABELS,
  APP_DOC_STATUS_LABELS,
  ADMISSION_DOC_LABELS,
  CLOSED_STAGES,
  DEFAULT_ADVANCE,
  ENQUIRY_SOURCES,
  EXTRA_FIELD_LABELS,
  OPEN_STAGES,
  REASON_MIN,
  ageCheck,
  isEarlyStage,
  isRteClass,
  payNeedsReference,
  type AgeStatus,
  type ApplicationStage,
  type ExtraField,
} from '@/domain/admissions';
import { CLASS_KEYS, type ClassKey } from '@/domain/school';
import { CATEGORIES, RELIGIONS, aadhaarOk, apaarOk, digitsOnly, fullName } from '@/domain/students';
import { formatDate } from '@/lib/format';
import { confirmSchema, decisionSchema, docRejectSchema, docUploadSchema, extendOfferSchema, feeSchema, registerSchema, resultSchema, scheduleSchema, withdrawSchema } from '@/lib/validationAdmissions';
import type { AdmissionSettingsRecord, ApplicationRecord, MockDb, SchoolRecord } from '../db';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { route } from '../server';
import { logEvent } from '../services';
import {
  admissionAccess,
  admissionReason,
  admissionYearOf,
  canRecordInteraction,
  createApplication,
  findOpenApplication,
  nextReceiptNumber,
  offerDaysLeft,
  parentDocumentsPath,
  parentOfferPath,
  requireAdmission,
  seatsOf,
  settingsOf,
  type AdmissionAcc,
} from '../admissionService';
import {
  addTimeline,
  allMandatoryVerified,
  appName,
  appTag,
  classTitle,
  confirmCore,
  divisionsFor,
  docsSummary,
  docsToCopy,
  interactionAppliesTo,
  interactionDone,
  isNoSeat,
  isRteApp,
  nextNumberFor,
  positionOf,
  putOffer,
  refreshEarlyStage,
  seatBlock,
  seatDto,
  stageLabel,
  sweepAdmissions,
  tellParent,
  type OfferTerms,
} from '../applicationService';
import { admissionFeeOf } from '../feeService';
import { check, trimmed } from '../studentRules';
import { checkStudentDoc } from '@/domain/students';
import { familyOfMobile } from '../studentService';
import { schoolLock } from './academicYears';
import { caller, fieldError, findSchool, type Caller } from './schools';
import type { RequestCtx } from '../server';

/**
 * Flow 10 (D): registration at the desk, the applications pipeline, application detail, papers, interaction, decision,
 * offer, confirm admission and the seats. Waitlist and the parent pages are in applicationsWaitlist.ts and applicationsPublic.ts.
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14D.
 */

export const NO_VIEW = 'You cannot see admissions. Ask the Principal.';
const NO_YEAR_TEXT = 'Choose the academic year to admit for in Admission settings first.';

/* ---------- who is asking ---------- */

export interface Ctx {
  c: Caller;
  s: SchoolRecord;
  a: AdmissionAcc;
  st: AdmissionSettingsRecord;
}

/** Caller, school, role rights and settings; expired offers are released before anything is read. */
export function openAdmission(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = admissionAccess(c, s);
  const st = settingsOf(c.db, s);
  sweepAdmissions(c.db, s, ctx.now, c.today);
  return { c, s, a, st };
}

export function requireView(a: AdmissionAcc): void {
  if (!a.view) throw forbidden('NOT_ALLOWED', NO_VIEW);
}

export const yearBrief = (db: MockDb, st: AdmissionSettingsRecord): YearBriefDto | null => {
  const y = admissionYearOf(db, st);
  return y ? { id: y.id, name: y.name, status: y.status } : null;
};

/** Class keys that exist in the admitting year, in order. */
export function yearClassKeys(db: MockDb, st: AdmissionSettingsRecord): ClassKey[] {
  const keys = new Set(db.classes.filter((c) => c.yearId === st.yearId).map((c) => c.key));
  return CLASS_KEYS.filter((k) => keys.has(k));
}

const canChangeAny = (a: AdmissionAcc): boolean => a.register || a.process || a.decide || a.decideManagement || a.verifyDocs || a.uploadDocs || a.admissionFee;

/** The application of this school or a 404 without naming anything. */
export function findApp(x: Ctx, id: string | undefined): ApplicationRecord {
  const rec = x.c.db.applications.find((r) => r.id === id && r.schoolId === x.s.id);
  if (!rec) throw notFound('This application was not found.');
  return rec;
}

const lockOf = (x: Ctx) => schoolLock(x.c, x.s);

/* ---------- seats (screen 9 strip) ---------- */

function seatsFor(x: Ctx) {
  return yearClassKeys(x.c.db, x.st).map((k) => seatDto(x.c.db, x.s, x.st, k, x.c.today));
}

route('GET', '/schools/:id/admissions/seats', (ctx) => {
  const x = openAdmission(ctx);
  requireView(x.a);
  const lock = lockOf(x);
  const classes = seatsFor(x);
  const dto: SeatsDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    year: yearBrief(x.c.db, x.st),
    open: x.st.open,
    noClasses: !!x.st.yearId && classes.length === 0,
    classes,
    rteClass: x.st.rteClass,
    can: { register: x.a.register && !lock, importRte: x.a.rteImport && !lock && !!x.st.rteClass },
    readOnlyReason: admissionReason(x.c, x.s, canChangeAny(x.a)),
  };
  return dto;
});

/* ---------- registration at the desk (screen 7) ---------- */

const ageLine = (cutoff: string, years: number, months: number): string => `Age on ${formatDate(cutoff)} is ${years} y ${months} m`;

export function ageDto(dob: string, classKey: ClassKey, st: AdmissionSettingsRecord): AgeCheckDto {
  const r = ageCheck(dob, classKey, st.cutoffDate, st.minAge);
  return {
    status: r.status,
    years: r.years,
    months: r.months,
    minYears: r.minYears,
    cutoff: r.cutoff,
    line: ageLine(r.cutoff, r.years, r.months),
    belowMessage: r.status === 'below_minimum' ? `${ageLine(r.cutoff, r.years, r.months)}; ${classTitle(classKey)} needs ${r.minYears}+. Choose another class or tick age relaxation.` : null,
  };
}

function registrationClasses(db: MockDb, s: SchoolRecord, st: AdmissionSettingsRecord, today: string) {
  return yearClassKeys(db, st).map((key) => {
    const cls = db.classes.find((c) => c.yearId === st.yearId && c.key === key);
    return { key, label: classTitle(key), medium: cls?.medium ?? 'English', minAge: st.minAge[key] ?? ageCheck('2020-01-01', key, '2020-01-01', {}).minYears, free: seatsOf(db, s, st, key, today).free };
  });
}

route('GET', '/schools/:id/admissions/register/options', (ctx) => {
  const x = openAdmission(ctx);
  requireView(x.a);
  const { db } = x.c;
  const lock = lockOf(x);
  const classes = registrationClasses(db, x.s, x.st, x.c.today);
  const enq = ctx.query.enquiry ? db.enquiries.find((e) => e.id === ctx.query.enquiry && e.schoolId === x.s.id) : undefined;
  if (ctx.query.enquiry && !enq) throw notFound('This enquiry was not found.');
  const existing = enq?.applicationId ? db.applications.find((a) => a.id === enq.applicationId) : undefined;
  const dto: RegistrationOptionsDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    year: yearBrief(db, x.st),
    admissionsOpen: x.st.open,
    noClasses: !x.st.yearId || classes.length === 0,
    classes,
    cutoffDate: x.st.cutoffDate,
    registrationFee: x.st.registrationFee,
    extras: x.st.extras,
    rteClass: x.st.rteClass,
    rtePercent: x.st.rtePercent,
    prefill: enq
      ? {
          enquiryId: enq.id,
          enquiryNumber: enq.number,
          firstName: enq.firstName,
          lastName: enq.lastName,
          gender: enq.gender ?? null,
          dob: enq.dob ?? null,
          classKey: enq.classKey ?? null,
          parentName: enq.parentName,
          mobile: enq.mobile,
          source: enq.source,
        }
      : null,
    existing: existing && isOpenStage(existing) ? { id: existing.id, number: existing.number, name: appName(existing) } : null,
    sources: [...ENQUIRY_SOURCES],
    can: { register: x.a.register && !lock },
    readOnlyReason: admissionReason(x.c, x.s, x.a.register),
  };
  return dto;
});

const isOpenStage = (a: ApplicationRecord): boolean => (OPEN_STAGES as readonly ApplicationStage[]).includes(a.stage);

route('GET', '/schools/:id/admissions/register/check', (ctx) => {
  const x = openAdmission(ctx);
  if (!x.a.register) throw forbidden('NOT_ALLOWED', 'Your role cannot register a child.');
  const { firstName, dob, classKey } = ctx.query;
  const dto: RegistrationCheckDto = { duplicate: null, age: null };
  if (firstName?.trim() && dob && /^\d{4}-\d{2}-\d{2}$/.test(dob) && x.st.yearId) {
    const dup = findOpenApplication(x.c.db, x.s.id, x.st.yearId, firstName, dob);
    if (dup) dto.duplicate = { id: dup.id, number: dup.number, name: appName(dup) };
  }
  if (dob && /^\d{4}-\d{2}-\d{2}$/.test(dob) && classKey && (CLASS_KEYS as readonly string[]).includes(classKey)) dto.age = ageDto(dob, classKey as ClassKey, x.st);
  return dto;
});

/** The extras the school switched on, checked and cleaned: Aadhaar is kept as its last 4 digits (never in full). */
export function cleanExtras(st: AdmissionSettingsRecord, extras: Record<string, string> | undefined, consent: boolean | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const errors: Record<string, string> = {};
  for (const key of st.extras as ExtraField[]) {
    const v = trimmed(extras?.[key]);
    if (!v) continue;
    if (key === 'category' && !(CATEGORIES as readonly string[]).includes(v)) errors[`extras.${key}`] = 'Choose from the list';
    else if (key === 'religion' && !(RELIGIONS as readonly string[]).includes(v)) errors[`extras.${key}`] = 'Choose from the list';
    else if (key === 'aadhaar' && !aadhaarOk(v)) errors[`extras.${key}`] = 'Aadhaar has 12 digits';
    else if (key === 'apaar' && !apaarOk(v)) errors[`extras.${key}`] = 'APAAR ID has 12 digits';
    else if (key === 'bpl' && v !== 'yes' && v !== 'no') errors[`extras.${key}`] = 'Choose Yes or No';
    out[key] = key === 'aadhaar' ? digitsOnly(v).slice(-4) : key === 'apaar' ? digitsOnly(v) : v;
  }
  if (Object.keys(errors).length > 0) throw badRequest('VALIDATION_ERROR', 'Check the highlighted fields.', errors);
  const sensitive = (['category', 'religion', 'aadhaar', 'apaar'] as ExtraField[]).filter((k) => out[k]);
  if (sensitive.length > 0 && !consent) {
    throw badRequest('CONSENT_NEEDED', 'Consent needed before saving this field', Object.fromEntries(sensitive.map((k) => [`extras.${k}`, 'Consent needed before saving this field'])));
  }
  return out;
}

type RegisterBody = ReturnType<typeof parseRegister>;
const parseRegister = (body: unknown) => check(registerSchema, body);

interface RegisterOptions {
  by: string;
  now: number;
  today: string;
  /** Online registration: below minimum age is not allowed (desk only) and the fee is paid by the simulated Pay. */
  online: boolean;
  /** Set when the fee was paid online. */
  paid?: { mode: 'UPI'; reference: string };
}

/** The rules of registering a child, shared by the desk form and the parent page. Writes only when everything is valid. */
export function registerChild(db: MockDb, s: SchoolRecord, st: AdmissionSettingsRecord, body: Omit<RegisterBody, 'quota'> & { quota: ApplicationRecord['quota']; ageRelaxationReason?: string | undefined; fee?: { mode: 'UPI' | 'Cash' | 'Card'; reference?: string | undefined } | undefined }, o: RegisterOptions): { app: ApplicationRecord; receiptNo: string | null; feeAmount: number } {
  const year = admissionYearOf(db, st);
  if (!year) throw badRequest('NO_YEAR', NO_YEAR_TEXT);
  if (!db.classes.some((c) => c.yearId === year.id && c.key === body.classKey && c.schoolId === s.id)) throw fieldError('classKey', `${classTitle(body.classKey)} is not open for admission in ${year.name}`, 'CLASS_NOT_OPEN');
  if (s.intake !== 'coed' && (s.intake === 'boys' ? body.gender === 'female' : body.gender === 'male')) throw fieldError('gender', s.intake === 'boys' ? `${s.name} admits boys only.` : `${s.name} admits girls only.`, 'GENDER_NOT_ALLOWED');

  if (body.quota === 'rte') {
    if (!st.rteClass) throw fieldError('quota', 'The RTE entry class is not set in Admission settings.', 'RTE_NOT_SET');
    if (!isRteClass(body.classKey, st.rteClass)) throw fieldError('classKey', `RTE seats are only in ${classTitle(st.rteClass)}.`, 'RTE_CLASS');
  }

  const age = ageCheck(body.dob, body.classKey, st.cutoffDate, st.minAge);
  let relaxation: string | undefined;
  if (age.status === 'below_minimum') {
    const line = ageDto(body.dob, body.classKey, st).belowMessage ?? '';
    if (o.online) throw fieldError('dob', `${line.split('; ')[0]}; ${classTitle(body.classKey)} needs ${age.minYears}+. Please visit the school office: age relaxation can be asked for at the desk.`, 'AGE_BELOW_MINIMUM');
    const why = trimmed(body.ageRelaxationReason);
    if (!why) throw fieldError('ageRelaxationReason', line, 'AGE_BELOW_MINIMUM');
    if (why.length < REASON_MIN) throw fieldError('ageRelaxationReason', `Write a reason of at least ${REASON_MIN} characters`, 'AGE_BELOW_MINIMUM');
    relaxation = why;
  }

  const first = body.father ?? body.guardian;
  if (!first) throw fieldError('father.name', 'Add the father or a guardian with a mobile number');

  const dup = findOpenApplication(db, s.id, year.id, body.firstName, body.dob);
  if (dup) throw new HttpError(409, 'DUPLICATE_APPLICATION', `An open application for ${appName(dup)} already exists.`, { details: { applicationId: dup.id, number: dup.number } });

  const extras = cleanExtras(st, body.extras, body.extrasConsent);

  const feeAmount = body.quota === 'rte' ? 0 : st.registrationFee;
  let feeInput: { mode: 'UPI' | 'Cash' | 'Card'; reference: string } | null = null;
  if (feeAmount > 0) {
    const f = o.paid ?? body.fee;
    if (!f) throw fieldError('fee.mode', 'Choose how the fee was paid', 'FEE_NEEDED');
    if (payNeedsReference(f.mode) && !trimmed(f.reference)) throw fieldError('fee.reference', 'Enter the reference of the payment', 'REFERENCE_NEEDED');
    feeInput = { mode: f.mode, reference: trimmed(f.reference) ?? 'Cash' };
  }

  let enquiry = body.enquiryId ? db.enquiries.find((e) => e.id === body.enquiryId && e.schoolId === s.id) : undefined;
  if (body.enquiryId && !enquiry) throw notFound('This enquiry was not found.');

  const rec = createApplication(db, s, st, {
    ...(enquiry ? { enquiryId: enquiry.id } : {}),
    firstName: body.firstName.trim(),
    ...(trimmed(body.middleName) ? { middleName: trimmed(body.middleName) as string } : {}),
    lastName: body.lastName.trim(),
    gender: body.gender,
    dob: body.dob,
    classKey: body.classKey,
    ...(body.previousSchool?.name ? { previousSchool: { name: body.previousSchool.name, ...(trimmed(body.previousSchool.classKey) ? { classKey: trimmed(body.previousSchool.classKey) as string } : {}), ...(trimmed(body.previousSchool.tcNo) ? { tcNo: trimmed(body.previousSchool.tcNo) as string } : {}) } } : {}),
    ...(body.father ? { father: { name: body.father.name, mobile: body.father.mobile, ...(trimmed(body.father.occupation) ? { occupation: trimmed(body.father.occupation) as string } : {}) } } : {}),
    ...(body.mother ? { mother: { name: body.mother.name, mobile: body.mother.mobile, ...(trimmed(body.mother.occupation) ? { occupation: trimmed(body.mother.occupation) as string } : {}) } } : {}),
    ...(body.guardian ? { guardian: { name: body.guardian.name, mobile: body.guardian.mobile, ...(trimmed(body.guardian.relation) ? { relation: trimmed(body.guardian.relation) as string } : {}) } } : {}),
    mobile: first.mobile,
    address: { line1: body.address.line1, ...(trimmed(body.address.area) ? { area: trimmed(body.address.area) as string } : {}), city: body.address.city, state: body.address.state, pin: body.address.pin },
    source: trimmed(body.source) ?? enquiry?.source ?? (o.online ? 'Website form' : 'Walk-in'),
    extras,
    extrasConsent: Object.keys(extras).some((k) => k === 'category' || k === 'religion' || k === 'aadhaar' || k === 'apaar') ? true : !!body.extrasConsent,
    quota: body.quota,
    ...(relaxation ? { ageRelaxationReason: relaxation } : {}),
    by: o.by,
    now: o.now,
    today: o.today,
  });
  if (!body.extrasConsent) delete rec.extrasConsent;

  let receiptNo: string | null = null;
  if (feeInput) {
    receiptNo = nextReceiptNumber(db, s.id, o.today);
    rec.fee = { amount: feeAmount, mode: feeInput.mode, reference: feeInput.reference, receiptNo, collectedBy: o.by, at: o.now, status: 'received' };
    addTimeline(rec, o.by, `Registration fee ₹ ${feeAmount.toLocaleString('en-IN')} received by ${feeInput.mode}, receipt ${receiptNo}`, o.now);
  }

  if (enquiry) {
    enquiry.stage = 'registered';
    enquiry.applicationId = rec.id;
    delete enquiry.nextFollowUp;
    enquiry.followUps.push({ id: `fu_${rec.id}`, at: o.now, by: o.by, note: `Registered. Application ${rec.number}.`, stageTo: 'registered' });
    enquiry = undefined;
  }

  tellParent(rec, `Registered at ${s.name}. Application no. ${rec.number} for ${appName(rec)}${receiptNo ? `. Receipt ${receiptNo}, ₹ ${feeAmount.toLocaleString('en-IN')}` : ''}. Upload papers at https://app.campusly.example${parentDocumentsPath(rec.token)}`);
  logEvent('application_registered', `${appTag(rec)} at ${s.name}${o.online ? ' (online)' : ''}, by ${o.by}`);
  return { app: rec, receiptNo, feeAmount };
}

route('POST', '/schools/:id/admissions/applications', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.register);
  const body = parseRegister(ctx.body);
  const { app, receiptNo, feeAmount } = registerChild(x.c.db, x.s, x.st, body, { by: x.c.person.name, now: ctx.now, today: x.c.today, online: false });
  const dto: RegisterResultDto = { id: app.id, number: app.number, name: appName(app), receiptNo, feeAmount, quota: app.quota };
  return dto;
});

/* ---------- list (screen 9) ---------- */

function ageFlagOf(status: AgeStatus, rec: ApplicationRecord): string | null {
  if (status === 'below_minimum') return rec.ageRelaxation?.decided === 'granted' ? 'Age relaxation granted' : rec.ageRelaxation?.decided === 'refused' ? 'Age relaxation refused' : 'Below minimum age';
  if (status === 'above_usual') return AGE_STATUS_LABELS.above_usual;
  return null;
}

/** What the next person should do, in a few words. */
export function nextStepOf(x: Ctx, rec: ApplicationRecord, today: string): string {
  const docs = docsSummary(rec);
  switch (rec.stage) {
    case 'registered':
      if (docs.mandatory > 0 && docs.verified === docs.mandatory) return 'Send to Principal';
      return docs.missing > 0 && docs.uploaded === 0 ? 'Papers are missing' : 'Verify papers';
    case 'documents_verified':
      if (interactionAppliesTo(rec, x.st) && !interactionDone(rec)) return rec.interaction ? 'Record the interaction result' : 'Schedule the interaction';
      return 'Send to Principal';
    case 'interaction':
      return 'Record the interaction result';
    case 'awaiting_principal':
      return 'Principal decides';
    case 'awaiting_trustee':
      return 'Trustee decides';
    case 'offer_sent': {
      if (!rec.offer) return 'Offer sent';
      const left = offerDaysLeft(rec.offer.validUntil, today);
      return rec.offer.paid || isRteApp(rec) ? 'Confirm admission' : `Waiting for payment, ${left <= 0 ? 'last day' : `${left} day${left === 1 ? '' : 's'} left`}`;
    }
    case 'waitlisted':
      return `Waitlist position ${positionOf(x.c.db, rec)}`;
    case 'admitted':
      return rec.admission ? `Admission no. ${rec.admission.admissionNo}` : 'Admitted';
    case 'rejected':
    case 'withdrawn':
    case 'expired':
      return rec.closedReason ?? stageLabel(rec);
  }
}

const TABS: ApplicationStage[] = ['registered', 'documents_verified', 'interaction', 'awaiting_principal', 'awaiting_trustee', 'offer_sent', 'waitlisted', 'admitted'];

route('GET', '/schools/:id/admissions/applications', (ctx) => {
  const x = openAdmission(ctx);
  requireView(x.a);
  const { db } = x.c;
  const lock = lockOf(x);
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(ctx.query.pageSize) || 25));
  const mine = db.applications.filter((r) => r.schoolId === x.s.id && r.yearId === x.st.yearId);
  const counts: Record<string, number> = { all: mine.filter(isOpenStage).length, closed: mine.filter((r) => r.stage === 'rejected' || r.stage === 'withdrawn' || r.stage === 'expired').length };
  for (const t of TABS) counts[t] = mine.filter((r) => r.stage === t).length;

  const tab = ctx.query.tab || 'all';
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const rows = mine
    .filter((r) => (tab === 'all' ? isOpenStage(r) : tab === 'closed' ? CLOSED_STAGES.includes(r.stage) && r.stage !== 'admitted' : r.stage === tab))
    .filter((r) => !ctx.query.classKey || r.classKey === ctx.query.classKey)
    .filter((r) => !ctx.query.quota || r.quota === ctx.query.quota)
    .filter((r) => !q || fullName(r).toLowerCase().includes(q) || r.number.toLowerCase().includes(q) || r.mobile.includes(q.replace(/\D/g, '') || '~'))
    .sort((p, r) => r.createdAt - p.createdAt || r.number.localeCompare(p.number));

  const classes = seatsFor(x);
  const seatByClass = new Map(classes.map((r) => [r.classKey, r]));
  const items: ApplicationRowDto[] = rows.slice((page - 1) * pageSize, page * pageSize).map((r) => {
    const seat = seatsOf(db, x.s, x.st, r.classKey, x.c.today);
    return {
      id: r.id,
      number: r.number,
      name: appName(r),
      gender: r.gender,
      classKey: r.classKey,
      classLabel: seatByClass.get(r.classKey)?.classLabel ?? classTitle(r.classKey),
      quota: r.quota,
      stage: r.stage,
      stageLabel: stageLabel(r),
      nextStep: nextStepOf(x, r, x.c.today),
      ageStatus: r.ageCheck.status,
      ageFlag: ageFlagOf(r.ageCheck.status, r),
      ageDays: Math.max(0, Math.floor((ctx.now - r.createdAt) / 86_400_000)),
      noSeat: isNoSeat(r, seat, x.st),
      mobile: r.mobile,
      closedReason: r.closedReason ?? null,
      offerDaysLeft: r.stage === 'offer_sent' && r.offer ? offerDaysLeft(r.offer.validUntil, x.c.today) : null,
    };
  });

  const importOk = x.a.rteImport && !lock && !!x.st.rteClass;
  const dto: ApplicationListDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    year: yearBrief(db, x.st),
    open: x.st.open,
    noClasses: !x.st.yearId || classes.length === 0,
    seats: classes,
    counts,
    items,
    total: rows.length,
    page,
    pageSize,
    rteClass: x.st.rteClass,
    can: { register: x.a.register && !lock, importRte: importOk },
    importReason: !x.a.rteImport ? 'Your role cannot import the RTE list.' : !x.st.rteClass ? 'Set the RTE entry class in Admission settings first.' : (lock?.message ?? null),
    readOnlyReason: admissionReason(x.c, x.s, canChangeAny(x.a)),
  };
  return dto;
});

/* ---------- detail (screens 10 to 13) ---------- */

const parentLine = (p: { name: string; mobile: string; occupation?: string | undefined; relation?: string | undefined } | undefined, relation: string | null): ParentLine | null =>
  p ? { name: p.name, mobile: p.mobile, occupation: p.occupation ?? null, relation: p.relation ?? relation } : null;

const addressLine = (r: ApplicationRecord): string => [r.address.line1, r.address.area, r.address.city, r.address.state, r.address.pin].filter(Boolean).join(', ');

function offerDto(o: NonNullable<ApplicationRecord['offer']>, today: string): OfferDto {
  return {
    sentAt: o.sentAt,
    validUntil: o.validUntil,
    days: o.days,
    amount: o.amount,
    language: o.language,
    status: o.status,
    extendedBy: o.extendedBy ?? null,
    daysLeft: offerDaysLeft(o.validUntil, today),
    paid: o.paid ?? null,
  };
}

function documentsDto(x: Ctx, rec: ApplicationRecord): AppDocumentDto[] {
  const lock = lockOf(x);
  const openStage = isOpenStage(rec);
  return rec.documents.map((d) => ({
    id: d.id,
    type: d.type,
    label: ADMISSION_DOC_LABELS[d.type],
    mandatory: d.mandatory,
    status: d.status,
    statusLabel: APP_DOC_STATUS_LABELS[d.status],
    fileName: d.fileName ?? null,
    size: d.size ?? null,
    uploadedBy: d.uploadedBy ?? null,
    uploadedAt: d.uploadedAt ?? null,
    verifiedBy: d.verifiedBy ?? null,
    verifiedAt: d.verifiedAt ?? null,
    rejectReason: d.rejectReason ?? null,
    canUpload: x.a.uploadDocs && !lock && openStage && d.status !== 'verified',
    canVerify: x.a.verifyDocs && !lock && isEarlyStage(rec.stage) && d.status === 'uploaded',
    canReject: x.a.verifyDocs && !lock && isEarlyStage(rec.stage) && (d.status === 'uploaded' || d.status === 'verified'),
  }));
}

function interactionDto(x: Ctx, rec: ApplicationRecord): InteractionDto {
  const applies = interactionAppliesTo(rec, x.st);
  const lock = lockOf(x);
  const early = isEarlyStage(rec.stage);
  const record = rec.interaction
    ? { date: rec.interaction.date, time: rec.interaction.time, mode: rec.interaction.mode, result: rec.interaction.result ?? null, remarks: rec.interaction.remarks ?? null, recordedBy: rec.interaction.recordedBy ?? null }
    : null;
  const canSchedule = applies && early && x.a.interactionSchedule && !lock && (!rec.interaction || !rec.interaction.result || rec.interaction.result === 'Needs another round');
  const canRecord = applies && early && canRecordInteraction(x.a, rec.classKey) && !lock && !!rec.interaction && (!rec.interaction.result || false);
  let reason: string | null = null;
  if (applies && early && !canSchedule && !canRecord) reason = lock?.message ?? (!x.a.interactionSchedule && !canRecordInteraction(x.a, rec.classKey) ? 'Your role cannot schedule or record an interaction.' : null);
  if (applies && early && x.a.interactionResultScope && !canRecordInteraction(x.a, rec.classKey) && !!rec.interaction && !rec.interaction.result) reason = 'The result is recorded by the Coordinator of this class or the Administrative Officer.';
  return {
    applies,
    notAppliedReason: applies ? null : rec.quota === 'rte' ? 'No test or interaction is held for RTE applicants.' : 'Interaction is not held for this class.',
    record,
    canSchedule,
    canRecord,
    reason,
  };
}

function decisionPanel(x: Ctx, rec: ApplicationRecord): DecisionPanelDto {
  const seat = seatsOf(x.c.db, x.s, x.st, rec.classKey, x.c.today);
  const lock = lockOf(x);
  const stepFor = rec.stage === 'awaiting_principal' ? 'principal' : rec.stage === 'awaiting_trustee' ? 'trustee' : null;
  const canDecide = !lock && ((stepFor === 'principal' && x.a.decide) || (stepFor === 'trustee' && x.a.decideManagement));
  const principalDecision = [...rec.decisions].reverse().find((d) => d.by === 'principal' && d.kind === 'approve');
  const fee = isRteApp(rec) ? null : admissionFeeOf(x.c.db, x.s.id, rec.yearId, rec.classKey);
  return {
    canDecide,
    stepFor,
    approveBlockedReason: stepFor ? seatBlock(rec, seat, x.st) : null,
    relaxationPending: !!rec.ageRelaxation && !rec.ageRelaxation.decided,
    defaults: principalDecision?.terms ?? { days: x.st.offerDays, amount: isRteApp(rec) ? 0 : (fee?.amount ?? DEFAULT_ADVANCE), language: 'English' },
    admissionFee: fee,
    principalNote: principalDecision?.note ?? null,
  };
}

function confirmPreview(x: Ctx, rec: ApplicationRecord): ConfirmPreviewDto | null {
  if (rec.stage !== 'offer_sent' || !rec.offer || !x.a.process) return null;
  const { db } = x.c;
  const fam = familyOfMobile(db, x.s.id, rec.mobile);
  const divisions = divisionsFor(db, x.st, rec).map(({ division, left }) => ({ id: division.id, label: `${classTitle(rec.classKey).replace('Class ', '')}-${division.name}`, capacity: division.capacity, seatsLeft: left }));
  const rte = isRteApp(rec);
  const feeRequired = !rte && rec.offer.amount > 0 && !rec.offer.paid;
  return {
    nextAdmissionNo: nextNumberFor(db, x.s, x.st),
    divisions,
    familyName: fam?.name ?? null,
    docsToCopy: docsToCopy(rec),
    feeRequired,
    amount: rec.offer.amount,
    paid: rec.offer.paid ?? null,
    reason: divisions.length === 0 ? `There are no divisions of ${classTitle(rec.classKey)} in the admitting year yet.` : divisions.every((d) => d.seatsLeft <= 0) ? 'Every division of this class is full.' : null,
  };
}

export function applicationDto(x: Ctx, rec: ApplicationRecord): ApplicationDto {
  const { db } = x.c;
  const lock = lockOf(x);
  const year = db.academicYears.find((y) => y.id === rec.yearId);
  const seat = seatDto(db, x.s, x.st, rec.classKey, x.c.today);
  const seatRow = seatsOf(db, x.s, x.st, rec.classKey, x.c.today);
  const enq = rec.enquiryId ? db.enquiries.find((e) => e.id === rec.enquiryId) : undefined;
  const age = ageDto(rec.dob, rec.classKey, { ...x.st, cutoffDate: rec.ageCheck.cutoff });
  const docs = docsSummary(rec);
  const early = isEarlyStage(rec.stage);
  const interaction = interactionDto(x, rec);
  const reasons: Record<string, string> = {};

  let sendToPrincipal = false;
  if (early) {
    if (!x.a.process) reasons.sendToPrincipal = 'Your role cannot send an application to the Principal.';
    else if (lock) reasons.sendToPrincipal = lock.message;
    else if (!allMandatoryVerified(rec)) reasons.sendToPrincipal = 'Verify every mandatory paper first.';
    else if (interaction.applies && !interactionDone(rec)) reasons.sendToPrincipal = rec.interaction?.result === 'Needs another round' ? 'The interaction needs another round. Schedule it again.' : 'Record the interaction result first.';
    else sendToPrincipal = true;
  }
  const open = isOpenStage(rec);
  const withdraw = x.a.process && !lock && open;
  if (open && !withdraw) reasons.withdraw = lock?.message ?? 'Your role cannot withdraw an application.';
  const rte = isRteApp(rec);
  const extendOffer = x.a.decide && !lock && (rec.stage === 'offer_sent' || rec.stage === 'expired');
  if ((rec.stage === 'offer_sent' || rec.stage === 'expired') && !extendOffer) reasons.extendOffer = lock?.message ?? 'Only the Principal can extend an offer.';
  if (rec.stage === 'expired' && extendOffer) {
    const block = seatBlock(rec, seatRow, x.st);
    if (block) reasons.extendOffer = block;
  }
  const recordFee = x.a.admissionFee && !lock && rec.stage === 'offer_sent' && !!rec.offer && !rec.offer.paid && !rte && rec.offer.amount > 0;
  const confirm = x.a.process && !lock && rec.stage === 'offer_sent';

  const dto: ApplicationDto = {
    id: rec.id,
    number: rec.number,
    schoolId: x.s.id,
    schoolName: x.s.name,
    yearName: year?.name ?? '',
    stage: rec.stage,
    stageLabel: stageLabel(rec),
    closedReason: rec.closedReason ?? null,
    quota: rec.quota,
    child: {
      firstName: rec.firstName,
      middleName: rec.middleName ?? null,
      lastName: rec.lastName,
      name: appName(rec),
      gender: rec.gender,
      dob: rec.dob,
      classKey: rec.classKey,
      classLabel: classTitle(rec.classKey),
      medium: rec.medium,
    },
    age,
    ageRelaxation: rec.ageRelaxation ? { reason: rec.ageRelaxation.reason, decided: rec.ageRelaxation.decided ?? null, decidedBy: rec.ageRelaxation.decidedBy ?? null } : null,
    previousSchool: rec.previousSchool ? { name: rec.previousSchool.name, classKey: rec.previousSchool.classKey ?? null, tcNo: rec.previousSchool.tcNo ?? null } : null,
    father: parentLine(rec.father, 'Father'),
    mother: parentLine(rec.mother, 'Mother'),
    guardian: parentLine(rec.guardian, null),
    mobile: rec.mobile,
    address: addressLine(rec),
    source: rec.source,
    extras: Object.entries(rec.extras).map(([k, v]) => ({
      label: EXTRA_FIELD_LABELS[k as ExtraField] ?? k,
      value: k === 'aadhaar' ? `XXXX XXXX ${v}` : k === 'bpl' ? (v === 'yes' ? 'Yes' : 'No') : v,
    })),
    enquiry: enq ? { id: enq.id, number: enq.number } : null,
    fee: rec.fee ? { amount: rec.fee.amount, mode: rec.fee.mode, reference: rec.fee.reference, receiptNo: rec.fee.receiptNo, status: rec.fee.status, at: rec.fee.at, collectedBy: rec.fee.collectedBy } : null,
    rteAllotmentNo: rec.rteAllotmentNo ?? null,
    createdBy: rec.createdBy,
    createdAt: rec.createdAt,
    documents: documentsDto(x, rec),
    docsSummary: docs,
    interaction,
    decisions: rec.decisions.map((d) => ({ kind: d.kind, by: d.by, byName: d.byName, at: d.at, note: d.note ?? null, outOfOrder: !!d.outOfOrder })),
    waitlist: rec.waitlist ? { position: positionOf(db, rec), since: rec.waitlist.since, reason: rec.waitlist.reason } : null,
    offer: rec.offer ? offerDto(rec.offer, x.c.today) : null,
    admission: rec.admission
      ? {
          studentId: rec.admission.studentId,
          admissionNo: rec.admission.admissionNo,
          divisionLabel: db.divisions.find((d) => d.id === rec.admission?.divisionId) ? divisionText(db, rec.admission.divisionId) : '',
          classLabel: classTitle(rec.classKey),
          at: rec.admission.at,
          by: rec.admission.by,
        }
      : null,
    timeline: [...rec.timeline].sort((p, q) => q.at - p.at),
    seat,
    noSeat: isNoSeat(rec, seatRow, x.st),
    nextStep: nextStepOf(x, rec, x.c.today),
    decision: decisionPanel(x, rec),
    confirm: confirmPreview(x, rec),
    links: { documents: parentDocumentsPath(rec.token), offer: parentOfferPath(rec.token) },
    can: {
      uploadDocs: x.a.uploadDocs && !lock && open,
      verifyDocs: x.a.verifyDocs && !lock && early,
      sendToPrincipal,
      withdraw,
      sendOffer: x.a.decide && !lock && rec.stage === 'waitlisted',
      extendOffer: extendOffer && !reasons.extendOffer,
      recordFee,
      confirm,
    },
    reasons,
    readOnlyReason: admissionReason(x.c, x.s, canChangeAny(x.a)),
  };
  return dto;
}

function divisionText(db: MockDb, divisionId: string): string {
  const d = db.divisions.find((x) => x.id === divisionId);
  const cls = d ? db.classes.find((c) => c.id === d.classId) : undefined;
  return d && cls ? `${/^\d+$/.test(cls.key) ? cls.key : classTitle(cls.key)}-${d.name}` : '';
}

route('GET', '/schools/:id/admissions/applications/:aid', (ctx) => {
  const x = openAdmission(ctx);
  requireView(x.a);
  return applicationDto(x, findApp(x, ctx.params.aid));
});

/* ---------- actions: shared guards ---------- */

function requireOpen(rec: ApplicationRecord): void {
  if (!isOpenStage(rec)) throw new HttpError(409, 'APPLICATION_CLOSED', `This application is ${rec.stage === 'admitted' ? 'admitted' : rec.stage}. It cannot be changed.`);
}

function requireEarly(rec: ApplicationRecord): void {
  if (!isEarlyStage(rec.stage)) throw new HttpError(409, 'DOCUMENTS_LOCKED', 'Papers can be checked only before the application goes to the Principal.');
}

function findDoc(rec: ApplicationRecord, docId: string | undefined) {
  const d = rec.documents.find((q) => q.id === docId);
  if (!d) throw notFound('This paper was not found.');
  return d;
}

/* ---------- documents (screen 10) ---------- */

export function uploadPaper(rec: ApplicationRecord, docId: string | undefined, body: unknown, by: string, now: number, st: AdmissionSettingsRecord): void {
  const data = check(docUploadSchema, body);
  requireOpen(rec);
  const d = findDoc(rec, docId);
  if (d.status === 'verified') throw new HttpError(409, 'DOC_VERIFIED', 'A verified paper cannot be replaced. Ask the school to reject it first.');
  const problem = checkStudentDoc(data.fileName, data.size);
  if (problem) throw fieldError('file', problem, 'FILE_NOT_ALLOWED');
  d.status = 'uploaded';
  d.fileName = data.fileName;
  d.size = data.size;
  d.uploadedBy = by;
  d.uploadedAt = now;
  delete d.rejectReason;
  delete d.verifiedBy;
  delete d.verifiedAt;
  addTimeline(rec, by, `${ADMISSION_DOC_LABELS[d.type]} uploaded`, now);
  refreshEarlyStage(rec, st);
}

route('POST', '/schools/:id/admissions/applications/:aid/documents/:did/upload', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.uploadDocs);
  const rec = findApp(x, ctx.params.aid);
  uploadPaper(rec, ctx.params.did, ctx.body, x.c.person.name, ctx.now, x.st);
  return applicationDto(x, rec);
});

route('POST', '/schools/:id/admissions/applications/:aid/documents/:did/verify', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.verifyDocs);
  const rec = findApp(x, ctx.params.aid);
  requireEarly(rec);
  const d = findDoc(rec, ctx.params.did);
  if (d.status !== 'uploaded') throw new HttpError(409, 'DOC_NOT_UPLOADED', d.status === 'verified' ? 'This paper is already verified.' : 'There is nothing to verify yet. The paper has not been uploaded.');
  d.status = 'verified';
  d.verifiedBy = x.c.person.name;
  d.verifiedAt = ctx.now;
  delete d.rejectReason;
  addTimeline(rec, x.c.person.name, `${ADMISSION_DOC_LABELS[d.type]} verified against the original`, ctx.now);
  refreshEarlyStage(rec, x.st);
  if (rec.stage === 'documents_verified') logEvent('documents_verified', `${appTag(rec)}: every mandatory paper is verified`, x.c.person.id);
  return applicationDto(x, rec);
});

route('POST', '/schools/:id/admissions/applications/:aid/documents/:did/reject', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.verifyDocs);
  const rec = findApp(x, ctx.params.aid);
  requireEarly(rec);
  const data = check(docRejectSchema, ctx.body);
  const d = findDoc(rec, ctx.params.did);
  if (d.status !== 'uploaded' && d.status !== 'verified') throw new HttpError(409, 'DOC_NOT_UPLOADED', 'There is no uploaded paper to reject.');
  d.status = 'rejected';
  d.rejectReason = data.reason;
  delete d.verifiedBy;
  delete d.verifiedAt;
  addTimeline(rec, x.c.person.name, `${ADMISSION_DOC_LABELS[d.type]} rejected: ${data.reason}`, ctx.now);
  refreshEarlyStage(rec, x.st);
  tellParent(rec, `A paper for ${appName(rec)} needs to be uploaded again: ${ADMISSION_DOC_LABELS[d.type]}. Reason: ${data.reason}. https://app.campusly.example${parentDocumentsPath(rec.token)}`);
  return applicationDto(x, rec);
});

/* ---------- interaction (screen 10) ---------- */

route('PUT', '/schools/:id/admissions/applications/:aid/interaction', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.interactionSchedule);
  const rec = findApp(x, ctx.params.aid);
  requireEarly(rec);
  if (!interactionAppliesTo(rec, x.st)) throw new HttpError(409, 'NO_INTERACTION', rec.quota === 'rte' ? 'No test or interaction is held for RTE applicants.' : 'Interaction is not held for this class.');
  if (rec.interaction?.result && rec.interaction.result !== 'Needs another round') throw new HttpError(409, 'INTERACTION_DONE', 'The interaction is already done.');
  const data = check(scheduleSchema, ctx.body);
  if (data.date < x.c.today) throw fieldError('date', 'Choose today or a later date');
  rec.interaction = { date: data.date, time: data.time, mode: data.mode };
  addTimeline(rec, x.c.person.name, `Interaction scheduled on ${formatDate(data.date)} at ${data.time} (${data.mode})`, ctx.now);
  refreshEarlyStage(rec, x.st);
  tellParent(rec, `Interaction for ${appName(rec)} is on ${formatDate(data.date)} at ${data.time} (${data.mode}) at ${x.s.name}.`);
  return applicationDto(x, rec);
});

route('POST', '/schools/:id/admissions/applications/:aid/interaction/result', (ctx) => {
  const x = openAdmission(ctx);
  const rec = findApp(x, ctx.params.aid);
  requireAdmission(x.c, x.s, canRecordInteraction(x.a, rec.classKey));
  requireEarly(rec);
  if (!rec.interaction) throw new HttpError(409, 'NOT_SCHEDULED', 'Schedule the interaction first.');
  if (rec.interaction.result && rec.interaction.result !== 'Needs another round') throw new HttpError(409, 'INTERACTION_DONE', 'The result is already recorded.');
  const data = check(resultSchema, ctx.body);
  rec.interaction.result = data.result;
  if (trimmed(data.remarks)) rec.interaction.remarks = trimmed(data.remarks) as string;
  rec.interaction.recordedBy = x.c.person.name;
  rec.interaction.recordedAt = ctx.now;
  addTimeline(rec, x.c.person.name, `Interaction result: ${data.result}${trimmed(data.remarks) ? `. ${trimmed(data.remarks)}` : ''}`, ctx.now);
  refreshEarlyStage(rec, x.st);
  return applicationDto(x, rec);
});

/* ---------- send to Principal, withdraw ---------- */

route('POST', '/schools/:id/admissions/applications/:aid/send-to-principal', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.process);
  const rec = findApp(x, ctx.params.aid);
  requireEarly(rec);
  if (!allMandatoryVerified(rec)) throw new HttpError(409, 'DOCS_NOT_VERIFIED', 'Verify every mandatory paper first.');
  if (interactionAppliesTo(rec, x.st) && !interactionDone(rec)) throw new HttpError(409, 'INTERACTION_NEEDED', rec.interaction?.result === 'Needs another round' ? 'The interaction needs another round. Schedule it again.' : 'Record the interaction result first.');
  rec.stage = 'awaiting_principal';
  addTimeline(rec, x.c.person.name, 'Sent to the Principal', ctx.now);
  logEvent('sent_to_principal', `${appTag(rec)} is waiting for the Principal (App notice)`, x.c.person.id);
  return applicationDto(x, rec);
});

route('POST', '/schools/:id/admissions/applications/:aid/withdraw', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.process);
  const rec = findApp(x, ctx.params.aid);
  requireOpen(rec);
  const data = check(withdrawSchema, ctx.body);
  const heldSeat = rec.stage === 'offer_sent';
  rec.stage = 'withdrawn';
  rec.closedReason = data.reason;
  if (rec.offer && rec.offer.status === 'active') rec.offer.status = 'withdrawn';
  delete rec.waitlist;
  addTimeline(rec, x.c.person.name, `Withdrawn: ${data.reason}`, ctx.now);
  logEvent('application_withdrawn', `${appTag(rec)}${heldSeat ? ', the seat is free again' : ''}, by ${x.c.person.name}`, x.c.person.id);
  return applicationDto(x, rec);
});

/* ---------- decision (screen 11) ---------- */

const NOT_PRINCIPAL = 'Only the Principal can decide an application.';
const NOT_TRUSTEE = 'A Trustee Owner or Approver decides a management quota admission after the Principal.';

route('POST', '/schools/:id/admissions/applications/:aid/decision', (ctx) => {
  const x = openAdmission(ctx);
  const rec = findApp(x, ctx.params.aid);
  const lock = lockOf(x);
  if (lock) throw forbidden(lock.code, lock.message);
  const stepFor = rec.stage === 'awaiting_principal' ? 'principal' : rec.stage === 'awaiting_trustee' ? 'trustee' : null;
  if (!stepFor) throw new HttpError(409, 'NOT_AWAITING', 'This application is not waiting for a decision.');
  if (stepFor === 'principal' && !x.a.decide) throw forbidden(x.c.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', NOT_PRINCIPAL);
  if (stepFor === 'trustee' && !x.a.decideManagement) throw forbidden(x.c.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', NOT_TRUSTEE);
  const data = check(decisionSchema, ctx.body);
  const note = trimmed(data.note);
  const seat = seatsOf(x.c.db, x.s, x.st, rec.classKey, x.c.today);
  const byName = x.c.person.name;

  if (stepFor === 'trustee' && data.kind === 'waitlist') throw fieldError('kind', 'A Trustee can approve or reject. The Principal waitlists.', 'NOT_ALLOWED');

  if (stepFor === 'principal' && rec.ageRelaxation && !rec.ageRelaxation.decided) {
    if (data.kind === 'approve' && data.relaxation !== 'granted') throw fieldError('relaxation', data.relaxation === 'refused' ? 'Age relaxation is refused, so this child cannot be approved. Waitlist or reject.' : 'Decide the age relaxation request first', 'RELAXATION_PENDING');
    if (data.relaxation) {
      rec.ageRelaxation.decided = data.relaxation;
      rec.ageRelaxation.decidedBy = byName;
      rec.ageRelaxation.decidedAt = ctx.now;
      addTimeline(rec, byName, `Age relaxation ${data.relaxation}`, ctx.now);
    }
  }

  if (data.kind === 'reject') {
    if (!note || note.length < REASON_MIN) throw fieldError('note', `Write why this application is rejected (at least ${REASON_MIN} characters)`, 'NOTE_NEEDED');
    rec.decisions.push({ kind: 'reject', by: stepFor, byName, at: ctx.now, note });
    rec.stage = 'rejected';
    rec.closedReason = note;
    addTimeline(rec, byName, `Rejected: ${note}`, ctx.now);
    tellParent(rec, `We are sorry. The application for ${appName(rec)} at ${x.s.name} was not approved.`);
    logEvent('application_rejected', `${appTag(rec)} by ${byName}`, x.c.person.id);
    return applicationDto(x, rec);
  }

  if (data.kind === 'waitlist') {
    if (!note || note.length < REASON_MIN) throw fieldError('note', `Write why this child is waitlisted (at least ${REASON_MIN} characters)`, 'NOTE_NEEDED');
    rec.decisions.push({ kind: 'waitlist', by: 'principal', byName, at: ctx.now, note });
    rec.stage = 'waitlisted';
    rec.waitlist = { since: ctx.now, reason: note };
    addTimeline(rec, byName, `Waitlisted: ${note}`, ctx.now);
    tellParent(rec, `${appName(rec)} is on the waitlist for ${classTitle(rec.classKey)} at ${x.s.name}. We will tell you when a seat is free.`);
    logEvent('application_waitlisted', `${appTag(rec)} by ${byName}`, x.c.person.id);
    return applicationDto(x, rec);
  }

  // approve
  const block = seatBlock(rec, seat, x.st);
  if (block) throw new HttpError(409, 'NO_SEAT', block);
  if (stepFor === 'principal') {
    if (!data.offer) throw fieldError('offer.days', 'Choose how many days the offer is valid');
    const fee = isRteApp(rec) ? null : admissionFeeOf(x.c.db, x.s.id, rec.yearId, rec.classKey);
    const terms: OfferTerms = fee ? { ...data.offer, amount: fee.amount } : data.offer;
    rec.decisions.push({ kind: 'approve', by: 'principal', byName, at: ctx.now, ...(note ? { note } : {}), terms });
    if (rec.quota === 'management') {
      rec.stage = 'awaiting_trustee';
      addTimeline(rec, byName, 'Approved by the Principal. Sent to Trustee for approval.', ctx.now);
      logEvent('management_quota_request', `${appTag(rec)} is waiting for a Trustee (App notice)`, x.c.person.id);
    } else {
      addTimeline(rec, byName, 'Approved by the Principal', ctx.now);
      putOffer(x.s, rec, terms, byName, ctx.now, x.c.today);
    }
    return applicationDto(x, rec);
  }
  const principal = [...rec.decisions].reverse().find((d) => d.by === 'principal' && d.kind === 'approve');
  const terms: OfferTerms = principal?.terms ?? { days: x.st.offerDays, amount: DEFAULT_ADVANCE, language: 'English' };
  rec.decisions.push({ kind: 'approve', by: 'trustee', byName, at: ctx.now, ...(note ? { note } : {}) });
  addTimeline(rec, byName, 'Approved by the Trustee', ctx.now);
  putOffer(x.s, rec, terms, byName, ctx.now, x.c.today);
  return applicationDto(x, rec);
});

/* ---------- offer (screen 12) ---------- */

route('POST', '/schools/:id/admissions/applications/:aid/offer/extend', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.decide);
  const rec = findApp(x, ctx.params.aid);
  if ((rec.stage !== 'offer_sent' && rec.stage !== 'expired') || !rec.offer) throw new HttpError(409, 'NO_OFFER', 'This application has no offer to extend.');
  const data = check(extendOfferSchema, ctx.body);
  const seat = seatsOf(x.c.db, x.s, x.st, rec.classKey, x.c.today);
  if (rec.stage === 'expired') {
    const block = seatBlock(rec, seat, x.st);
    if (block) throw new HttpError(409, 'NO_SEAT', `The offer cannot be extended. ${block}`);
  }
  const from = rec.offer.validUntil >= x.c.today ? rec.offer.validUntil : x.c.today;
  const next = new Date(Date.parse(`${from}T00:00:00Z`) + data.days * 86_400_000).toISOString().slice(0, 10);
  rec.offer.validUntil = next;
  rec.offer.status = 'active';
  rec.offer.extendedBy = x.c.person.name;
  rec.stage = 'offer_sent';
  delete rec.closedReason;
  addTimeline(rec, x.c.person.name, `Offer extended to ${formatDate(next)}`, ctx.now);
  tellParent(rec, `The admission offer for ${appName(rec)} now runs until ${formatDate(next)}. https://app.campusly.example${parentOfferPath(rec.token)}`);
  logEvent('offer_extended', `${appTag(rec)} to ${next}, by ${x.c.person.name}`, x.c.person.id);
  return applicationDto(x, rec);
});

route('POST', '/schools/:id/admissions/applications/:aid/offer/payment', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.admissionFee);
  const rec = findApp(x, ctx.params.aid);
  if (rec.stage !== 'offer_sent' || !rec.offer) throw new HttpError(409, 'NO_OFFER', 'This application has no active offer.');
  if (isRteApp(rec) || rec.offer.amount <= 0) throw new HttpError(409, 'NO_FEE', 'No admission fee is due for this child.');
  if (rec.offer.paid) throw new HttpError(409, 'ALREADY_PAID', 'The admission fee is already recorded.');
  const data = check(feeSchema, ctx.body);
  if (payNeedsReference(data.mode) && !trimmed(data.reference)) throw fieldError('reference', 'Enter the reference of the payment', 'REFERENCE_NEEDED');
  if (data.date && data.date > x.c.today) throw fieldError('date', 'The date cannot be in the future');
  rec.offer.paid = { mode: data.mode, reference: trimmed(data.reference) ?? 'Cash', at: ctx.now, by: x.c.person.name };
  addTimeline(rec, x.c.person.name, `Admission fee ₹ ${rec.offer.amount.toLocaleString('en-IN')} recorded (${data.mode})`, ctx.now);
  logEvent('admission_fee_recorded', `${appTag(rec)}, ${data.mode}, by ${x.c.person.name}`, x.c.person.id);
  return applicationDto(x, rec);
});

/* ---------- confirm admission (screen 13) ---------- */

route('POST', '/schools/:id/admissions/applications/:aid/confirm', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.process);
  const rec = findApp(x, ctx.params.aid);
  const data = check(confirmSchema, ctx.body);
  return confirmCore(x.c.db, x.s, x.st, rec, data, x.c.person.name, ctx.now, x.c.today);
});
