import { z } from 'zod';
import type { CreateOrganizationResult, DraftDto, SignupVerifyResult, TrialCheckDto } from '@/api/dto/onboarding';
import { mobileSchema, onboardingDataSchema, otpSchema, panSchema } from '@/lib/validation';
import { maskMobile } from '@/lib/format';
import { id } from '@/lib/ids';
import { getDb, type DraftRecord, type PersonRecord, type SignupRecord } from '../db';
import { badRequest, HttpError } from '../http';
import { route, type RequestCtx } from '../server';
import {
  assertNotBlocked,
  buildSessionDto,
  challengeDto,
  checkOtp,
  createSession,
  findPersonByEmail,
  findPersonByMobile,
  logEvent,
  refreshOtp,
  sendMessage,
  startSignupChallenge,
} from '../services';
import { validate } from './auth';

/** Flow 2: Organization onboarding, path A (self sign-up). Contract: docs/flows/2-organization-onboarding/0-requirements.md */

const DAY = 86_400_000;
const DRAFT_KEPT_MS = 365 * DAY;
const SIGNUP_VALID_MS = 12 * 60 * 60 * 1000;

const NOT_FOUND_CHALLENGE = 'This code is no longer valid. Request a new one.';

function hasWorkspace(mobile: string): boolean {
  const person = findPersonByMobile(mobile);
  return !!person && getDb().assignments.some((a) => a.personId === person.id);
}

/** The verified-number token sent by the wizard. It is not a sign-in session. */
function requireSignup(ctx: RequestCtx): SignupRecord {
  const signup = getDb().signups.find((s) => s.token === ctx.token);
  if (!signup || signup.expiresAt < ctx.now) {
    throw new HttpError(401, 'SIGNUP_ENDED', 'Your sign-up timed out. Verify your number again to continue.');
  }
  return signup;
}

function draftDto(d: DraftRecord): DraftDto {
  return {
    step: d.step,
    data: d.data,
    savedAt: new Date(d.savedAt).toISOString(),
    keepUntil: new Date(d.savedAt + DRAFT_KEPT_MS).toISOString(),
  };
}

/* ---------- Verify the number (screen 1 and the reused OTP screen) ---------- */

route('POST', '/onboarding/otp/request', (ctx) => {
  const { mobile } = validate(z.object({ mobile: mobileSchema }), ctx.body);
  if (hasWorkspace(mobile)) throw new HttpError(409, 'HAS_WORKSPACE', 'This number already has a workspace.');
  assertNotBlocked(mobile, ctx.now);
  return challengeDto(startSignupChallenge(mobile, ctx.now));
});

route('POST', '/onboarding/otp/resend', (ctx) => {
  const { challengeId } = validate(z.object({ challengeId: z.string() }), ctx.body);
  const ch = getDb().challenges.find((c) => c.id === challengeId && c.kind === 'signup');
  if (!ch) throw badRequest('CHALLENGE_NOT_FOUND', NOT_FOUND_CHALLENGE);
  refreshOtp(ch, ctx.now);
  return challengeDto(ch, 'whatsapp');
});

route('POST', '/onboarding/otp/verify', (ctx) => {
  const { challengeId, otp } = validate(z.object({ challengeId: z.string(), otp: otpSchema }), ctx.body);
  const db = getDb();
  const ch = db.challenges.find((c) => c.id === challengeId && c.kind === 'signup');
  if (!ch) throw badRequest('CHALLENGE_NOT_FOUND', NOT_FOUND_CHALLENGE);
  checkOtp(ch, otp, ctx.now);
  db.challenges = db.challenges.filter((c) => c.id !== ch.id);

  db.signups = db.signups.filter((s) => s.mobile !== ch.mobile);
  const signup: SignupRecord = { token: id('sgn'), mobile: ch.mobile, verifiedAt: ctx.now, expiresAt: ctx.now + SIGNUP_VALID_MS };
  db.signups.push(signup);
  logEvent('signup_number_verified', maskMobile(ch.mobile));

  // A draft belongs to the verified number; one older than a year is removed (Q10).
  let draft: DraftRecord | undefined = db.drafts.find((d) => d.mobile === ch.mobile);
  let draftExpired = false;
  if (draft && ctx.now - draft.savedAt > DRAFT_KEPT_MS) {
    db.drafts = db.drafts.filter((d) => d !== draft);
    draft = undefined;
    draftExpired = true;
  }
  const result: SignupVerifyResult = {
    token: signup.token,
    mobile: ch.mobile,
    maskedMobile: maskMobile(ch.mobile),
    draft: draft ? draftDto(draft) : null,
    draftExpired,
  };
  return result;
});

/* ---------- Checks ---------- */

route('GET', '/onboarding/check-name', (ctx) => {
  const name = (ctx.query.name ?? '').trim().toLowerCase();
  const city = (ctx.query.city ?? '').trim().toLowerCase();
  const exists = !!name && getDb().orgs.some((o) => o.name.toLowerCase() === name && (o.city ?? '').toLowerCase() === city);
  return { exists };
});

