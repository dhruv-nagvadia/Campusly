import { addDaysIso } from '@/domain/academic';
import { defaultMinAge, type EnquiryChannel, type EnquirySource, type EnquiryStage } from '@/domain/admissions';
import { slotLabel } from '@/domain/enquiries';
import type { ClassKey } from '@/domain/school';
import type { MockDb, SchoolRecord } from './db';
import { newEnquiry } from './admissionService';
import { deskPeople, visitDayProblem, type DeskPerson } from './enquiryService';
import { istDate } from './handlers/schools';
import { id } from '@/lib/ids';
import { formatDate } from '@/lib/format';

/**
 * Demo enquiries of Demo School Bopal (flow 10): 40 across all six stages, with follow-up logs, campus visits, owners among
 * the Admission Counsellor, Receptionist and Administrative Officer, follow-ups due today and late, a few Lost with reasons, and
 * some Registered that no application is linked to yet (the registration half links them). All dates are relative to `now`.
 */

const DAY = 86_400_000;

interface Row {
  f: string;
  l: string;
  g: 'male' | 'female';
  cls: ClassKey;
  p: string;
  stage: EnquiryStage;
  /** 0 Admission Counsellor, 1 Receptionist, 2 Administrative Officer. */
  own: 0 | 1 | 2;
  src: EnquirySource;
  ch: EnquiryChannel;
  /** Days ago the enquiry came in. */
  ago: number;
  /** Next follow-up in days from today (negative: late). */
  next?: number;
  lost?: string;
  note?: string;
  tag?: string;
  /** Born after the cut-off for the class: below the minimum age. */
  young?: boolean;
}

