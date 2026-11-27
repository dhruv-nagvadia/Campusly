import { beforeEach, describe, expect, it } from 'vitest';
import type {
  ApplicationDto,
  RegisterResultDto,
  RegistrationCheckDto,
  RegistrationOptionsDto,
} from '@/api/dto/admissions';
import { setMockLatency, useFreshMockDb, getDb } from '.';
import { newEnquiry } from './admissionService';
import {
  call,
  ok,
  code,
  status,
  fields,
  message,
  owner,
  viewOnly,
  principal,
  vice,
  coordinator,
  officer,
  counsellor,
  accountant,
  teacher,
  ADM,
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
} from './applicationsTestKit';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

describe('seats and who sees the admissions', () => {
  it('shows the Principal the seat strip of the admitting year, RTE reserved seats included', async () => {
    const s = await seats(await principal());
    expect(s.year?.name).toBe('2027-28');
    expect(s.open).toBe(true);
    expect(s.noClasses).toBe(false);
    const nursery = s.classes.find((c) => c.classKey === 'nursery')!;
    expect(nursery.capacity).toBe(25);
    expect(nursery.rteReserved).toBe(6);
    // 25 seats, 6 of them reserved: 2 RTE children (one admitted, one with an offer) fill the reserved block
    expect(nursery.rteReservedFree).toBe(4);
    expect(nursery.free).toBe(19);
    expect(nursery.managementLimit).toBe(4);
  });

  it('counts Sr KG as full and Jr KG as having free seats', async () => {
    const s = await seats(await principal());
    expect(s.classes.find((c) => c.classKey === 'sr_kg')!.free).toBe(0);
    expect(s.classes.find((c) => c.classKey === 'jr_kg')!.free).toBe(12);
    expect(s.classes.find((c) => c.classKey === 'sr_kg')!.waitlisted).toBe(3);
  });

  it('lets office roles and the trustees look, and keeps a teacher out', async () => {
    for (const t of [
      await officer(),
      await counsellor(),
      await accountant(),
      await vice(),
      await owner(),
      await viewOnly(),
      await coordinator(),
    ]) {
      expect(status(await call('GET', `${ADM}/applications`, t))).toBe(200);
    }
    const res = await call('GET', `${ADM}/seats`, await teacher());
    expect(code(res)).toBe('NOT_ALLOWED');
  });

  it('gives each role its own buttons on the list', async () => {
    expect((await list(await counsellor())).can).toEqual({ register: true, importRte: false });
    expect((await list(await officer())).can).toEqual({ register: true, importRte: true });
    expect((await list(await accountant())).can.register).toBe(false);
    const view = await list(await viewOnly());
    expect(view.can.register).toBe(false);
    expect(view.readOnlyReason).toBeTruthy();
  });

  it('disables the RTE import with a reason when the entry class is not set', async () => {
    settings().rteClass = null;
    const l = await list(await officer());
    expect(l.can.importRte).toBe(false);
    expect(l.importReason).toBe('Set the RTE entry class in Admission settings first.');
    const counsellorList = await list(await counsellor());
    expect(counsellorList.importReason).toBe('Your role cannot import the RTE list.');
  });
});

