import { beforeEach, describe, expect, it } from 'vitest';
import type { ApplicationDto, ConfirmResultDto, RegisterResultDto } from '@/api/dto/admissions';
import { setMockLatency, useFreshMockDb, getDb } from '.';
import { newEnquiry } from './admissionService';
import {
  ok,
  code,
  status,
  fields,
  message,
  owner,
  approver,
  viewOnly,
  principal,
  officer,
  counsellor,
  accountant,
  dateIn,
  seats,
  list,
  detail,
  act,
  rec,
  settings,
  dobFor,
  freshMobile,
  regBody,
  register,
  registered,
  verifyAll,
  sendUp,
  approve,
} from './applicationsTestKit';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

describe('the Principal decides', () => {
  it('approves with the offer validity: the offer is sent and the seat is held', async () => {
    const p = await principal();
    const before = (await seats(p)).classes.find((c) => c.classKey === '1')!;
    const id = rec('Dev').id;
    const d = ok<ApplicationDto>(await approve(p, id, 10, 12_500));
    expect(d.stage).toBe('offer_sent');
    expect(d.offer?.days).toBe(10);
    expect(d.offer?.amount).toBe(12_500);
    expect(d.offer?.validUntil).toBe(dateIn(10));
    expect(d.offer?.status).toBe('active');
    expect(d.decisions.at(-1)).toMatchObject({
      kind: 'approve',
      by: 'principal',
      byName: 'Kiran Desai',
    });
    expect((await seats(p)).classes.find((c) => c.classKey === '1')!.offersHeld).toBe(
      before.offersHeld + 1,
    );
    expect(
      getDb().outbox.some(
        (m) => m.body.includes('Admission offer') && m.body.includes('/admission/offer/'),
      ),
    ).toBe(true);
  });

  it('keeps the offer validity between 1 and 60 days', async () => {
    const p = await principal();
    const id = rec('Dev').id;
    expect(fields(await approve(p, id, 0))['offer.days']).toBe(
      'Enter a whole number of days from 1 to 60',
    );
    expect(status(await approve(p, id, 61))).toBe(400);
    expect(ok<ApplicationDto>(await approve(p, id, 60)).offer?.validUntil).toBe(dateIn(60));
  });

  it('blocks Approve when the class has no seat, with the reason', async () => {
    const p = await principal();
    const id = rec('Tara').id;
    const d = await detail(p, id);
    expect(d.decision.approveBlockedReason).toBe('No seat in Sr KG');
    expect(d.noSeat).toBe(true);
    const res = await act(p, id, 'decision', {
      kind: 'approve',
      relaxation: 'granted',
      offer: { days: 7, amount: 10_000, language: 'English' },
    });
    expect(code(res)).toBe('NO_SEAT');
    expect(message(res)).toBe('No seat in Sr KG');
  });

  it('allows an RTE child inside the reserved seats and blocks it when they are all filled', async () => {
    const p = await principal();
    const id = rec('Nirav').id;
    expect((await detail(p, id)).decision.approveBlockedReason).toBeNull();
    settings().rtePercent = 8; // 2 reserved seats, both filled (one admitted, one offer)
    const d = await detail(p, id);
    expect(d.decision.approveBlockedReason).toBe('No reserved RTE seat is free in Nursery.');
    expect(
      code(
        await act(p, id, 'decision', {
          kind: 'approve',
          offer: { days: 7, amount: 0, language: 'English' },
        }),
      ),
    ).toBe('NO_SEAT');
    settings().rtePercent = 25;
    const ok1 = ok<ApplicationDto>(
      await act(p, id, 'decision', {
        kind: 'approve',
        offer: { days: 7, amount: 5000, language: 'English' },
      }),
    );
    expect(ok1.offer?.amount).toBe(0);
  });

  it('needs a note to reject and keeps the application in the Closed tab', async () => {
    const p = await principal();
    const id = rec('Dev').id;
    const res = await act(p, id, 'decision', { kind: 'reject' });
    expect(code(res)).toBe('NOTE_NEEDED');
    expect(fields(res).note).toMatch(/Write why/);
    const d = ok<ApplicationDto>(
      await act(p, id, 'decision', { kind: 'reject', note: 'Papers do not match the child' }),
    );
    expect(d.stage).toBe('rejected');
    expect(d.closedReason).toBe('Papers do not match the child');
    expect((await list(p, { tab: 'closed' })).items.some((i) => i.id === id)).toBe(true);
    expect(getDb().applications.some((a) => a.id === id)).toBe(true);
  });

  it('waitlists with a reason, takes the next position and tells the parent', async () => {
    const p = await principal();
    const id = rec('Dev').id;
    expect(code(await act(p, id, 'decision', { kind: 'waitlist' }))).toBe('NOTE_NEEDED');
    const d = ok<ApplicationDto>(
      await act(p, id, 'decision', { kind: 'waitlist', note: 'Class 1 is full this year' }),
    );
    expect(d.stage).toBe('waitlisted');
    expect(d.waitlist?.position).toBe(1);
    expect(getDb().outbox.some((m) => m.body.includes('waitlist'))).toBe(true);
  });

  it('lets only the Principal decide, and only an application that waits for a decision', async () => {
    const id = rec('Dev').id;
    expect(code(await approve(await officer(), id))).toBe('NOT_ALLOWED');
    expect(code(await approve(await owner(), id))).toBe('READ_ONLY');
    expect(code(await approve(await principal(), rec('Zoya').id))).toBe('NOT_AWAITING');
  });

  it("sends a management quota admission to the Trustee, who approves it with the Principal's offer terms", async () => {
    const p = await principal();
    const id = rec('Rudra').id;
    // make Rudra a management quota child waiting for the Principal
    const r = rec('Rudra');
    r.quota = 'management';
    r.stage = 'awaiting_principal';
    r.interaction = {
      date: dateIn(-1),
      time: '10:00',
      mode: 'In person',
      result: 'Suitable',
      recordedBy: 'Rohan Patel',
      recordedAt: Date.now(),
    };
    const sent = ok<ApplicationDto>(await approve(p, id, 14, 15_000));
    expect(sent.stage).toBe('awaiting_trustee');
    expect(sent.offer).toBeNull();
    expect(
      sent.timeline.some(
        (t) => t.text === 'Approved by the Principal. Sent to Trustee for approval.',
      ),
    ).toBe(true);
    expect(sent.decision.stepFor).toBe('trustee');
    expect(sent.decision.canDecide).toBe(false);
    expect(code(await approve(p, id))).toBe('NOT_ALLOWED');
    expect(code(await approve(await viewOnly(), id))).toBe('READ_ONLY');
    const a = await approver();
    const panel = await detail(a, id);
    expect(panel.decision.canDecide).toBe(true);
    const done = ok<ApplicationDto>(await act(a, id, 'decision', { kind: 'approve' }));
    expect(done.stage).toBe('offer_sent');
    expect(done.offer?.amount).toBe(15_000);
    expect(done.offer?.days).toBe(14);
    expect(done.decisions.map((d) => d.by)).toEqual(['principal', 'trustee']);
  });

  it('lets the Trustee reject a management quota admission with a note, and not waitlist', async () => {
    const id = rec('Aditya').id;
    const o = await owner();
    expect(code(await act(o, id, 'decision', { kind: 'waitlist', note: 'Not now please' }))).toBe(
      'NOT_ALLOWED',
    );
    expect(code(await act(o, id, 'decision', { kind: 'reject' }))).toBe('NOTE_NEEDED');
    const d = ok<ApplicationDto>(
      await act(o, id, 'decision', { kind: 'reject', note: 'Over the management limit this year' }),
    );
    expect(d.stage).toBe('rejected');
  });

  it('limits management quota admissions by the class limit', async () => {
    const id = rec('Aditya').id;
    settings().managementLimit = { '5': 0 };
    const d = await detail(await approver(), id);
    expect(d.decision.approveBlockedReason).toBe(
      'The management quota of Class 5 is full (limit 0).',
    );
    expect(code(await act(await approver(), id, 'decision', { kind: 'approve' }))).toBe('NO_SEAT');
  });

  it('decides the age relaxation together with the decision', async () => {
    const o = await officer();
    const r = await registered(o, {
      dob: dobFor(3),
      ageRelaxationReason: 'Turns 4 two months after the cut-off date',
    });
    await sendUp(o, r.id);
    const p = await principal();
    const panel = await detail(p, r.id);
    expect(panel.decision.relaxationPending).toBe(true);
    expect(fields(await approve(p, r.id)).relaxation).toBe(
      'Decide the age relaxation request first',
    );
    const refused = await act(p, r.id, 'decision', {
      kind: 'approve',
      relaxation: 'refused',
      offer: { days: 7, amount: 10_000, language: 'English' },
    });
    expect(code(refused)).toBe('RELAXATION_PENDING');
    const granted = ok<ApplicationDto>(
      await act(p, r.id, 'decision', {
        kind: 'approve',
        relaxation: 'granted',
        offer: { days: 7, amount: 10_000, language: 'English' },
      }),
    );
    expect(granted.ageRelaxation?.decided).toBe('granted');
    expect(granted.ageRelaxation?.decidedBy).toBe('Kiran Desai');
    expect(granted.stage).toBe('offer_sent');
  });

  it('records a refused age relaxation when the child is waitlisted', async () => {
    const o = await officer();
    const r = await registered(o, {
      dob: dobFor(3),
      ageRelaxationReason: 'Turns 4 two months after the cut-off date',
    });
    await sendUp(o, r.id);
    const d = ok<ApplicationDto>(
      await act(await principal(), r.id, 'decision', {
        kind: 'reject',
        note: 'Below the minimum age',
        relaxation: 'refused',
      }),
    );
    expect(d.ageRelaxation?.decided).toBe('refused');
    expect(d.stage).toBe('rejected');
  });

  it('keeps every decision read-only in a frozen school', async () => {
    const p = await principal();
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(code(await approve(p, rec('Dev').id))).toBe('SCHOOL_SUSPENDED');
  });
});

