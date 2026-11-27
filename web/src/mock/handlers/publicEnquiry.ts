import type { ClassChoiceDto, PublicDoneDto, PublicOtpDto, PublicSchoolDto } from '@/api/dto/enquiries';
import { LINK_TAG_PATTERN } from '@/domain/admissions';
import { ADMISSIONS_CLOSED, PUBLIC_SOURCES } from '@/domain/enquiries';
import { CLASS_LABELS } from '@/domain/school';
import { maskMobile } from '@/lib/format';
import { id, numericCode } from '@/lib/ids';
import { publicEnquirySchema, publicSubmitSchema } from '@/lib/validationEnquiries';
import { z } from 'zod';
import { entryClassKeys, newEnquiry, publicEnquiryPath, settingsOf, tomorrow } from '../admissionService';
import { getDb, type ChallengeRecord, type SchoolRecord } from '../db';
import { ADMISSION_BASE_URL, childNameOf, defaultOwner, duplicateEnquiry } from '../enquiryService';
import { badRequest, HttpError, notFound } from '../http';
import { route } from '../server';
import { assertNotBlocked, challengeDto, checkOtp, hitHourlyLimit, logEvent, MAX_OTP_PER_HOUR, OTP_VALID_MS, refreshOtp, sendMessage } from '../services';
import { validate } from './auth';
import { fieldError, istDate } from './schools';

/**
 * Flow 10 (C): the public enquiry form of screen 17. A parent has no account: the mobile is confirmed with a 6-digit code
 * (the same limits as the sign-up code: 5 codes an hour, 5 wrong tries, then 15 minutes). Paths are under /public/admission.
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14C.
 */

const NOT_ACTIVE = 'This admission link is not active. Ask the school for the right link.';
const CHALLENGE_GONE = 'This code is no longer valid. Request a new one.';

function publicSchool(code: string | undefined): SchoolRecord {
  const wanted = (code ?? '').toUpperCase();
  const s = getDb().schools.find((x) => x.code.toUpperCase() === wanted && (x.status === 'live' || x.status === 'setting_up'));
  if (!s) throw notFound(NOT_ACTIVE);
  return s;
}

const tagOf = (raw: string | undefined): string | undefined => {
  const t = (raw ?? '').trim();
  return t && LINK_TAG_PATTERN.test(t) ? t : undefined;
};

const closedError = (): HttpError => new HttpError(403, 'ADMISSIONS_CLOSED', ADMISSIONS_CLOSED);

route('GET', '/public/admission/:code', (ctx) => {
  const s = publicSchool(ctx.params.code);
  const db = getDb();
  const st = settingsOf(db, s);
  const classes: ClassChoiceDto[] = entryClassKeys(s).map((key) => ({ key, label: CLASS_LABELS[key] }));
  const dto: PublicSchoolDto = { schoolName: s.name, schoolCode: s.code, open: st.open, classes, sources: [...PUBLIC_SOURCES], prospectusPath: publicEnquiryPath(s) };
  return dto;
});

/** Checks the form and sends the 6-digit code to the parent's mobile. */
route('POST', '/public/admission/:code/otp', (ctx) => {
  const s = publicSchool(ctx.params.code);
  const db = getDb();
  if (!settingsOf(db, s).open) throw closedError();
  const form = validate(publicEnquirySchema, ctx.body);
  if (!entryClassKeys(s).includes(form.classKey)) throw fieldError('classKey', 'Choose a class from the list');
  assertNotBlocked(form.mobile, ctx.now);
  hitHourlyLimit(`otp:${form.mobile}`, MAX_OTP_PER_HOUR, ctx.now, 'Too many requests. Try again later.');
  const ch: ChallengeRecord = {
    id: id('chl'),
    kind: 'signup',
    personId: '',
    mobile: form.mobile,
    otp: numericCode(6),
    createdAt: ctx.now,
    expiresAt: ctx.now + OTP_VALID_MS,
    lastSentAt: ctx.now,
    wrongTries: 0,
    inviteToken: `admission:${s.code}`,
  };
  db.challenges.push(ch);
  sendMessage('sms', ch.mobile, `${ch.otp} is your code to confirm your admission enquiry at ${s.name}. Valid for 5 minutes. Do not share it.`);
  logEvent('admission_otp_sent', maskMobile(ch.mobile));
  const base = challengeDto(ch);
  const dto: PublicOtpDto = { challengeId: base.challengeId, maskedMobile: base.maskedMobile, expiresInSec: base.expiresInSec, resendAfterSec: base.resendAfterSec };
  return dto;
});