describe('the applications list', () => {
  it('counts every stage tab and the open total', async () => {
    const l = await list(await principal());
    expect(l.counts.registered).toBeGreaterThanOrEqual(7);
    expect(l.counts.documents_verified).toBe(4);
    expect(l.counts.interaction).toBe(2);
    expect(l.counts.awaiting_principal).toBe(3);
    expect(l.counts.awaiting_trustee).toBe(1);
    expect(l.counts.waitlisted).toBe(4);
    expect(l.counts.admitted).toBe(3);
    expect(l.counts.closed).toBe(3); // rejected, withdrawn and the offer that expired by itself
    const c = (k: string) => l.counts[k] ?? 0;
    expect(c('all')).toBe(
      c('registered') +
        c('documents_verified') +
        c('interaction') +
        c('awaiting_principal') +
        c('awaiting_trustee') +
        c('offer_sent') +
        c('waitlisted'),
    );
  });

  it('filters by stage tab, class, quota and search', async () => {
    const t = await principal();
    const tab = await list(t, { tab: 'waitlisted' });
    expect(tab.items.every((i) => i.stage === 'waitlisted')).toBe(true);
    expect(tab.total).toBe(4);
    const cls = await list(t, { tab: 'waitlisted', classKey: 'sr_kg' });
    expect(cls.total).toBe(3);
    const rte = await list(t, { quota: 'rte', tab: 'all' });
    expect(rte.items.every((i) => i.quota === 'rte')).toBe(true);
    const found = await list(t, { q: 'Zoya' });
    expect(found.items.map((i) => i.name)).toEqual(['Zoya Sheikh']);
    expect((await list(t, { q: 'APP/26/0001', tab: 'all' })).items[0]?.name).toBe('Aarohi Parmar');
  });

  it('keeps rejected and withdrawn applications in the Closed tab, not in the open ones', async () => {
    const t = await principal();
    const closed = await list(t, { tab: 'closed' });
    expect(closed.items.map((i) => i.stage).sort()).toEqual(['expired', 'rejected', 'withdrawn']);
    expect(closed.items.find((i) => i.stage === 'rejected')?.closedReason).toMatch(
      /above the usual age/,
    );
    const open = await list(t, { tab: 'all' });
    expect(
      open.items.some(
        (i) => i.stage === 'rejected' || i.stage === 'withdrawn' || i.stage === 'admitted',
      ),
    ).toBe(false);
  });

  it('flags a child who waits for a class with no seat, and a child below the minimum age', async () => {
    const l = await list(await principal(), { tab: 'awaiting_principal' });
    const tara = l.items.find((i) => i.name === 'Tara Amin')!;
    expect(tara.noSeat).toBe(true);
    expect(tara.ageStatus).toBe('below_minimum');
    expect(tara.ageFlag).toBe('Below minimum age');
    const dev = l.items.find((i) => i.name === 'Dev Chauhan')!;
    expect(dev.noSeat).toBe(false);
  });

  it('says what the next step is', async () => {
    const t = await officer();
    const all = (await list(t, { tab: 'all', pageSize: '100' })).items;
    expect(all.find((i) => i.name === 'Anika Raval')?.nextStep).toBe('Send to Principal');
    expect(all.find((i) => i.name === 'Rudra Dave')?.nextStep).toBe('Schedule the interaction');
    expect(all.find((i) => i.name === 'Pari Mehta')?.nextStep).toBe(
      'Record the interaction result',
    );
    expect(all.find((i) => i.name === 'Dev Chauhan')?.nextStep).toBe('Principal decides');
    expect(all.find((i) => i.name === 'Krish Patel')?.nextStep).toBe('Confirm admission');
    expect(all.find((i) => i.name === 'Disha Trivedi')?.nextStep).toMatch(/^Waitlist position \d$/);
  });

  it('shows no classes message data when the year has no classes', async () => {
    const db = getDb();
    db.classes = db.classes.filter((c) => c.yearId !== settings().yearId);
    const l = await list(await principal());
    expect(l.noClasses).toBe(true);
    expect(l.seats).toEqual([]);
  });
});

