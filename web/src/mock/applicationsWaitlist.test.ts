import { beforeEach, describe, expect, it } from 'vitest';
import type {
  ApplicationDto,
  PublicApplicationDto,
  PublicPayResultDto,
  PublicRegisterDto,
  PublicRegisterResultDto,
} from '@/api/dto/admissions';
import type { OtpChallengeDto } from '@/api/dto/auth';
import type { StudentListDto } from '@/api/dto/students';
import { setMockLatency, useFreshMockDb, failNextRequest, getDb } from '.';
import { newEnquiry } from './admissionService';
import { HttpError } from './http';
import {
  call,
  ok,
  code,
  status,
  fields,
  message,
  lastOtp,
  principal,
  officer,
  counsellor,
  BOP,
  dateIn,
  detail,
  act,
  waitlist,
  rec,
  settings,
  dobFor,
  freshMobile,
  regBody,
  register,
  registered,
  sendUp,
} from './applicationsTestKit';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

describe('the waitlist', () => {
  it('lists classes with who waits, positions by day on the list, and the class with a free seat first', async () => {
    const w = await waitlist(await principal());
    expect(w.classes.map((c) => c.classKey)).toEqual(['jr_kg', 'sr_kg']);
    expect(w.classKey).toBe('jr_kg');
    const sr = await waitlist(await principal(), 'sr_kg');
    expect(sr.items.map((i) => i.position)).toEqual([1, 2, 3]);
    expect(sr.items.map((i) => i.name)).toEqual(['Disha Trivedi', 'Yash Bhatt', 'Fatima Khan']);
    expect(sr.classes.find((c) => c.classKey === 'sr_kg')?.seatFree).toBe(false);
    expect(sr.classes.find((c) => c.classKey === 'jr_kg')?.seatFree).toBe(true);
    expect(sr.can.offer).toBe(true);
  });

  it('renumbers the positions when a child leaves', async () => {
    const o = await officer();
    ok(await act(o, rec('Disha').id, 'withdraw', { reason: 'Found a seat elsewhere' }));
    const sr = await waitlist(o, 'sr_kg');
    expect(sr.items.map((i) => [i.name, i.position])).toEqual([
      ['Yash Bhatt', 1],
      ['Fatima Khan', 2],
    ]);
  });

  it('shows a seat free when an offer is withdrawn or expires', async () => {
    const o = await officer();
    expect((await waitlist(o)).classes.find((c) => c.classKey === 'sr_kg')?.seatFree).toBe(false);
    ok(await act(o, rec('Krish').id, 'withdraw', { reason: 'The family moved away' }));
    const sr = await waitlist(o, 'sr_kg');
    expect(sr.classes.find((c) => c.classKey === 'sr_kg')?.seatFree).toBe(true);
    expect(sr.classes.find((c) => c.classKey === 'sr_kg')?.free).toBe(1);
  });

  it('offers the freed seat to position 1 without a note', async () => {
    const p = await principal();
    const prisha = rec('Prisha');
    const d = ok<ApplicationDto>(
      await act(p, prisha.id, 'waitlist-offer', { days: 5, amount: 10_000, language: 'Gujarati' }),
    );
    expect(d.stage).toBe('offer_sent');
    expect(d.offer?.language).toBe('Gujarati');
    expect(d.waitlist).toBeNull();
    expect((await waitlist(p)).classes.some((c) => c.classKey === 'jr_kg')).toBe(false);
  });

  it('needs a written note to offer a child who is not at position 1', async () => {
    const o = await officer();
    const p = await principal();
    const a = await registered(o);
    const b = await registered(o);
    for (const x of [a, b]) {
      await sendUp(o, x.id);
      ok(await act(p, x.id, 'decision', { kind: 'waitlist', note: 'Waiting for a seat to open' }));
    }
    getDb().applications.find((x) => x.id === a.id)!.waitlist!.since -= 5000; // a waits longer
    const w = await waitlist(p, 'jr_kg');
    const second = w.items.find((i) => i.id === b.id)!;
    expect(second.position).toBe(3); // Prisha is 1, a is 2
    const terms = { days: 7, amount: 10_000, language: 'English' };
    const res = await act(p, b.id, 'waitlist-offer', terms);
    expect(code(res)).toBe('NOTE_NEEDED');
    expect(fields(res).note).toBe('Write why this child is offered before position 1.');
    const done = ok<ApplicationDto>(
      await act(p, b.id, 'waitlist-offer', { ...terms, note: 'Sibling of a current student' }),
    );
    expect(done.stage).toBe('offer_sent');
    expect(done.decisions.at(-1)?.outOfOrder).toBe(true);
    expect(done.decisions.at(-1)?.note).toBe('Sibling of a current student');
    expect(getDb().events.some((e) => e.type === 'waitlist_out_of_order')).toBe(true);
  });

  it('cannot offer when the class has no seat, and only the Principal offers', async () => {
    const p = await principal();
    const disha = rec('Disha');
    const res = await act(p, disha.id, 'waitlist-offer', {
      days: 7,
      amount: 10_000,
      language: 'English',
    });
    expect(code(res)).toBe('NO_SEAT');
    expect(message(res)).toBe('No seat in Sr KG');
    expect(
      code(
        await act(await officer(), rec('Prisha').id, 'waitlist-offer', {
          days: 7,
          amount: 10_000,
          language: 'English',
        }),
      ),
    ).toBe('NOT_ALLOWED');
    expect((await waitlist(await officer())).can.offer).toBe(false);
  });

  it('sends a management quota child to the Trustee when a seat is offered', async () => {
    const p = await principal();
    const prisha = rec('Prisha');
    prisha.quota = 'management';
    const d = ok<ApplicationDto>(
      await act(p, prisha.id, 'waitlist-offer', { days: 7, amount: 10_000, language: 'English' }),
    );
    expect(d.stage).toBe('awaiting_trustee');
    expect(d.decision.stepFor).toBe('trustee');
  });

  it('offers only a waitlisted child', async () => {
    expect(
      code(
        await act(await principal(), rec('Dev').id, 'waitlist-offer', {
          days: 7,
          amount: 10_000,
          language: 'English',
        }),
      ),
    ).toBe('NOT_WAITLISTED');
  });
});

