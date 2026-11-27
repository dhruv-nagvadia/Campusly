import type { PublicApplicationDto, PublicDocDto, PublicPayResultDto, PublicRegisterDto, PublicRegisterResultDto } from '@/api/dto/admissions';
import { ADMISSION_DOC_LABELS, APP_DOC_STATUS_LABELS, APPLICATION_STAGE_LABELS, ENQUIRY_SOURCES, OPEN_STAGES } from '@/domain/admissions';
import { numericCode } from '@/lib/ids';
import { publicRegisterSchema } from '@/lib/validationAdmissions';
import type { ApplicationRecord, EnquiryRecord, MockDb, SchoolRecord } from '../db';
import { forbidden, HttpError } from '../http';
import { route, type RequestCtx } from '../server';
import { challengeDto, checkOtp, logEvent, sendMessage, startSignupChallenge } from '../services';
import { admissionYearOf, offerDaysLeft, parentDocumentsPath, settingsOf } from '../admissionService';
import { addTimeline, allMandatoryVerified, appName, appTag, classTitle, LINK_INVALID, refreshEarlyStage, sweepAdmissions } from '../applicationService';
import { check } from '../studentRules';
import { getDb } from '../db';
import { isFrozen, istDate } from './schools';
import { registerChild, uploadPaper, yearClassKeys } from './applications';

/**
 * Flow 10 (D), screens 18 to 20: the parent pages. A parent has no login: the registration link carries the enquiry
 * reference, the documents and offer links carry the token of the application. A wrong token is "link is not valid".
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14D.
 */
const PARENT = 'Parent (online)';
const FROZEN = 'This school is not taking changes now. Please contact the school.';

function byToken(db: MockDb, token: string | undefined): ApplicationRecord {
  const rec = db.applications.find((a) => a.token === token);
  if (!rec) throw new HttpError(404, 'LINK_INVALID', LINK_INVALID);
  return rec;
}

function schoolOf(db: MockDb, rec: { schoolId: string }): SchoolRecord {
  const s = db.schools.find((x) => x.id === rec.schoolId);
  if (!s) throw new HttpError(404, 'LINK_INVALID', LINK_INVALID);
  return s;
}

const todayOf = (ctx: RequestCtx): string => istDate(ctx.now);

const STATUS_TEXT: Partial<Record<ApplicationRecord['stage'], string>> = {
  registered: 'The school is checking your application and papers.',
  documents_verified: 'Your papers are verified. The school will contact you about the next step.',
  interaction: 'An interaction is planned. The school will contact you.',
  awaiting_principal: 'Your application is with the Principal.',
  awaiting_trustee: 'Your application is with the school management.',
  waitlisted: 'Your child is on the waitlist. We will tell you when a seat is free.',
  admitted: 'Admission is confirmed. Welcome!',
  rejected: 'We are sorry. We could not offer a seat this time.',
  withdrawn: 'This application was withdrawn.',
  expired: 'This offer has expired. Contact the school.',
};

function publicDto(db: MockDb, s: SchoolRecord, rec: ApplicationRecord, today: string): PublicApplicationDto {
  const year = db.academicYears.find((y) => y.id === rec.yearId);
  const open = (OPEN_STAGES as readonly string[]).includes(rec.stage) && !isFrozen(s);
  const documents: PublicDocDto[] = rec.documents.map((d) => ({
    id: d.id,
    label: ADMISSION_DOC_LABELS[d.type],
    mandatory: d.mandatory,
    status: d.status,
    statusLabel: APP_DOC_STATUS_LABELS[d.status],
    fileName: d.fileName ?? null,
    rejectReason: d.rejectReason ?? null,
    canUpload: open && d.status !== 'verified',
  }));
  const offer = rec.offer;
  return {
    schoolName: s.name,
    number: rec.number,
    childName: appName(rec),
    classLabel: classTitle(rec.classKey),
    yearName: year?.name ?? '',
    stage: rec.stage,
    stageLabel: APPLICATION_STAGE_LABELS[rec.stage],
    documents,
    documentsLeft: rec.documents.filter((d) => d.mandatory && (d.status === 'missing' || d.status === 'rejected')).length,
    uploadOpen: open,
    offer: offer
      ? {
          status: offer.status,
          amount: offer.amount,
          validUntil: offer.validUntil,
          daysLeft: offerDaysLeft(offer.validUntil, today),
          expired: offer.status === 'expired' || rec.stage === 'expired',
          paid: offer.paid ?? null,
          free: offer.amount <= 0,
          language: offer.language,
        }
      : null,
    statusText: rec.stage === 'offer_sent' ? (rec.offer?.paid ? 'The fee is received. The school will confirm the admission.' : 'You have an admission offer.') : (STATUS_TEXT[rec.stage] ?? ''),
  };
}