describe('registration at the desk', () => {
  it('registers a child: number, receipt, fee, papers and a message to the parent', async () => {
    const t = await counsellor();
    const body = regBody();
    const r = ok<RegisterResultDto>(await register(t, body));
    expect(r.number).toMatch(/^APP\/\d\d\/\d{4}$/);
    expect(r.receiptNo).toMatch(/^REG\/\d\d\/\d{4}$/);
    expect(r.feeAmount).toBe(500);
    const d = await detail(t, r.id);
    expect(d.stage).toBe('registered');
    expect(d.fee?.status).toBe('received');
    expect(d.fee?.mode).toBe('UPI');
    expect(d.documents.length).toBeGreaterThan(2);
    expect(d.documents.every((x) => x.status === 'missing')).toBe(true);
    expect(
      getDb().outbox.some(
        (m) =>
          m.channel === 'whatsapp' &&
          m.body.includes(r.number) &&
          m.body.includes(r.receiptNo ?? 'x'),
      ),
    ).toBe(true);
    expect(d.nextStep).toBe('Papers are missing');
  });

  it('numbers receipts one after the other and never reuses them', async () => {
    const t = await counsellor();
    const a = ok<RegisterResultDto>(await register(t, regBody()));
    const b = ok<RegisterResultDto>(await register(t, regBody()));
    const n = (x: RegisterResultDto) => Number(x.receiptNo?.split('/').pop());
    expect(n(b)).toBe(n(a) + 1);
  });

  it('blocks a child below the minimum age unless age relaxation is asked for with a reason', async () => {
    const t = await counsellor();
    const young = { dob: dobFor(3) };
    const blocked = await register(t, regBody(young));
    expect(code(blocked)).toBe('AGE_BELOW_MINIMUM');
    expect(fields(blocked).ageRelaxationReason).toMatch(
      /needs 4\+\. Choose another class or tick age relaxation\./,
    );
    const short = await register(t, regBody({ ...young, ageRelaxationReason: 'no' }));
    expect(fields(short).ageRelaxationReason).toMatch(/at least 5 characters/);
    const r = ok<RegisterResultDto>(
      await register(
        t,
        regBody({ ...young, ageRelaxationReason: 'Turns 4 two months after the cut-off date' }),
      ),
    );
    const d = await detail(t, r.id);
    expect(d.age.status).toBe('below_minimum');
    expect(d.ageRelaxation?.decided).toBeNull();
    expect(d.ageRelaxation?.reason).toMatch(/two months/);
  });

  it('flags a child above the usual age without blocking', async () => {
    const r = ok<RegisterResultDto>(
      await register(await counsellor(), regBody({ dob: dobFor(7) })),
    );
    expect((await detail(await counsellor(), r.id)).age.status).toBe('above_usual');
  });

  it('refuses a second open application for the same first name and date of birth, until the first is withdrawn', async () => {
    const t = await officer();
    const first = regBody();
    const a = ok<RegisterResultDto>(await register(t, first));
    const dup = await register(t, {
      ...first,
      father: { name: 'Other Parent', mobile: freshMobile() },
    });
    expect(code(dup)).toBe('DUPLICATE_APPLICATION');
    expect(status(dup)).toBe(409);
    expect(message(dup)).toBe(
      `An open application for ${first.firstName} ${first.lastName} already exists.`,
    );
    ok(await act(t, a.id, 'withdraw', { reason: 'Parent changed their mind' }));
    expect(
      status(
        await register(t, { ...first, father: { name: 'Other Parent', mobile: freshMobile() } }),
      ),
    ).toBe(200);
  });

  it('takes no registration fee for an RTE child and only in the RTE entry class', async () => {
    const t = await officer();
    const r = ok<RegisterResultDto>(
      await register(
        t,
        regBody({
          classKey: 'nursery',
          dob: dobFor(3),
          quota: 'rte',
          fee: undefined,
          extras: { category: 'SC' },
          extrasConsent: true,
        }),
      ),
    );
    expect(r.receiptNo).toBeNull();
    expect(r.feeAmount).toBe(0);
    const d = await detail(t, r.id);
    expect(d.fee).toBeNull();
    expect(d.documents.map((x) => x.type)).toContain('income_certificate');
    expect(d.interaction.applies).toBe(false);
    expect(d.interaction.notAppliedReason).toBe(
      'No test or interaction is held for RTE applicants.',
    );
    const wrong = await register(t, regBody({ quota: 'rte', fee: undefined }));
    expect(code(wrong)).toBe('RTE_CLASS');
    settings().rteClass = null;
    expect(
      code(
        await register(
          t,
          regBody({ classKey: 'nursery', dob: dobFor(3), quota: 'rte', fee: undefined }),
        ),
      ),
    ).toBe('RTE_NOT_SET');
  });

  it('needs the fee mode, and a reference for every mode except Cash', async () => {
    const t = await counsellor();
    expect(code(await register(t, regBody({ fee: undefined })))).toBe('FEE_NEEDED');
    const noRef = await register(t, regBody({ fee: { mode: 'Card' } }));
    expect(code(noRef)).toBe('REFERENCE_NEEDED');
    expect(fields(noRef)['fee.reference']).toBeTruthy();
    expect(status(await register(t, regBody({ fee: { mode: 'Cash' } })))).toBe(200);
  });

  it('asks for no fee when the school has none set', async () => {
    settings().registrationFee = 0;
    const r = ok<RegisterResultDto>(
      await register(await counsellor(), regBody({ fee: undefined })),
    );
    expect(r.receiptNo).toBeNull();
  });

  it('keeps the extras the school switched on, needs consent for the sensitive ones, and never stores a full Aadhaar', async () => {
    const t = await counsellor();
    const st = settings();
    st.extras = ['category', 'motherTongue', 'aadhaar'];
    const noConsent = await register(t, regBody({ extras: { category: 'OBC' } }));
    expect(code(noConsent)).toBe('CONSENT_NEEDED');
    expect(fields(noConsent)['extras.category']).toBe('Consent needed before saving this field');
    const bad = await register(t, regBody({ extras: { aadhaar: '1234' }, extrasConsent: true }));
    expect(fields(bad)['extras.aadhaar']).toBe('Aadhaar has 12 digits');
    const r = ok<RegisterResultDto>(
      await register(
        t,
        regBody({
          extras: {
            category: 'OBC',
            motherTongue: 'Gujarati',
            aadhaar: '2345 6789 0123',
            religion: 'Hindu',
          },
          extrasConsent: true,
        }),
      ),
    );
    const d = await detail(t, r.id);
    const labels = d.extras.map((e) => e.label);
    expect(labels).toContain('Category');
    expect(labels).not.toContain('Religion');
    expect(d.extras.find((e) => e.label.startsWith('Aadhaar'))?.value).toBe('XXXX XXXX 0123');
    expect(JSON.stringify(getDb().applications.find((a) => a.id === r.id))).not.toContain(
      '234567890123',
    );
  });

  it('links the enquiry: Registered, application set, follow-up cleared and logged', async () => {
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
      source: 'Parent referral',
      stage: 'visited',
      ownerStaffId: 'BOP-0004',
      nextFollowUp: dateIn(2),
      createdBy: 'Neha Shah',
      createdAt: Date.now(),
      today: dateIn(0),
    });
    const t = await counsellor();
    const opts = ok<RegistrationOptionsDto>(
      await call('GET', `${ADM}/register/options`, t, undefined, { enquiry: enq.id }),
    );
    expect(opts.prefill?.firstName).toBe('Ishani');
    expect(opts.prefill?.classKey).toBe('jr_kg');
    const r = ok<RegisterResultDto>(
      await register(
        t,
        regBody({ enquiryId: enq.id, firstName: 'Ishani', lastName: 'Rana', dob: dobFor(4) }),
      ),
    );
    expect(enq.stage).toBe('registered');
    expect(enq.applicationId).toBe(r.id);
    expect(enq.nextFollowUp).toBeUndefined();
    expect(enq.followUps.at(-1)?.note).toMatch(/Registered\. Application APP/);
    const again = ok<RegistrationOptionsDto>(
      await call('GET', `${ADM}/register/options`, t, undefined, { enquiry: enq.id }),
    );
    expect(again.existing?.id).toBe(r.id);
    expect((await detail(t, r.id)).enquiry?.number).toBe(enq.number);
  });

  it('needs a father or a guardian with a mobile number', async () => {
    const res = await register(await counsellor(), regBody({ father: undefined }));
    expect(status(res)).toBe(400);
    expect(fields(res)['father.name']).toBe('Add the father or a guardian with a mobile number');
    expect(
      status(
        await register(
          await counsellor(),
          regBody({
            father: undefined,
            guardian: { name: 'Bhavna Rana', mobile: freshMobile(), relation: 'Mother' },
          }),
        ),
      ),
    ).toBe(200);
  });

  it('refuses a class the year does not have, a missing year, a wrong role and a frozen school', async () => {
    const t = await counsellor();
    getDb().classes = getDb().classes.filter(
      (c) => !(c.yearId === settings().yearId && c.key === 'jr_kg'),
    );
    expect(code(await register(t, regBody()))).toBe('CLASS_NOT_OPEN');
    settings().yearId = null;
    expect(code(await register(t, regBody()))).toBe('NO_YEAR');
  });

  it('does not let the Accountant, a trustee viewer or a teacher register, and not in a frozen school', async () => {
    expect(code(await register(await accountant(), regBody()))).toBe('NOT_ALLOWED');
    expect(code(await register(await viewOnly(), regBody()))).toBe('READ_ONLY');
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'archived';
    expect(code(await register(await counsellor(), regBody()))).toBe('SCHOOL_ARCHIVED');
  });

  it('checks a duplicate and the age line while typing', async () => {
    const t = await counsellor();
    const body = regBody();
    const r = ok<RegisterResultDto>(await register(t, body));
    const c = ok<RegistrationCheckDto>(
      await call('GET', `${ADM}/register/check`, t, undefined, {
        firstName: body.firstName,
        dob: body.dob,
        classKey: 'jr_kg',
      }),
    );
    expect(c.duplicate?.id).toBe(r.id);
    expect(c.age?.status).toBe('eligible');
    expect(c.age?.line).toMatch(/^Age on 31 Mar 2027 is 4 y 7 m$/);
    const young = ok<RegistrationCheckDto>(
      await call('GET', `${ADM}/register/check`, t, undefined, {
        firstName: 'Nobody',
        dob: dobFor(3),
        classKey: 'jr_kg',
      }),
    );
    expect(young.age?.belowMessage).toMatch(/needs 4\+/);
  });
});