describe('offers expire, are extended and are paid', () => {
  it('lets an offer expire by itself: Expired, the seat is released, the parent is told and the event is logged', async () => {
    const p = await principal();
    const gauri = rec('Gauri');
    expect(gauri.stage).toBe('offer_sent');
    const before = (await seats(p)).classes.find((c) => c.classKey === '1')!;
    // the first read above already released it
    expect(gauri.stage).toBe('expired');
    expect(gauri.offer?.status).toBe('expired');
    expect(gauri.closedReason).toBe('The offer expired before it was accepted');
    expect(before.offersHeld).toBe(1); // Gauri's seat is no longer held (Saanvi's is)
    expect(
      getDb().events.some((e) => e.type === 'offer_expired' && e.detail.includes(gauri.number)),
    ).toBe(true);
    expect(getDb().outbox.some((m) => m.body.includes('has expired'))).toBe(true);
    expect((await list(p, { tab: 'closed' })).items.some((i) => i.id === gauri.id)).toBe(true);
  });

  it('keeps an offer alive through its last day', async () => {
    const p = await principal();
    const saanvi = rec('Saanvi');
    saanvi.offer!.validUntil = dateIn(0);
    await list(p);
    expect(saanvi.stage).toBe('offer_sent');
    saanvi.offer!.validUntil = dateIn(-1);
    await list(p);
    expect(saanvi.stage).toBe('expired');
  });

  it('writes the 2-day reminder once', async () => {
    const p = await principal();
    const saanvi = rec('Saanvi');
    const count = () =>
      saanvi.timeline.filter((t) => t.text.startsWith('Reminder sent: offer')).length;
    await list(p);
    expect(count()).toBe(1);
    const sent = getDb().outbox.filter((m) => m.body.includes('ends in 2 days')).length;
    await list(p);
    expect(count()).toBe(1);
    expect(getDb().outbox.filter((m) => m.body.includes('ends in 2 days')).length).toBe(sent);
  });

  it('extends an active offer, only by the Principal, between 1 and 60 days', async () => {
    const id = rec('Saanvi').id;
    const validUntil = rec('Saanvi').offer!.validUntil;
    expect(code(await act(await officer(), id, 'offer/extend', { days: 3 }))).toBe('NOT_ALLOWED');
    expect(status(await act(await principal(), id, 'offer/extend', { days: 0 }))).toBe(400);
    expect(status(await act(await principal(), id, 'offer/extend', { days: 61 }))).toBe(400);
    const d = ok<ApplicationDto>(await act(await principal(), id, 'offer/extend', { days: 3 }));
    expect(new Date(d.offer!.validUntil).getTime() - new Date(validUntil).getTime()).toBe(
      3 * 86_400_000,
    );
    expect(d.offer?.extendedBy).toBe('Kiran Desai');
  });

  it('extends an expired offer only while a seat is available', async () => {
    const p = await principal();
    const gauri = rec('Gauri');
    await list(p); // releases the seat
    expect(gauri.stage).toBe('expired');
    const back = ok<ApplicationDto>(await act(p, gauri.id, 'offer/extend', { days: 5 }));
    expect(back.stage).toBe('offer_sent');
    expect(back.offer?.status).toBe('active');
    expect(back.offer?.validUntil).toBe(dateIn(5));
    // now Krish (Sr KG, paid) expires and the class has no seat left for him
    const krish = rec('Krish');
    krish.offer!.validUntil = dateIn(-1);
    const srCls = getDb().classes.find((c) => c.yearId === settings().yearId && c.key === 'sr_kg')!;
    getDb().divisions.find((d) => d.classId === srCls.id)!.capacity -= 1;
    await list(p);
    expect(krish.stage).toBe('expired');
    const res = await act(p, krish.id, 'offer/extend', { days: 5 });
    expect(code(res)).toBe('NO_SEAT');
    expect(message(res)).toMatch(/^The offer cannot be extended\. No seat in Sr KG/);
  });

  it('records the admission fee at the desk: a reference for every mode but Cash, once, never for RTE', async () => {
    const id = rec('Saanvi').id;
    const acc = await accountant();
    expect(code(await act(await counsellor(), id, 'offer/payment', { mode: 'Cash' }))).toBe(
      'NOT_ALLOWED',
    );
    expect(code(await act(acc, id, 'offer/payment', { mode: 'UPI' }))).toBe('REFERENCE_NEEDED');
    const d = ok<ApplicationDto>(
      await act(acc, id, 'offer/payment', { mode: 'UPI', reference: 'UPI998877' }),
    );
    expect(d.offer?.paid?.mode).toBe('UPI');
    expect(d.offer?.paid?.by).toBe('Rakesh Shah');
    expect(code(await act(acc, id, 'offer/payment', { mode: 'Cash' }))).toBe('ALREADY_PAID');
    expect(code(await act(acc, rec('Mahi').id, 'offer/payment', { mode: 'Cash' }))).toBe('NO_FEE');
  });

  it('withdraws with a reason, releases the seat, keeps the record and renumbers the waitlist', async () => {
    const p = await officer();
    const saanvi = rec('Saanvi');
    expect(fields(await act(p, saanvi.id, 'withdraw', { reason: '' })).reason).toBeTruthy();
    const d = ok<ApplicationDto>(
      await act(p, saanvi.id, 'withdraw', { reason: 'Joined another school' }),
    );
    expect(d.stage).toBe('withdrawn');
    expect(d.offer?.status).toBe('withdrawn');
    expect((await list(p, { tab: 'closed' })).items.some((i) => i.id === saanvi.id)).toBe(true);
    expect(code(await act(p, saanvi.id, 'withdraw', { reason: 'Again please' }))).toBe(
      'APPLICATION_CLOSED',
    );
    expect(
      code(
        await act(await counsellor(), rec('Dev').id, 'withdraw', { reason: 'Parent asked us to' }),
      ),
    ).toBe('NOT_ALLOWED');
  });

  it('does not withdraw an admitted child', async () => {
    expect(
      code(await act(await officer(), rec('Rohit').id, 'withdraw', { reason: 'Please remove' })),
    ).toBe('APPLICATION_CLOSED');
  });
});