/* ---------- documents and offer pages (screens 19 and 20) ---------- */

route('GET', '/public/admission/applications/:token', (ctx) => {
  const db = getDb();
  const rec = byToken(db, ctx.params.token);
  const s = schoolOf(db, rec);
  const today = todayOf(ctx);
  sweepAdmissions(db, s, ctx.now, today);
  return publicDto(db, s, rec, today);
});

route('POST', '/public/admission/applications/:token/documents/:did', (ctx) => {
  const db = getDb();
  const rec = byToken(db, ctx.params.token);
  const s = schoolOf(db, rec);
  if (isFrozen(s)) throw forbidden('SCHOOL_FROZEN', FROZEN);
  const today = todayOf(ctx);
  sweepAdmissions(db, s, ctx.now, today);
  const st = settingsOf(db, s);
  uploadPaper(rec, ctx.params.did, ctx.body, PARENT, ctx.now, st);
  if (allMandatoryVerified(rec)) refreshEarlyStage(rec, st);
  return publicDto(db, s, rec, today);
});

route('POST', '/public/admission/applications/:token/pay', (ctx) => {
  const db = getDb();
  const rec = byToken(db, ctx.params.token);
  const s = schoolOf(db, rec);
  if (isFrozen(s)) throw forbidden('SCHOOL_FROZEN', FROZEN);
  const today = todayOf(ctx);
  sweepAdmissions(db, s, ctx.now, today);
  const offer = rec.offer;
  if (!offer || (rec.stage !== 'offer_sent' && rec.stage !== 'expired')) throw new HttpError(409, 'NO_OFFER', 'There is no offer to pay for.');
  if (rec.stage === 'expired' || offer.status === 'expired') throw new HttpError(409, 'OFFER_EXPIRED', 'This offer has expired. Contact the school.');
  if (offer.paid) throw new HttpError(409, 'ALREADY_PAID', 'The fee is already paid.');
  if (rec.quota === 'rte' || offer.amount <= 0) throw new HttpError(409, 'NO_FEE', 'No fee is due. The school will confirm the admission.');
  const reference = `UPI${numericCode(12)}`;
  offer.paid = { mode: 'UPI', reference, at: ctx.now, by: PARENT };
  addTimeline(rec, PARENT, `Admission fee ₹ ${offer.amount.toLocaleString('en-IN')} paid online (UPI ${reference})`, ctx.now);
  sendMessage('whatsapp', rec.mobile, `Payment of ₹ ${offer.amount.toLocaleString('en-IN')} received for ${appName(rec)} at ${s.name}. Reference ${reference}. The seat is held; the school will confirm the admission.`);
  logEvent('admission_fee_paid_online', `${appTag(rec)}, UPI`);
  const dto: PublicPayResultDto = { reference, amount: offer.amount };
  return dto;
});

/* ---------- online registration (screen 18) ---------- */

type Target = { kind: 'app'; rec: ApplicationRecord } | { kind: 'enquiry'; enq: EnquiryRecord };

function target(db: MockDb, token: string | undefined): Target {
  const rec = db.applications.find((a) => a.token === token);
  if (rec) return { kind: 'app', rec };
  const enq = db.enquiries.find((e) => e.id === token);
  if (!enq) throw new HttpError(404, 'LINK_INVALID', LINK_INVALID);
  const done = enq.applicationId ? db.applications.find((a) => a.id === enq.applicationId) : undefined;
  return done ? { kind: 'app', rec: done } : { kind: 'enquiry', enq };
}