describe('papers', () => {
  it('lists the papers the class needs with the mandatory flag from the settings', async () => {
    const t = await officer();
    const r = await registered(t);
    const d = await detail(t, r.id);
    const types = d.documents.map((x) => x.type);
    expect(types).toEqual(
      expect.arrayContaining(['birth_certificate', 'passport_photo', 'address_proof']),
    );
    expect(types).not.toContain('previous_tc');
    expect(d.documents.find((x) => x.type === 'birth_certificate')?.mandatory).toBe(true);
    expect(d.documents.find((x) => x.type === 'report_card')).toBeUndefined();
    const withSchool = await registered(t, {
      classKey: '1',
      dob: dobFor(6),
      previousSchool: { name: 'Little Flower School' },
    });
    expect((await detail(t, withSchool.id)).documents.map((x) => x.type)).toEqual(
      expect.arrayContaining(['previous_tc', 'report_card']),
    );
  });

  it('lets the desk upload a paper, and checks the file type and size', async () => {
    const t = await counsellor();
    const r = await registered(t);
    const d = await detail(t, r.id);
    const doc = d.documents[0]!;
    expect(
      code(await act(t, r.id, `documents/${doc.id}/upload`, { fileName: 'scan.exe', size: 1000 })),
    ).toBe('FILE_NOT_ALLOWED');
    expect(
      code(
        await act(t, r.id, `documents/${doc.id}/upload`, {
          fileName: 'scan.pdf',
          size: 6 * 1024 * 1024,
        }),
      ),
    ).toBe('FILE_NOT_ALLOWED');
    const done = ok<ApplicationDto>(
      await act(t, r.id, `documents/${doc.id}/upload`, { fileName: 'birth.jpg', size: 200_000 }),
    );
    expect(done.documents[0]?.status).toBe('uploaded');
    expect(done.documents[0]?.fileName).toBe('birth.jpg');
  });

  it('lets only the Administrative Officer and the Principal verify, and only an uploaded paper', async () => {
    const o = await officer();
    const r = await registered(o);
    const doc = (await detail(o, r.id)).documents[0]!;
    expect(code(await act(o, r.id, `documents/${doc.id}/verify`))).toBe('DOC_NOT_UPLOADED');
    const c = await counsellor();
    ok(await act(c, r.id, `documents/${doc.id}/upload`, { fileName: 'a.pdf', size: 1000 }));
    expect(code(await act(c, r.id, `documents/${doc.id}/verify`))).toBe('NOT_ALLOWED');
    const v = ok<ApplicationDto>(await act(o, r.id, `documents/${doc.id}/verify`));
    expect(v.documents[0]?.status).toBe('verified');
    expect(v.documents[0]?.verifiedBy).toBe('Rohan Patel');
  });

  it('needs a reason to reject, shows it, and lets the paper be uploaded again', async () => {
    const o = await officer();
    const r = await registered(o);
    const doc = (await detail(o, r.id)).documents[0]!;
    ok(await act(o, r.id, `documents/${doc.id}/upload`, { fileName: 'a.pdf', size: 1000 }));
    expect(status(await act(o, r.id, `documents/${doc.id}/reject`, { reason: '' }))).toBe(400);
    const rej = ok<ApplicationDto>(
      await act(o, r.id, `documents/${doc.id}/reject`, { reason: 'The scan is blurred' }),
    );
    expect(rej.documents[0]?.status).toBe('rejected');
    expect(rej.documents[0]?.rejectReason).toBe('The scan is blurred');
    const again = ok<ApplicationDto>(
      await act(o, r.id, `documents/${doc.id}/upload`, { fileName: 'b.pdf', size: 1000 }),
    );
    expect(again.documents[0]?.status).toBe('uploaded');
    expect(again.documents[0]?.rejectReason).toBeNull();
  });

  it('moves to Documents verified when every mandatory paper is verified, and back when one is rejected', async () => {
    const o = await officer();
    const r = await registered(o);
    await verifyAll(o, r.id);
    const d = await detail(o, r.id);
    expect(d.stage).toBe('documents_verified');
    expect(d.docsSummary.verified).toBe(d.docsSummary.mandatory);
    expect(d.nextStep).toBe('Send to Principal');
    const doc = d.documents.find((x) => x.mandatory)!;
    const back = ok<ApplicationDto>(
      await act(o, r.id, `documents/${doc.id}/reject`, { reason: 'Name does not match' }),
    );
    expect(back.stage).toBe('registered');
  });

  it('does not replace a verified paper', async () => {
    const o = await officer();
    const r = await registered(o);
    await verifyAll(o, r.id);
    const doc = (await detail(o, r.id)).documents[0]!;
    const res = await act(o, r.id, `documents/${doc.id}/upload`, {
      fileName: 'new.pdf',
      size: 1000,
    });
    expect(code(res)).toBe('DOC_VERIFIED');
    expect(status(res)).toBe(409);
  });

  it('locks the papers once the application is with the Principal', async () => {
    const o = await officer();
    const r = await registered(o);
    await sendUp(o, r.id);
    const doc = (await detail(o, r.id)).documents[0]!;
    expect(
      code(await act(o, r.id, `documents/${doc.id}/reject`, { reason: 'Changed my mind' })),
    ).toBe('DOCUMENTS_LOCKED');
  });

  it('copies the seeded states: a rejected paper keeps its reason', async () => {
    const d = await detail(await officer(), rec('Kabir').id);
    expect(d.stage).toBe('registered');
    expect(d.documents.find((x) => x.status === 'rejected')?.rejectReason).toBe(
      'The photo is blurred. Upload a clear copy.',
    );
  });
});