const ROWS: Row[] = [
  // New (8)
  { f: 'Aarav', l: 'Shah', g: 'male', cls: 'nursery', p: 'Dinesh Shah', stage: 'new', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 0, next: 1, note: 'Asked about the fee and the school bus.' },
  { f: 'Diya', l: 'Mehta', g: 'female', cls: 'nursery', p: 'Hetal Mehta', stage: 'new', own: 1, src: 'Google search', ch: 'Website', ago: 0, next: 1 },
  { f: 'Vihaan', l: 'Joshi', g: 'male', cls: 'jr_kg', p: 'Nilesh Joshi', stage: 'new', own: 0, src: 'Instagram / Facebook', ch: 'Phone', ago: 1, next: 0, note: 'Called after seeing the school page.' },
  { f: 'Anaya', l: 'Desai', g: 'female', cls: '1', p: 'Pooja Desai', stage: 'new', own: 2, src: 'Parent referral', ch: 'Walk-in', ago: 1, next: 0, note: 'Referred by Mrs Parekh, parent of Class 3.' },
  { f: 'Reyansh', l: 'Trivedi', g: 'male', cls: 'nursery', p: 'Kalpesh Trivedi', stage: 'new', own: 0, src: 'Hoarding', ch: 'QR', ago: 3, next: -1, tag: 'hoarding' },
  { f: 'Myra', l: 'Parmar', g: 'female', cls: 'sr_kg', p: 'Bhavna Parmar', stage: 'new', own: 1, src: 'Newspaper ad', ch: 'Phone', ago: 4, next: -2 },
  { f: 'Kabir', l: 'Rana', g: 'male', cls: '2', p: 'Yogesh Rana', stage: 'new', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 2, next: 2 },
  { f: 'Saanvi', l: 'Chauhan', g: 'female', cls: 'nursery', p: 'Rupal Chauhan', stage: 'new', own: 2, src: 'Google search', ch: 'Website', ago: 9, next: -5 },
  // Contacted (10)
  { f: 'Ishaan', l: 'Pandya', g: 'male', cls: 'jr_kg', p: 'Mitesh Pandya', stage: 'contacted', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 6, next: 0 },
  { f: 'Kiara', l: 'Modi', g: 'female', cls: 'nursery', p: 'Falguni Modi', stage: 'contacted', own: 0, src: 'Parent referral', ch: 'Phone', ago: 7, next: 2, note: 'Referred by a Nursery parent.' },
  { f: 'Advait', l: 'Bhatt', g: 'male', cls: '3', p: 'Chirag Bhatt', stage: 'contacted', own: 2, src: 'Newspaper ad', ch: 'Phone', ago: 8, next: 3 },
  { f: 'Navya', l: 'Vyas', g: 'female', cls: '5', p: 'Ashok Vyas', stage: 'contacted', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 10, next: -1, note: 'Family is moving to Bopal in December.' },
  { f: 'Arjun', l: 'Solanki', g: 'male', cls: 'nursery', p: 'Jignesh Solanki', stage: 'contacted', own: 1, src: 'QR at reception', ch: 'QR', ago: 12, next: -4, tag: 'reception' },
  { f: 'Ira', l: 'Gajjar', g: 'female', cls: '1', p: 'Manisha Gajjar', stage: 'contacted', own: 0, src: 'Instagram / Facebook', ch: 'Website', ago: 5, next: 5 },
  { f: 'Rudra', l: 'Dave', g: 'male', cls: 'sr_kg', p: 'Paresh Dave', stage: 'contacted', own: 2, src: 'Walk-in', ch: 'Walk-in', ago: 11, next: 0 },
  { f: 'Tara', l: 'Naik', g: 'female', cls: '9', p: 'Sandip Naik', stage: 'contacted', own: 0, src: 'Google search', ch: 'Website', ago: 14, next: 7, note: 'Wants GSEB, asked about science stream.' },
  { f: 'Yash', l: 'Raval', g: 'male', cls: 'jr_kg', p: 'Tejal Raval', stage: 'contacted', own: 1, src: 'Hoarding', ch: 'Phone', ago: 13, next: -3 },
  { f: 'Mahi', l: 'Thakkar', g: 'female', cls: 'nursery', p: 'Divya Thakkar', stage: 'contacted', own: 0, src: 'Parent referral', ch: 'Walk-in', ago: 9, next: 4 },
  // Visit scheduled (6)
  { f: 'Dhruv', l: 'Amin', g: 'male', cls: 'nursery', p: 'Hardik Amin', stage: 'visit_scheduled', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 8, next: 0 },
  { f: 'Pari', l: 'Kapadia', g: 'female', cls: 'nursery', p: 'Neeta Kapadia', stage: 'visit_scheduled', own: 0, src: 'Google search', ch: 'Website', ago: 9, next: 1 },
  { f: 'Neel', l: 'Barot', g: 'male', cls: 'nursery', p: 'Ketan Barot', stage: 'visit_scheduled', own: 2, src: 'Hoarding', ch: 'QR', ago: 10, next: 2, tag: 'hoarding' },
  { f: 'Zoya', l: 'Qureshi', g: 'female', cls: 'jr_kg', p: 'Imran Qureshi', stage: 'visit_scheduled', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 7, next: 2 },
  { f: 'Om', l: 'Jani', g: 'male', cls: '4', p: 'Rajesh Jani', stage: 'visit_scheduled', own: 1, src: 'Newspaper ad', ch: 'Phone', ago: 6, next: 3 },
  { f: 'Eva', l: 'Macwan', g: 'female', cls: '1', p: 'Selvin Macwan', stage: 'visit_scheduled', own: 0, src: 'Instagram / Facebook', ch: 'Website', ago: 5, next: 1 },
  // Visited (5)
  { f: 'Harsh', l: 'Oza', g: 'male', cls: 'nursery', p: 'Vipul Oza', stage: 'visited', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 15, next: 0 },
  { f: 'Anvi', l: 'Iyer', g: 'female', cls: 'jr_kg', p: 'Lakshmi Iyer', stage: 'visited', own: 2, src: 'Parent referral', ch: 'Phone', ago: 18, next: -1, note: 'Liked the activity room. Wants to know the teacher ratio.' },
  { f: 'Jay', l: 'Upadhyay', g: 'male', cls: 'nursery', p: 'Gopal Upadhyay', stage: 'visited', own: 0, src: 'Google search', ch: 'Website', ago: 14, next: 1 },
  { f: 'Riya', l: 'Zaveri', g: 'female', cls: '6', p: 'Amit Zaveri', stage: 'visited', own: 0, src: 'Newspaper ad', ch: 'Walk-in', ago: 20, next: -6 },
  { f: 'Veer', l: 'Dalal', g: 'male', cls: 'sr_kg', p: 'Chetan Dalal', stage: 'visited', own: 1, src: 'Walk-in', ch: 'Walk-in', ago: 12, next: 3 },
  // Registered (6): the registration half links these to applications
  { f: 'Aditi', l: 'Goswami', g: 'female', cls: 'nursery', p: 'Rakesh Goswami', stage: 'registered', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 25 },
  { f: 'Meet', l: 'Hingu', g: 'male', cls: 'nursery', p: 'Bhavesh Hingu', stage: 'registered', own: 0, src: 'Parent referral', ch: 'Phone', ago: 28 },
  { f: 'Khushi', l: 'Limbachiya', g: 'female', cls: 'jr_kg', p: 'Darshan Limbachiya', stage: 'registered', own: 2, src: 'Google search', ch: 'Website', ago: 30 },
  { f: 'Parth', l: 'Mistry', g: 'male', cls: '1', p: 'Hiren Mistry', stage: 'registered', own: 0, src: 'Hoarding', ch: 'QR', ago: 22, tag: 'hoarding' },
  { f: 'Sia', l: 'Christian', g: 'female', cls: 'nursery', p: 'Mary Christian', stage: 'registered', own: 0, src: 'Newspaper ad', ch: 'Walk-in', ago: 33, young: true },
  { f: 'Rohan', l: 'Chokshi', g: 'male', cls: '5', p: 'Kunal Chokshi', stage: 'registered', own: 2, src: 'Walk-in', ch: 'Walk-in', ago: 27 },
  // Lost (5)
  { f: 'Tanish', l: 'Vora', g: 'male', cls: 'nursery', p: 'Samir Vora', stage: 'lost', own: 0, src: 'Walk-in', ch: 'Walk-in', ago: 31, lost: 'Joined another school' },
  { f: 'Mansi', l: 'Sheth', g: 'female', cls: '2', p: 'Pinal Sheth', stage: 'lost', own: 1, src: 'Newspaper ad', ch: 'Phone', ago: 26, lost: 'Fees are too high' },
  { f: 'Karan', l: 'Lakhani', g: 'male', cls: '7', p: 'Vishal Lakhani', stage: 'lost', own: 0, src: 'Google search', ch: 'Website', ago: 19, lost: 'Too far from home' },
  { f: 'Nisha', l: 'Waghela', g: 'female', cls: 'jr_kg', p: 'Ramesh Waghela', stage: 'lost', own: 2, src: 'Walk-in', ch: 'Walk-in', ago: 23, lost: 'Could not be reached' },
  { f: 'Jiya', l: 'Dalwadi', g: 'female', cls: 'nursery', p: 'Kinjal Dalwadi', stage: 'lost', own: 0, src: 'Instagram / Facebook', ch: 'Website', ago: 21, lost: 'Not interested now' },
];