const challengeFor = (schoolCode: string, challengeId: string): ChallengeRecord => {
  const ch = getDb().challenges.find((c) => c.id === challengeId && c.kind === 'signup' && c.inviteToken === `admission:${schoolCode}`);
  if (!ch) throw badRequest('CHALLENGE_NOT_FOUND', CHALLENGE_GONE);
  return ch;
};

route('POST', '/public/admission/:code/otp/resend', (ctx) => {
  const s = publicSchool(ctx.params.code);
  const { challengeId } = validate(z.object({ challengeId: z.string() }), ctx.body);
  const ch = challengeFor(s.code, challengeId);
  refreshOtp(ch, ctx.now);
  const base = challengeDto(ch, 'whatsapp');
  const dto: PublicOtpDto = { challengeId: base.challengeId, maskedMobile: base.maskedMobile, expiresInSec: base.expiresInSec, resendAfterSec: base.resendAfterSec };
  return dto;
});

/** Confirms the code and adds the enquiry. A parent who sends the form twice does not make a second enquiry. */
route('POST', '/public/admission/:code/enquiries', (ctx) => {
  const s = publicSchool(ctx.params.code);
  const db = getDb();
  const st = settingsOf(db, s);
  if (!st.open) throw closedError();
  const form = validate(publicEnquirySchema, ctx.body);
  const { challengeId, otp } = validate(publicSubmitSchema, ctx.body);
  if (!entryClassKeys(s).includes(form.classKey)) throw fieldError('classKey', 'Choose a class from the list');
  const ch = challengeFor(s.code, challengeId);
  if (ch.mobile !== form.mobile) throw badRequest('CHALLENGE_MOBILE', 'The code was sent to a different number. Start again.');
  checkOtp(ch, otp, ctx.now);
  db.challenges = db.challenges.filter((c) => c.id !== ch.id);

  const today = istDate(ctx.now);
  const owner = defaultOwner(db, s.id);
  if (!owner) throw badRequest('NO_OWNER', 'The school has not set up its admission desk yet. Please call the school.');
  const tag = tagOf(form.tag);
  const prospectus = `${ADMISSION_BASE_URL}${publicEnquiryPath(s, tag)}`;
  const dto: PublicDoneDto = { message: 'Thank you. The school will call you.', prospectusPath: publicEnquiryPath(s) };

  const dup = duplicateEnquiry(db, s.id, form.firstName, form.mobile);
  if (dup) {
    dup.followUps.push({ id: id('fu'), at: ctx.now, by: 'Parent (online form)', note: 'The parent sent the enquiry form again.' });
    logEvent('public_enquiry_repeated', `${dup.number} sent again from the public form at ${s.name}`);
    return dto;
  }
  const rec = newEnquiry(db, s, {
    firstName: form.firstName,
    lastName: form.lastName,
    ...(form.dob ? { dob: form.dob } : {}),
    classKey: form.classKey,
    parentName: form.parentName,
    mobile: form.mobile,
    channel: tag ? 'QR' : 'Website',
    source: form.source,
    ...(form.source === 'Parent referral' && form.referredBy ? { referredBy: form.referredBy.trim() } : {}),
    stage: 'new',
    ownerStaffId: owner.staff.id,
    nextFollowUp: tomorrow(today),
    consent: true,
    ...(tag ? { linkTag: tag } : {}),
    createdBy: 'Parent (online form)',
    createdAt: ctx.now,
    today,
  });
  rec.followUps.push({ id: id('fu'), at: ctx.now, by: 'Parent (online form)', note: 'Enquiry sent from the online form.', nextFollowUp: rec.nextFollowUp as string });
  const text = `Thank you for your interest in ${s.name}. Our prospectus and admission details: ${prospectus}`;
  sendMessage('whatsapp', rec.mobile, text);
  sendMessage('sms', rec.mobile, text);
  logEvent('new_online_enquiry', `${rec.number} ${childNameOf(rec)} from the online form at ${s.name}. Notice to ${owner.name}.`, owner.personId);
  return dto;
});