describe('interaction and sending to the Principal', () => {
  it('holds no interaction for RTE and below the class set in the settings', async () => {
    const o = await officer();
    const rte = await detail(o, rec('Jiya').id);
    expect(rte.interaction.applies).toBe(false);
    const res = await act(
      o,
      rec('Jiya').id,
      'interaction',
      { date: dateIn(1), time: '10:00', mode: 'In person' },
      'PUT',
    );
    expect(code(res)).toBe('NO_INTERACTION');
    const jr = await detail(o, rec('Zoya').id);
    expect(jr.interaction.applies).toBe(false);
    expect((await detail(o, rec('Rudra').id)).interaction.applies).toBe(true);
  });

  it('lets the Counsellor schedule, not in the past, and moves the stage to Interaction', async () => {
    const c = await counsellor();
    const id = rec('Rudra').id;
    expect(
      fields(
        await act(
          c,
          id,
          'interaction',
          { date: dateIn(-1), time: '10:00', mode: 'In person' },
          'PUT',
        ),
      ).date,
    ).toBe('Choose today or a later date');
    const d = ok<ApplicationDto>(
      await act(c, id, 'interaction', { date: dateIn(2), time: '11:15', mode: 'Video' }, 'PUT'),
    );
    expect(d.stage).toBe('interaction');
    expect(d.interaction.record?.time).toBe('11:15');
    expect(d.nextStep).toBe('Record the interaction result');
  });

  it('lets the Coordinator record the result for their classes only, and the Counsellor never', async () => {
    const co = await coordinator();
    const hriday = rec('Hriday').id; // Class 9: middle and secondary
    const pari = rec('Pari').id; // Class 5: primary, not the Coordinator's
    expect(
      code(await act(await counsellor(), hriday, 'interaction/result', { result: 'Suitable' })),
    ).toBe('NOT_ALLOWED');
    expect(code(await act(co, pari, 'interaction/result', { result: 'Suitable' }))).toBe(
      'NOT_ALLOWED',
    );
    const done = ok<ApplicationDto>(
      await act(co, hriday, 'interaction/result', {
        result: 'Suitable',
        remarks: 'Strong in maths',
      }),
    );
    expect(done.interaction.record?.recordedBy).toBe('Anjali Mehta');
    expect(done.stage).toBe('documents_verified');
    ok(await act(await officer(), pari, 'interaction/result', { result: 'Suitable' }));
  });

  it('cannot record a result before the interaction is scheduled', async () => {
    expect(
      code(
        await act(await officer(), rec('Rudra').id, 'interaction/result', { result: 'Suitable' }),
      ),
    ).toBe('NOT_SCHEDULED');
  });

  it('sends to the Principal only when every mandatory paper is verified and, where it applies, the result is recorded', async () => {
    const o = await officer();
    const r = await registered(o, { classKey: '1', dob: dobFor(6) });
    const early = await act(o, r.id, 'send-to-principal');
    expect(code(early)).toBe('DOCS_NOT_VERIFIED');
    expect((await detail(o, r.id)).reasons.sendToPrincipal).toBe(
      'Verify every mandatory paper first.',
    );
    await verifyAll(o, r.id);
    expect(code(await act(o, r.id, 'send-to-principal'))).toBe('INTERACTION_NEEDED');
    expect((await detail(o, r.id)).reasons.sendToPrincipal).toBe(
      'Record the interaction result first.',
    );
    ok(
      await act(
        o,
        r.id,
        'interaction',
        { date: dateIn(0), time: '10:00', mode: 'In person' },
        'PUT',
      ),
    );
    ok(await act(o, r.id, 'interaction/result', { result: 'Needs another round' }));
    expect(code(await act(o, r.id, 'send-to-principal'))).toBe('INTERACTION_NEEDED');
    ok(await act(o, r.id, 'interaction', { date: dateIn(1), time: '10:00', mode: 'Phone' }, 'PUT'));
    ok(await act(o, r.id, 'interaction/result', { result: 'Suitable' }));
    const sent = ok<ApplicationDto>(await act(o, r.id, 'send-to-principal'));
    expect(sent.stage).toBe('awaiting_principal');
    expect(sent.timeline[0]?.text).toBe('Sent to the Principal');
  });

  it('needs no interaction below the class set in the settings and for RTE', async () => {
    const o = await officer();
    const r = await registered(o);
    await verifyAll(o, r.id);
    expect(ok<ApplicationDto>(await act(o, r.id, 'send-to-principal')).stage).toBe(
      'awaiting_principal',
    );
  });

  it('does not let the Counsellor send to the Principal', async () => {
    const r = await registered(await counsellor());
    expect(code(await act(await counsellor(), r.id, 'send-to-principal'))).toBe('NOT_ALLOWED');
  });
});