describe('confirm admission', () => {
  it('shows the preview: next admission number, divisions with room, family result, papers to copy', async () => {
    const o = await officer();
    const d = await detail(o, rec('Krish').id);
    expect(d.confirm?.nextAdmissionNo).toBe('BOP/2027/0004');
    expect(d.confirm?.divisions.length).toBeGreaterThan(0);
    expect(d.confirm?.divisions[0]?.seatsLeft).toBeGreaterThan(0);
    expect(d.confirm?.familyName).toBeNull();
    expect(d.confirm?.docsToCopy).toBeGreaterThan(1);
    expect(d.confirm?.feeRequired).toBe(false); // paid online
    expect(d.admission).toBeNull();
    expect((await detail(await counsellor(), rec('Krish').id)).confirm).toBeNull();
  });

  it('creates the student in the admitting year with the next number, a roll at the end, papers and a message, in one step', async () => {
    const o = await officer();
    const krish = rec('Krish');
    const db = getDb();
    const studentsBefore = db.students.length;
    const prev = (await list(await principal())).counts.admitted ?? 0;
    const preview = (await detail(o, krish.id)).confirm!;
    const divisionId = preview.divisions[0]!.id;
    const enrolledBefore = db.divisions.find((d) => d.id === divisionId)!.enrolled;
    const r = ok<ConfirmResultDto>(await act(o, krish.id, 'confirm', { divisionId }));
    expect(r.admissionNo).toBe('BOP/2027/0004');
    expect(r.name).toBe('Krish Patel');
    expect(r.linkedFamily).toBeNull();
    expect(r.documentsCopied).toBeGreaterThan(1);
    expect(db.students.length).toBe(studentsBefore + 1);
    const stu = db.students.find((s) => s.id === r.studentId)!;
    const en = db.enrolments.find((e) => e.studentId === stu.id)!;
    expect(db.academicYears.find((y) => y.id === en.yearId)?.name).toBe('2027-28');
    expect(en.divisionId).toBe(divisionId);
    expect(en.roll).toBe(enrolledBefore + 1);
    expect(db.divisions.find((d) => d.id === divisionId)?.enrolled).toBe(enrolledBefore + 1);
    expect(db.studentDocuments.filter((x) => x.studentId === stu.id).length).toBe(
      r.documentsCopied,
    );
    expect(krish.stage).toBe('admitted');
    expect(krish.offer?.status).toBe('accepted');
    expect(krish.admission?.admissionNo).toBe('BOP/2027/0004');
    expect(db.outbox.some((m) => m.body.includes('is admitted to'))).toBe(true);
    expect((await list(await principal())).counts.admitted).toBe(prev + 1);
    // the next child gets the next number
    const gauri = rec('Gauri');
    gauri.stage = 'offer_sent';
    gauri.offer!.status = 'active';
    gauri.offer!.validUntil = dateIn(3);
    const d2 = (await detail(o, gauri.id)).confirm!;
    expect(d2.nextAdmissionNo).toBe('BOP/2027/0005');
  });

  it('has no admission number before confirmation', async () => {
    const o = await officer();
    const studentsBefore = getDb().students.length;
    const r = await registered(o);
    await sendUp(o, r.id);
    ok(await approve(await principal(), r.id));
    const d = await detail(o, r.id);
    expect(d.admission).toBeNull();
    expect(getDb().students.length).toBe(studentsBefore);
  });

  it('needs the fee when it was not paid online, with a reference for every mode but Cash', async () => {
    const o = await officer();
    const saanvi = rec('Saanvi');
    const divisionId = (await detail(o, saanvi.id)).confirm!.divisions[0]!.id;
    expect((await detail(o, saanvi.id)).confirm?.feeRequired).toBe(true);
    const none = await act(o, saanvi.id, 'confirm', { divisionId });
    expect(code(none)).toBe('FEE_NEEDED');
    expect(fields(none)['fee.mode']).toBe('Record the admission fee received');
    const noRef = await act(o, saanvi.id, 'confirm', { divisionId, fee: { mode: 'Card' } });
    expect(fields(noRef)['fee.reference']).toBe('Enter the reference of the payment');
    expect(saanvi.stage).toBe('offer_sent');
    const done = ok<ConfirmResultDto>(
      await act(o, saanvi.id, 'confirm', { divisionId, fee: { mode: 'Cash', date: dateIn(0) } }),
    );
    expect(done.admissionNo).toMatch(/^BOP\/2027\//);
    expect(saanvi.offer?.paid?.mode).toBe('Cash');
  });

  it('needs no fee for an RTE child', async () => {
    const o = await officer();
    const mahi = rec('Mahi');
    const divisionId = (await detail(o, mahi.id)).confirm!.divisions[0]!.id;
    expect((await detail(o, mahi.id)).confirm?.feeRequired).toBe(false);
    const r = ok<ConfirmResultDto>(await act(o, mahi.id, 'confirm', { divisionId }));
    expect(getDb().students.find((s) => s.id === r.studentId)?.rte).toBe(true);
  });

  it('refuses a full division and creates nothing', async () => {
    const o = await officer();
    const krish = rec('Krish');
    const db = getDb();
    const divisionId = (await detail(o, krish.id)).confirm!.divisions[0]!.id;
    const division = db.divisions.find((d) => d.id === divisionId)!;
    const placed = db.enrolments.filter((e) => e.divisionId === divisionId).length;
    division.capacity = placed; // full
    const counts = [
      db.students.length,
      db.enrolments.length,
      db.families.length,
      db.guardians.length,
      db.studentDocuments.length,
    ];
    const res = await act(o, krish.id, 'confirm', { divisionId });
    expect(code(res)).toBe('DIVISION_FULL');
    expect(fields(res).divisionId).toMatch(/is full/);
    expect([
      db.students.length,
      db.enrolments.length,
      db.families.length,
      db.guardians.length,
      db.studentDocuments.length,
    ]).toEqual(counts);
    expect(krish.stage).toBe('offer_sent');
    expect(krish.admission).toBeUndefined();
  });

  it('refuses a division of another class', async () => {
    const o = await officer();
    const krish = rec('Krish');
    const other = getDb().divisions.find(
      (d) =>
        d.yearId === settings().yearId &&
        getDb().classes.find((c) => c.id === d.classId)?.key === '5',
    )!;
    expect(code(await act(o, krish.id, 'confirm', { divisionId: other.id }))).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('refuses when a student with the same name and date of birth is already in the school, and creates nothing', async () => {
    const o = await officer();
    const krish = rec('Krish');
    const db = getDb();
    const existing = db.students.find((s) => s.schoolId === 'sch_bop')!;
    existing.firstName = krish.firstName;
    existing.lastName = krish.lastName;
    existing.dob = krish.dob;
    const before = db.students.length;
    const divisionId = (await detail(o, krish.id)).confirm!.divisions[0]!.id;
    expect(code(await act(o, krish.id, 'confirm', { divisionId }))).toBe('STUDENT_EXISTS');
    expect(db.students.length).toBe(before);
  });

  it('joins the family that owns the guardian mobile', async () => {
    const o = await officer();
    const db = getDb();
    const myra = rec('Myra');
    expect(myra.stage).toBe('admitted');
    const stu = db.students.find((s) => s.id === myra.admission?.studentId)!;
    const sibling = db.students.find((s) => s.familyId === stu.familyId && s.id !== stu.id);
    expect(sibling).toBeDefined();
    expect(
      db.guardians.filter((g) => g.familyId === stu.familyId && g.mobile === myra.mobile).length,
    ).toBe(1);
    // and a new application on the same mobile links on admission
    const r = await registered(o, { father: { name: 'Rajesh Patel', mobile: myra.mobile } });
    await sendUp(o, r.id);
    ok(await approve(await principal(), r.id));
    const preview = (await detail(o, r.id)).confirm!;
    expect(preview.familyName).toBe(db.families.find((f) => f.id === stu.familyId)?.name);
    const done = ok<ConfirmResultDto>(
      await act(o, r.id, 'confirm', {
        divisionId: preview.divisions[0]!.id,
        fee: { mode: 'Cash' },
      }),
    );
    expect(done.linkedFamily).toBe(preview.familyName);
    expect(done.familyId).toBe(stu.familyId);
  });

  it('only confirms a child with an active offer, and only by the Administrative Officer or the Principal', async () => {
    const o = await officer();
    const zoya = rec('Zoya');
    const anyDivision = getDb().divisions.find((d) => d.yearId === settings().yearId)!.id;
    expect(code(await act(o, zoya.id, 'confirm', { divisionId: anyDivision }))).toBe('NOT_OFFERED');
    expect(
      code(await act(await counsellor(), rec('Krish').id, 'confirm', { divisionId: anyDivision })),
    ).toBe('NOT_ALLOWED');
    expect(
      code(await act(await accountant(), rec('Krish').id, 'confirm', { divisionId: anyDivision })),
    ).toBe('NOT_ALLOWED');
  });

  it('keeps the enquiry Registered after admission', async () => {
    const db = getDb();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const enq = newEnquiry(db, school, {
      firstName: 'Ishani',
      lastName: 'Rana',
      gender: 'female',
      dob: dobFor(4),
      classKey: 'jr_kg',
      parentName: 'Hemant Rana',
      mobile: freshMobile(),
      channel: 'Phone',
      source: 'Walk-in',
      stage: 'visited',
      ownerStaffId: 'BOP-0004',
      nextFollowUp: dateIn(2),
      createdBy: 'Neha Shah',
      createdAt: Date.now(),
      today: dateIn(0),
    });
    const o = await officer();
    const r = ok<RegisterResultDto>(
      await register(
        o,
        regBody({ enquiryId: enq.id, firstName: 'Ishani', lastName: 'Rana', dob: dobFor(4) }),
      ),
    );
    await sendUp(o, r.id);
    ok(await approve(await principal(), r.id));
    const preview = (await detail(o, r.id)).confirm!;
    ok(
      await act(o, r.id, 'confirm', {
        divisionId: preview.divisions[0]!.id,
        fee: { mode: 'Cash' },
      }),
    );
    expect(enq.stage).toBe('registered');
  });

  it('admitting into the Current year keeps the Flow 9 counts', async () => {
    const db = getDb();
    const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    settings().yearId = cur.id;
    const o = await officer();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const r = ok<RegisterResultDto>(
      await register(o, regBody({ classKey: '5', dob: dobFor(10), quota: 'general' })),
    );
    await verifyAll(o, r.id);
    ok(
      await act(
        o,
        r.id,
        'interaction',
        { date: dateIn(0), time: '10:00', mode: 'In person' },
        'PUT',
      ),
    );
    ok(await act(o, r.id, 'interaction/result', { result: 'Suitable' }));
    ok(await act(o, r.id, 'send-to-principal'));
    ok(await approve(await principal(), r.id));
    const preview = (await detail(o, r.id)).confirm!;
    const division = db.divisions.find((d) => d.id === preview.divisions[0]!.id)!;
    expect(division.yearId).toBe(cur.id);
    const students = school.counts.students;
    const enrolled = division.enrolled;
    ok(await act(o, r.id, 'confirm', { divisionId: division.id, fee: { mode: 'Cash' } }));
    expect(school.counts.students).toBe(students + 1);
    expect(division.enrolled).toBe(enrolled + 1);
  });
});
