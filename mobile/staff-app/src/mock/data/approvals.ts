import { daysFromNow, hoursAgo } from '@/mock/data/dates';
import type { ApprovalRequest, ApprovalType, Requester } from '@/redux/api/approvals/types';

/** Requesters are from the demo cast (web/docs/reference/demo-cast.md). */
const P = {
  karan: { name: 'Karan Trivedi', initials: 'KT', role: 'Receptionist' },
  rakesh: { name: 'Rakesh Shah', initials: 'RS', role: 'Accountant' },
  isha: { name: 'Isha Menon', initials: 'IM', role: 'Teacher' },
  dipti: { name: 'Dipti Thakkar', initials: 'DT', role: 'Teacher' },
  meera: { name: 'Meera Joshi', initials: 'MJ', role: 'Librarian' },
  rohan: { name: 'Rohan Patel', initials: 'RP', role: 'Administrative Officer' },
  neha: { name: 'Neha Shah', initials: 'NS', role: 'Admission Counsellor' },
  suresh: { name: 'Suresh Rana', initials: 'SR', role: 'Driver' },
  anjali: { name: 'Anjali Mehta', initials: 'AM', role: 'Coordinator' },
} satisfies Record<string, Requester>;

const item = (
  id: string,
  type: ApprovalType,
  title: string,
  detail: string,
  requester: Requester,
  requestedAt: string,
): ApprovalRequest => ({ id, type, title, detail, requester, requestedAt, status: 'waiting', decidedAt: null, remark: null });

/** 18 waiting: 6 leave, 4 fee concession, 3 marks change, 5 others. */
export const buildApprovals = (): ApprovalRequest[] => [
  item('apr_01', 'leave', 'Leave · 26 to 28 Nov (3 days)', 'Family function in Rajkot. Classes covered by Meera Joshi.', P.karan, hoursAgo(2)),
  item('apr_02', 'fee_concession', '10% concession for Aarav Sharma, 5-A', 'Sibling concession on Term 2 tuition · ₹ 1,840', P.rakesh, daysFromNow(-1, 15, 30)),
  item('apr_03', 'marks_change', 'Maths Unit Test 2 · Class 5-B', 'Change marks of roll 8 from 34 to 38 after re-check.', P.dipti, daysFromNow(-1, 12, 5)),
  item('apr_04', 'leave', 'Leave · 1 Dec (1 day)', 'Medical appointment. Library open with the office assistant.', P.meera, daysFromNow(-1, 10, 40)),
  item('apr_05', 'other', 'Field trip to Science City · Class 5', 'Bus for 76 students and 4 teachers on 12 Dec.', P.anjali, daysFromNow(-1, 9, 20)),
  item('apr_06', 'leave', 'Half day · 25 Nov afternoon', 'Bank work for the school account.', P.rohan, daysFromNow(-2, 16, 0)),
  item('apr_07', 'fee_concession', 'Staff ward concession · Class 2-B', '50% on Term 2 tuition for a staff child · ₹ 8,600', P.rakesh, daysFromNow(-2, 14, 10)),
  item('apr_08', 'other', 'Purchase · 40 library books', 'Vendor quote ₹ 18,450 for new Gujarati and English titles.', P.meera, daysFromNow(-2, 11, 45)),
  item('apr_09', 'leave', 'Leave · 2 to 3 Dec (2 days)', 'Wedding in the family. Route 3 covered by the relief driver.', P.suresh, daysFromNow(-2, 9, 5)),
  item('apr_10', 'marks_change', 'English Unit Test 2 · Class 5-A', 'Totalling mistake for roll 21: 41 should be 44.', P.isha, daysFromNow(-3, 15, 20)),
  item('apr_11', 'other', 'Admission after the deadline · Class 1', 'Family moved from Surat. Seat available in 1-C.', P.neha, daysFromNow(-3, 12, 0)),
  item('apr_12', 'fee_concession', 'Late fee waiver · Class 8-A', 'Parent was in hospital. Late fee ₹ 500.', P.rakesh, daysFromNow(-3, 10, 15)),
  item('apr_13', 'leave', 'Leave · 5 Dec (1 day)', 'Personal work. Periods swapped within the Maths department.', P.dipti, daysFromNow(-4, 13, 30)),
  item('apr_14', 'other', 'Annual Day stage booking', 'Advance of ₹ 25,000 for sound and lights on 19 Dec.', P.anjali, daysFromNow(-4, 11, 0)),
  item('apr_15', 'marks_change', 'Science practical marks · Class 9-B', 'Two students absent on the practical day; retest done.', P.anjali, daysFromNow(-4, 9, 50)),
  item('apr_16', 'leave', 'Leave · 8 Dec (1 day)', 'Admission fair at the Thaltej branch.', P.neha, daysFromNow(-5, 16, 40)),
  item('apr_17', 'fee_concession', 'Merit concession · Class 10-A', 'District rank holder, 25% on Term 2 · ₹ 6,200', P.rakesh, daysFromNow(-5, 12, 25)),
  item('apr_18', 'other', 'New gate pass format', 'Add a photo and QR code to the visitor pass.', P.karan, daysFromNow(-6, 10, 0)),
];