/** One free trial per PAN (BR-23-09). */
route('GET', '/onboarding/trial-check', (ctx) => {
  const pan = validate(z.object({ pan: panSchema }), { pan: ctx.query.pan ?? '' }).pan;
  const db = getDb();
  const dto: TrialCheckDto = { eligible: !db.orgs.some((o) => o.pan === pan), trialDays: db.catalog.settings.trialDays };
  return dto;
});

/* ---------- Draft (screens 2 to 7) ---------- */

const draftSchema = z.object({
  step: z.number().int().min(1).max(3),
  data: z
    .object({
      trustName: z.string().max(200),
      city: z.string().max(100),
      pan: z.string().max(20),
      ownerName: z.string().max(200),
      ownerEmail: z.string().max(254),
    })
    .partial(),
});

route('GET', '/onboarding/draft', (ctx) => {
  const signup = requireSignup(ctx);
  const draft = getDb().drafts.find((d) => d.mobile === signup.mobile);
  return draft ? draftDto(draft) : null;
});

route('PUT', '/onboarding/draft', (ctx) => {
  const signup = requireSignup(ctx);
  const { step, data } = validate(draftSchema, ctx.body);
  const db = getDb();
  let draft = db.drafts.find((d) => d.mobile === signup.mobile);
  if (!draft) {
    draft = { mobile: signup.mobile, step, data, savedAt: ctx.now };
    db.drafts.push(draft);
  } else {
    draft.step = step;
    draft.data = data;
    draft.savedAt = ctx.now;
  }
  return draftDto(draft);
});

route('DELETE', '/onboarding/draft', (ctx) => {
  const signup = requireSignup(ctx);
  const db = getDb();
  db.drafts = db.drafts.filter((d) => d.mobile !== signup.mobile);
  logEvent('signup_draft_deleted', maskMobile(signup.mobile));
  return { ok: true };
});

/* ---------- Create the organization (screen 7) ---------- */

const createSchema = z.object({ data: onboardingDataSchema, acceptedTerms: z.boolean() });

route('POST', '/onboarding/organizations', (ctx) => {
  const signup = requireSignup(ctx);
  const body = validate(createSchema, ctx.body);
  if (!body.acceptedTerms) {
    throw badRequest('TERMS_REQUIRED', 'Agree to the Terms of use and the Privacy notice to continue.', {
      acceptedTerms: 'Agree to the Terms of use and the Privacy notice to continue.',
    });
  }
  const db = getDb();
  const { data } = body;
  if (hasWorkspace(signup.mobile)) throw new HttpError(409, 'HAS_WORKSPACE', 'This number already has a workspace.');
  if (findPersonByEmail(data.ownerEmail)) {
    throw badRequest('EMAIL_IN_USE', 'This email is already used by another account.', {
      ownerEmail: 'This email is already used by another account.',
    });
  }

  // One free trial per PAN (BR-23-09). It starts on the first school the Trust adds, not now.
  const trialAvailable = !db.orgs.some((o) => o.pan === data.pan);
  const { trialDays } = db.catalog.settings;

  const person: PersonRecord = {
    id: id('per'),
    name: data.ownerName,
    mobile: signup.mobile,
    email: data.ownerEmail,
    emailVerified: false,
    status: 'active',
    language: 'en',
    privacyAcceptedVersion: db.privacyNotice.currentVersion,
    parentConsentPurposes: null,
  };
  const orgId = id('org');
  db.people.push(person);
  db.orgs.push({
    id: orgId,
    name: data.trustName,
    status: 'active',
    emailSignIn: false,
    city: data.city,
    pan: data.pan,
    trialAvailable,
    createdAt: ctx.now,
  });
  db.assignments.push({
    id: id('asg'),
    personId: person.id,
    roleKey: 'trustee',
    kind: 'trust',
    orgId,
    level: 'Owner',
    startsOn: new Date(ctx.now).toISOString().slice(0, 10),
  });
  db.signups = db.signups.filter((s) => s.token !== signup.token);
  db.drafts = db.drafts.filter((d) => d.mobile !== signup.mobile);
  logEvent('organization_created', `${data.trustName}, ${data.city}${trialAvailable ? ', trial available' : ', no trial (PAN used before)'}`, person.id);

  sendMessage('sms', person.mobile, `Welcome to Campusly. ${data.trustName} is set up.${trialAvailable ? ` Add your first school to start your ${trialDays} day free trial.` : ''}`);
  sendMessage('email', data.ownerEmail, `Welcome to Campusly, ${data.ownerName}. Open Trust setup to add your Trust profile, documents and schools.`);

  const session = createSession(person, 'school', ctx, { seedOtherDevices: false });
  const result: CreateOrganizationResult = {
    token: session.token,
    session: buildSessionDto(session, person, ctx.now),
    organization: { name: data.trustName, trialAvailable, trialDays },
  };
  return result;
});