const CONTACT_NOTES = ['Spoke to the parent. Interested in the coming session.', 'Called and explained the fee structure. Parent will discuss at home.', 'Parent asked about timings and transport. Details shared on WhatsApp.', 'Parent is comparing two schools. Will come to see the campus.'];
const VISITED_NOTES = ['Visit done. Parent met the Principal and saw the classrooms.', 'Visit done. Parent liked the playground and asked for the form.', 'Visit done. Child was comfortable in the Nursery room.'];
const REG_NOTES = ['Registration form filled at the desk and fee received.'];

const pick = <T,>(list: readonly T[], i: number): T => list[i % list.length] as T;

/** First working day on or after `from`. */
function workingFrom(db: MockDb, school: SchoolRecord, from: string, step: 1 | -1): string {
  const st = db.admissionSettings.find((x) => x.schoolId === school.id);
  let d = from;
  for (let i = 0; i < 14; i++) {
    if (!st || visitDayProblem(db, school, st, d) === null) return d;
    d = addDaysIso(d, step);
  }
  return from;
}

export function enquirySeed(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  if (!school) return;
  const people = deskPeople(db, school.id);
  const counsellor = people.find((p) => p.roleKey === 'counsellor');
  const receptionist = people.find((p) => p.roleKey === 'receptionist');
  const officer = people.find((p) => p.roleKey === 'administrative_officer');
  const owners = [counsellor, receptionist, officer].map((p, i) => p ?? people[i % Math.max(1, people.length)]).filter((p): p is DeskPerson => !!p);
  if (owners.length === 0) return;
  const today = istDate(now);
  const ownerOf = (r: Row): DeskPerson => owners[r.own % owners.length] as DeskPerson;

  // the day with a full slot: four visits at 11:00 (the slot limit is 4)
  const fullDay = workingFrom(db, school, addDaysIso(today, 2), 1);
  let visitIndex = 0;

  // oldest first, so the enquiry numbers follow the order they came in
  [...ROWS].sort((a, b) => b.ago - a.ago).forEach((r, i) => {
    const owner = ownerOf(r);
    const createdAt = now - r.ago * DAY - (i % 7) * 3_600_000;
    const createdOn = addDaysIso(today, -r.ago);
    const online = r.ch === 'Website' || r.ch === 'QR';
    const creator = online ? 'Parent (online form)' : owner.name;
    const year = 2027 - defaultMinAge(r.cls) + (r.young ? 1 : 0);
    const month = r.young ? 7 + (i % 5) : 1 + ((i * 5) % 12);
    const dob = i % 9 === 4 ? undefined : `${year}-${String(month).padStart(2, '0')}-${String(1 + ((i * 7) % 27)).padStart(2, '0')}`;
    const open = r.stage !== 'lost' && r.stage !== 'registered';
    const next = open && r.next !== undefined ? addDaysIso(today, r.next) : undefined;
    // the first follow-up promised when the enquiry came in
    const firstNext = open ? addDaysIso(createdOn, 1) : undefined;

    const rec = newEnquiry(db, school, {
      firstName: r.f,
      lastName: r.l,
      gender: r.g,
      ...(dob ? { dob } : {}),
      classKey: r.cls,
      parentName: r.p,
      mobile: `98790${String(10000 + i * 137).padStart(5, '0')}`,
      channel: r.ch,
      source: r.src,
      ...(r.src === 'Parent referral' ? { referredBy: pick(['Mrs Parekh', 'Mr Gandhi', 'Mrs Dixit'], i) } : {}),
      ...(r.note ? { note: r.note } : {}),
      stage: r.stage,
      ownerStaffId: owner.staff.id,
      ...(next ? { nextFollowUp: next } : {}),
      ...(r.lost ? { lostReason: r.lost } : {}),
      ...(online ? { consent: true } : {}),
      ...(r.tag ? { linkTag: r.tag } : {}),
      createdBy: creator,
      createdAt,
      today: createdOn,
    });

    const at = (days: number): number => createdAt + days * DAY;
    rec.followUps.push({ id: id('fu'), at: createdAt, by: creator, note: r.note ?? (online ? 'Enquiry sent from the online form.' : 'Enquiry added.'), ...(firstNext ? { nextFollowUp: firstNext } : {}) });
    const moved = r.stage !== 'new';
    if (moved && r.ago >= 2) {
      rec.followUps.push({ id: id('fu'), at: at(1), by: owner.name, note: pick(CONTACT_NOTES, i), stageTo: 'contacted', nextFollowUp: addDaysIso(createdOn, 3) });
    }

    const host = pick(owners, i + 1);
    if (r.stage === 'visit_scheduled') {
      const useFull = visitIndex < 4;
      const date = useFull ? fullDay : workingFrom(db, school, addDaysIso(today, 3 + visitIndex), 1);
      const slot = useFull ? '11:00' : pick(['10:00', '12:00', '15:00'], visitIndex);
      visitIndex++;
      rec.visits.push({ id: id('vis'), date, slot, hostStaffId: host.staff.id, status: 'booked', bookedBy: owner.name, bookedAt: at(2) });
      rec.followUps.push({ id: id('fu'), at: at(2), by: owner.name, note: `Campus visit booked for ${formatDate(date)} at ${slotLabel(slot)}, host ${host.name}.`, stageTo: 'visit_scheduled', nextFollowUp: next ?? date });
    }
    if (r.stage === 'visited') {
      const date = workingFrom(db, school, addDaysIso(today, -Math.max(1, Math.min(r.ago - 2, 5))), -1);
      rec.visits.push({ id: id('vis'), date, slot: pick(['10:00', '11:00', '15:00'], i), hostStaffId: host.staff.id, status: 'visited', bookedBy: owner.name, bookedAt: at(2) });
      rec.followUps.push({ id: id('fu'), at: at(3), by: owner.name, note: pick(VISITED_NOTES, i), stageTo: 'visited', ...(next ? { nextFollowUp: next } : {}) });
    }
    if (r.stage === 'registered') {
      rec.visits.push({ id: id('vis'), date: workingFrom(db, school, addDaysIso(today, -(r.ago - 3)), -1), slot: '10:00', hostStaffId: host.staff.id, status: 'visited', bookedBy: owner.name, bookedAt: at(2) });
      rec.followUps.push({ id: id('fu'), at: at(5), by: owner.name, note: REG_NOTES[0] as string, stageTo: 'registered' });
    }
    if (r.stage === 'lost') {
      rec.followUps.push({ id: id('fu'), at: at(Math.min(6, r.ago - 1)), by: owner.name, note: `Marked lost: ${r.lost}`, stageTo: 'lost' });
    }
    rec.followUps.sort((a, b) => a.at - b.at);
  });
}
