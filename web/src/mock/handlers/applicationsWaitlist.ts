import type { WaitlistClassDto, WaitlistDto, WaitlistRowDto } from '@/api/dto/admissions';
import { DEFAULT_ADVANCE, REASON_MIN } from '@/domain/admissions';
import type { ClassKey } from '@/domain/school';
import { check, trimmed } from '../studentRules';
import { sendOfferSchema } from '@/lib/validationAdmissions';
import { admissionReason, requireAdmission, seatsOf } from '../admissionService';
import { addTimeline, appName, appTag, classTitle, positionOf, putOffer, seatBlock, waitlistOf } from '../applicationService';
import { HttpError } from '../http';
import { route } from '../server';
import { logEvent } from '../services';
import { schoolLock } from './academicYears';
import { fieldError } from './schools';
import { applicationDto, findApp, openAdmission, requireView, yearBrief, yearClassKeys } from './applications';

/**
 * Flow 10 (D), screen 14: the waitlist of each class and offering a freed seat.
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14D.
 */

route('GET', '/schools/:id/admissions/waitlist', (ctx) => {
  const x = openAdmission(ctx);
  requireView(x.a);
  const { db } = x.c;
  const lock = schoolLock(x.c, x.s);
  const keys = yearClassKeys(db, x.st);
  const classes: WaitlistClassDto[] = [];
  for (const key of keys) {
    const general = waitlistOf(db, x.s.id, x.st.yearId, key, false);
    const rte = waitlistOf(db, x.s.id, x.st.yearId, key, true);
    if (general.length + rte.length === 0) continue;
    const seat = seatsOf(db, x.s, x.st, key, x.c.today);
    classes.push({ classKey: key, classLabel: classTitle(key), waiting: general.length + rte.length, free: seat.free, seatFree: (general.length > 0 && seat.free > 0) || (rte.length > 0 && seat.rteReservedFree > 0) });
  }
  const wanted = ctx.query.classKey as ClassKey | undefined;
  const chosen = classes.find((c) => c.classKey === wanted) ?? classes.find((c) => c.seatFree) ?? classes[0];
  const items: WaitlistRowDto[] = chosen
    ? [...waitlistOf(db, x.s.id, x.st.yearId, chosen.classKey, false), ...waitlistOf(db, x.s.id, x.st.yearId, chosen.classKey, true)]
        .sort((p, q) => (p.waitlist?.since ?? 0) - (q.waitlist?.since ?? 0))
        .map((a) => ({ id: a.id, number: a.number, position: positionOf(db, a), name: appName(a), quota: a.quota, since: a.waitlist?.since ?? a.createdAt, reason: a.waitlist?.reason ?? '', mobile: a.mobile }))
    : [];
  const dto: WaitlistDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    year: yearBrief(db, x.st),
    classes,
    classKey: chosen?.classKey ?? null,
    items,
    defaults: { days: x.st.offerDays, amount: DEFAULT_ADVANCE, language: 'English' },
    can: { offer: x.a.decide && !lock },
    readOnlyReason: admissionReason(x.c, x.s, x.a.decide),
  };
  return dto;
});

/**
 * Offers a freed seat to a waitlisted child. Position 1 of its list goes first; another child needs a written note
 * (out-of-order offer). A management quota child goes to the Trustee first, like an Approve.
 */
route('POST', '/schools/:id/admissions/applications/:aid/waitlist-offer', (ctx) => {
  const x = openAdmission(ctx);
  requireAdmission(x.c, x.s, x.a.decide);
  const rec = findApp(x, ctx.params.aid);
  if (rec.stage !== 'waitlisted') throw new HttpError(409, 'NOT_WAITLISTED', 'This child is not on the waitlist.');
  const data = check(sendOfferSchema, ctx.body);
  const seat = seatsOf(x.c.db, x.s, x.st, rec.classKey, x.c.today);
  const block = seatBlock(rec, seat, x.st);
  if (block) throw new HttpError(409, 'NO_SEAT', block);
  const position = positionOf(x.c.db, rec);
  const note = trimmed(data.note);
  const outOfOrder = position !== 1;
  if (outOfOrder && (!note || note.length < REASON_MIN)) throw fieldError('note', 'Write why this child is offered before position 1.', 'NOTE_NEEDED');
  const byName = x.c.person.name;
  const terms = { days: data.days, amount: data.amount, language: data.language };
  rec.decisions.push({ kind: 'approve', by: 'principal', byName, at: ctx.now, ...(note ? { note } : {}), ...(outOfOrder ? { outOfOrder: true } : {}), terms });
  if (rec.quota === 'management') {
    rec.stage = 'awaiting_trustee';
    delete rec.waitlist;
    addTimeline(rec, byName, `Offered a freed seat${outOfOrder ? ' out of order' : ''}. Sent to Trustee for approval.`, ctx.now);
    logEvent('management_quota_request', `${appTag(rec)} is waiting for a Trustee (App notice)`, x.c.person.id);
  } else {
    addTimeline(rec, byName, `Offered a freed seat${outOfOrder ? ` out of order: ${note}` : ''}`, ctx.now);
    putOffer(x.s, rec, terms, byName, ctx.now, x.c.today);
  }
  if (outOfOrder) logEvent('waitlist_out_of_order', `${appTag(rec)} offered from position ${position}: ${note}`, x.c.person.id);
  return applicationDto(x, rec);
});