route('GET', '/public/admission/register/:token', (ctx) => {
  const db = getDb();
  const t = target(db, ctx.params.token);
  const s = schoolOf(db, t.kind === 'app' ? t.rec : t.enq);
  const st = settingsOf(db, s);
  const year = admissionYearOf(db, st);
  const base = { schoolName: s.name, yearName: year?.name ?? '', cutoffDate: st.cutoffDate, fee: st.registrationFee, extras: st.extras, sources: [...ENQUIRY_SOURCES] };
  if (t.kind === 'app') {
    const dto: PublicRegisterDto = {
      ...base,
      state: 'registered',
      classes: [],
      prefill: null,
      registered: { number: t.rec.number, documentsPath: parentDocumentsPath(t.rec.token), receiptNo: t.rec.fee?.receiptNo ?? null },
    };
    return dto;
  }
  const keys = yearClassKeys(db, st);
  const closed = !st.open || !year || keys.length === 0 || isFrozen(s) || t.enq.stage === 'lost';
  const e = t.enq;
  const dto: PublicRegisterDto = {
    ...base,
    state: closed ? 'closed' : 'form',
    classes: keys.map((key) => ({ key, label: classTitle(key), medium: db.classes.find((c) => c.yearId === st.yearId && c.key === key)?.medium ?? 'English', minAge: st.minAge[key] ?? 0 })),
    prefill: { firstName: e.firstName, lastName: e.lastName, gender: e.gender ?? null, dob: e.dob ?? null, classKey: e.classKey ?? null, parentName: e.parentName, mobile: e.mobile, source: e.source },
    registered: null,
  };
  return dto;
});

route('POST', '/public/admission/register/:token/otp', (ctx) => {
  const db = getDb();
  const t = target(db, ctx.params.token);
  if (t.kind === 'app') throw new HttpError(409, 'ALREADY_REGISTERED', 'This child is already registered.');
  return challengeDto(startSignupChallenge(t.enq.mobile, ctx.now), 'sms');
});

route('POST', '/public/admission/register/:token', (ctx) => {
  const db = getDb();
  const t = target(db, ctx.params.token);
  if (t.kind === 'app') throw new HttpError(409, 'ALREADY_REGISTERED', `This child is already registered. Application no. ${t.rec.number}.`, { details: { documentsPath: parentDocumentsPath(t.rec.token) } });
  const s = schoolOf(db, t.enq);
  if (isFrozen(s)) throw forbidden('SCHOOL_FROZEN', FROZEN);
  const st = settingsOf(db, s);
  if (!st.open || !st.yearId) throw new HttpError(409, 'ADMISSIONS_CLOSED', 'Admissions are closed. Please contact the school.');
  const body = check(publicRegisterSchema, ctx.body);
  const ch = db.challenges.find((c) => c.id === body.challengeId && c.kind === 'signup' && c.mobile === t.enq.mobile);
  if (!ch) throw new HttpError(400, 'CHALLENGE_NOT_FOUND', 'This code is no longer valid. Request a new one.');
  checkOtp(ch, body.otp, ctx.now);
  const today = todayOf(ctx);
  const { challengeId: _c, otp: _o, ...rest } = body;
  void _c;
  void _o;
  const paid = st.registrationFee > 0 ? ({ mode: 'UPI', reference: `UPI${numericCode(12)}` } as const) : undefined;
  const { app, receiptNo, feeAmount } = registerChild(db, s, st, { ...rest, enquiryId: t.enq.id, quota: 'general' }, { by: PARENT, now: ctx.now, today, online: true, ...(paid ? { paid } : {}) });
  db.challenges = db.challenges.filter((c) => c.id !== ch.id);
  const dto: PublicRegisterResultDto = { number: app.number, receiptNo, feeAmount, documentsPath: parentDocumentsPath(app.token) };
  return dto;
});