describe('the parent pages', () => {
  const tokenOf = (first: string) => rec(first).token;
  const pub = (method: string, url: string, body?: unknown) => call(method, url, null, body);
  const getApp = async (token: string) =>
    ok<PublicApplicationDto>(await pub('GET', `/public/admission/applications/${token}`));

  it('opens the page with the right token and says the link is not valid for a wrong one', async () => {
    const p = await getApp(tokenOf('Saanvi'));
    expect(p.childName).toBe('Saanvi Gandhi');
    expect(p.classLabel).toBe('Class 1');
    expect(p.schoolName).toBe('Demo School Bopal');
    expect(p.offer?.amount).toBe(10_000);
    const bad = await pub('GET', '/public/admission/applications/not-a-token');
    expect(status(bad)).toBe(404);
    expect(code(bad)).toBe('LINK_INVALID');
    expect(message(bad)).toBe('This link is not valid. Ask the school for a new link.');
    expect(code(await pub('GET', '/public/admission/register/nothing'))).toBe('LINK_INVALID');
  });

  it('lets a parent upload a paper and see the school reason for a rejected one', async () => {
    const token = tokenOf('Kabir');
    const p = await getApp(token);
    const rejected = p.documents.find((d) => d.status === 'rejected')!;
    expect(rejected.rejectReason).toBe('The photo is blurred. Upload a clear copy.');
    expect(p.documentsLeft).toBeGreaterThan(0);
    const bad = await pub(
      'POST',
      `/public/admission/applications/${token}/documents/${rejected.id}`,
      { fileName: 'photo.gif', size: 1000 },
    );
    expect(code(bad)).toBe('FILE_NOT_ALLOWED');
    const after = ok<PublicApplicationDto>(
      await pub('POST', `/public/admission/applications/${token}/documents/${rejected.id}`, {
        fileName: 'photo.jpg',
        size: 150_000,
      }),
    );
    expect(after.documents.find((d) => d.id === rejected.id)?.status).toBe('uploaded');
    expect(after.documents.find((d) => d.id === rejected.id)?.rejectReason).toBeNull();
  });

  it('does not let a parent replace a verified paper or upload to a closed application', async () => {
    const token = tokenOf('Zoya');
    const p = await getApp(token);
    const verified = p.documents.find((d) => d.status === 'verified')!;
    expect(verified.canUpload).toBe(false);
    expect(
      code(
        await pub('POST', `/public/admission/applications/${token}/documents/${verified.id}`, {
          fileName: 'x.pdf',
          size: 1000,
        }),
      ),
    ).toBe('DOC_VERIFIED');
    const closedToken = tokenOf('Meet');
    const doc = rec('Meet').documents[0]!;
    expect((await getApp(closedToken)).uploadOpen).toBe(false);
    expect(
      code(
        await pub('POST', `/public/admission/applications/${closedToken}/documents/${doc.id}`, {
          fileName: 'x.pdf',
          size: 1000,
        }),
      ),
    ).toBe('APPLICATION_CLOSED');
  });

  it('takes the admission fee: a UPI payment with a reference, shown to the desk, only once', async () => {
    const token = tokenOf('Saanvi');
    const r = ok<PublicPayResultDto>(
      await pub('POST', `/public/admission/applications/${token}/pay`),
    );
    expect(r.amount).toBe(10_000);
    expect(r.reference).toMatch(/^UPI\d{12}$/);
    const mine = await getApp(token);
    expect(mine.offer?.paid?.mode).toBe('UPI');
    const d = await detail(await officer(), rec('Saanvi').id);
    expect(d.offer?.paid?.reference).toBe(r.reference);
    expect(d.confirm?.feeRequired).toBe(false);
    expect(code(await pub('POST', `/public/admission/applications/${token}/pay`))).toBe(
      'ALREADY_PAID',
    );
  });

  it('refuses payment for an expired offer, an RTE child and a frozen school', async () => {
    const gauri = tokenOf('Gauri');
    const expired = await pub('POST', `/public/admission/applications/${gauri}/pay`);
    expect(code(expired)).toBe('OFFER_EXPIRED');
    expect(message(expired)).toBe('This offer has expired. Contact the school.');
    const page = await getApp(gauri);
    expect(page.offer?.expired).toBe(true);
    expect(code(await pub('POST', `/public/admission/applications/${tokenOf('Mahi')}/pay`))).toBe(
      'NO_FEE',
    );
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(code(await pub('POST', `/public/admission/applications/${tokenOf('Saanvi')}/pay`))).toBe(
      'SCHOOL_FROZEN',
    );
  });

  it('keeps the offer unpaid when the payment fails, and a second try works', async () => {
    const token = tokenOf('Saanvi');
    failNextRequest(new HttpError(502, 'PAYMENT_FAILED', 'Payment failed. Try again.'));
    const failed = await pub('POST', `/public/admission/applications/${token}/pay`);
    expect(code(failed)).toBe('PAYMENT_FAILED');
    expect(rec('Saanvi').offer?.paid).toBeUndefined();
    expect(status(await pub('POST', `/public/admission/applications/${token}/pay`))).toBe(200);
  });

  describe('online registration', () => {
    function enquiryToken(): { id: string; mobile: string } {
      const db = getDb();
      const school = db.schools.find((s) => s.id === 'sch_bop')!;
      const mobile = freshMobile();
      const enq = newEnquiry(db, school, {
        firstName: 'Aarushi',
        lastName: 'Kothari',
        gender: 'female',
        dob: dobFor(4),
        classKey: 'jr_kg',
        parentName: 'Mehul Kothari',
        mobile,
        channel: 'Website',
        source: 'Website form',
        stage: 'new',
        ownerStaffId: 'BOP-0004',
        nextFollowUp: dateIn(1),
        createdBy: 'Website',
        createdAt: Date.now(),
        today: dateIn(0),
      });
      return { id: enq.id, mobile };
    }
    const onlineBody = (
      challengeId: string,
      otp: string,
      mobile: string,
      extra: Record<string, unknown> = {},
    ) => ({
      firstName: 'Aarushi',
      lastName: 'Kothari',
      gender: 'female',
      dob: dobFor(4),
      classKey: 'jr_kg',
      father: { name: 'Mehul Kothari', mobile },
      address: { line1: '3 Shreeji Residency', city: 'Ahmedabad', state: 'Gujarat', pin: '380058' },
      challengeId,
      otp,
      ...extra,
    });

    it('shows the form prefilled from the enquiry, with the fee and no RTE choice', async () => {
      const { id } = enquiryToken();
      const p = ok<PublicRegisterDto>(await pub('GET', `/public/admission/register/${id}`));
      expect(p.state).toBe('form');
      expect(p.fee).toBe(500);
      expect(p.prefill?.firstName).toBe('Aarushi');
      expect(p.classes.map((c) => c.key)).toContain('jr_kg');
      expect(p.yearName).toBe('2027-28');
    });

    it('registers after the mobile is verified: the application, the receipt (UPI) and the enquiry link', async () => {
      const { id, mobile } = enquiryToken();
      const ch = ok<OtpChallengeDto>(await pub('POST', `/public/admission/register/${id}/otp`));
      const otp = lastOtp();
      expect(otp).toMatch(/^\d{6}$/);
      const wrong = await pub(
        'POST',
        `/public/admission/register/${id}`,
        onlineBody(ch.challengeId, otp === '000000' ? '111111' : '000000', mobile),
      );
      expect(code(wrong)).toBe('OTP_INVALID');
      const done = ok<PublicRegisterResultDto>(
        await pub(
          'POST',
          `/public/admission/register/${id}`,
          onlineBody(ch.challengeId, otp, mobile),
        ),
      );
      expect(done.number).toMatch(/^APP\//);
      expect(done.receiptNo).toMatch(/^REG\//);
      expect(done.feeAmount).toBe(500);
      const app = getDb().applications.find((a) => a.number === done.number)!;
      expect(app.createdBy).toBe('Parent (online)');
      expect(app.fee?.mode).toBe('UPI');
      expect(app.quota).toBe('general');
      expect(getDb().enquiries.find((e) => e.id === id)?.stage).toBe('registered');
      const again = await pub(
        'POST',
        `/public/admission/register/${id}`,
        onlineBody(ch.challengeId, otp, mobile),
      );
      expect(code(again)).toBe('ALREADY_REGISTERED');
      const page = ok<PublicRegisterDto>(await pub('GET', `/public/admission/register/${id}`));
      expect(page.state).toBe('registered');
      expect(page.registered?.number).toBe(done.number);
      // the application token also opens the documents page
      expect((await getApp(app.token)).childName).toBe('Aarushi Kothari');
    });

    it('keeps the form when the payment fails: nothing is saved and the same code works again', async () => {
      const { id, mobile } = enquiryToken();
      const ch = ok<OtpChallengeDto>(await pub('POST', `/public/admission/register/${id}/otp`));
      const otp = lastOtp();
      failNextRequest(
        new HttpError(502, 'PAYMENT_FAILED', 'Payment failed. Your details are saved. Try again.'),
      );
      const before = getDb().applications.length;
      expect(
        code(
          await pub(
            'POST',
            `/public/admission/register/${id}`,
            onlineBody(ch.challengeId, otp, mobile),
          ),
        ),
      ).toBe('PAYMENT_FAILED');
      expect(getDb().applications.length).toBe(before);
      expect(
        status(
          await pub(
            'POST',
            `/public/admission/register/${id}`,
            onlineBody(ch.challengeId, otp, mobile),
          ),
        ),
      ).toBe(200);
    });

    it('sends a child below the minimum age to the desk, and says closed when admissions are closed', async () => {
      const { id, mobile } = enquiryToken();
      const ch = ok<OtpChallengeDto>(await pub('POST', `/public/admission/register/${id}/otp`));
      const otp = lastOtp();
      const young = await pub(
        'POST',
        `/public/admission/register/${id}`,
        onlineBody(ch.challengeId, otp, mobile, { dob: dobFor(3) }),
      );
      expect(code(young)).toBe('AGE_BELOW_MINIMUM');
      expect(message(young)).toMatch(/Please visit the school office/);
      settings().open = false;
      expect(
        ok<PublicRegisterDto>(await pub('GET', `/public/admission/register/${id}`)).state,
      ).toBe('closed');
      expect(
        code(
          await pub(
            'POST',
            `/public/admission/register/${id}`,
            onlineBody(ch.challengeId, otp, mobile),
          ),
        ),
      ).toBe('ADMISSIONS_CLOSED');
    });

    it('refuses a duplicate child with the same message as the desk', async () => {
      const { id, mobile } = enquiryToken();
      const ch = ok<OtpChallengeDto>(await pub('POST', `/public/admission/register/${id}/otp`));
      const otp = lastOtp();
      ok(
        await register(
          await counsellor(),
          regBody({ firstName: 'Aarushi', lastName: 'Kothari', dob: dobFor(4) }),
        ),
      );
      const res = await pub(
        'POST',
        `/public/admission/register/${id}`,
        onlineBody(ch.challengeId, otp, mobile),
      );
      expect(code(res)).toBe('DUPLICATE_APPLICATION');
      expect(message(res)).toBe('An open application for Aarushi Kothari already exists.');
    });
  });
});

describe('students who join an Upcoming year (Flow 9 list)', () => {
  const students = async (t: string, params: Record<string, string> = {}) =>
    ok<StudentListDto>(await call('GET', `${BOP}/students`, t, undefined, params));

  it('keeps the Current year list as it was, and offers the Upcoming year as a choice', async () => {
    const l = await students(await principal());
    expect(l.year?.name).toBe('2026-27');
    expect(l.total).toBe(538 - 2);
    expect(l.items.every((i) => i.joinsYear === null)).toBe(true);
    expect(l.years.map((y) => y.name)).toEqual(['2026-27', '2027-28']);
  });

  it('lists the admitted children under the Upcoming year with a Joins badge, and no Add student button', async () => {
    const p = await principal();
    const up = getDb().academicYears.find((y) => y.name === '2027-28')!;
    const l = await students(p, { yearId: up.id });
    expect(l.year?.name).toBe('2027-28');
    expect(l.total).toBe(3);
    expect(l.items.every((i) => i.joinsYear === '2027-28')).toBe(true);
    expect(l.items.map((i) => i.admissionNo).sort()).toEqual([
      'BOP/2027/0001',
      'BOP/2027/0002',
      'BOP/2027/0003',
    ]);
    expect(l.can.add).toBe(false);
    expect(l.readOnlyReason).toMatch(/admitted from Admissions/);
  });

  it('shows a newly admitted student under the Upcoming year and not under the Current one', async () => {
    const o = await officer();
    const krish = rec('Krish');
    const up = getDb().academicYears.find((y) => y.name === '2027-28')!;
    ok(
      await act(o, krish.id, 'confirm', {
        divisionId: (await detail(o, krish.id)).confirm!.divisions[0]!.id,
      }),
    );
    const l = await students(await principal(), { yearId: up.id });
    expect(l.total).toBe(4);
    expect(l.items.find((i) => i.name.startsWith('Krish'))?.divisionLabel).toMatch(
      /^sr_kg|Sr KG|-A$/,
    );
    const cur = await students(await principal(), { q: 'Krish Patel' });
    expect(cur.items.some((i) => i.admissionNo.includes('2027'))).toBe(false);
  });

  it('ignores a year that is not an Upcoming year with students', async () => {
    const p = await principal();
    const cur = getDb().academicYears.find((y) => y.name === '2026-27')!;
    const l = await students(p, { yearId: cur.id });
    expect(l.year?.name).toBe('2026-27');
    const none = await students(p, { yearId: 'yr_nothing' });
    expect(none.year?.name).toBe('2026-27');
  });
});
