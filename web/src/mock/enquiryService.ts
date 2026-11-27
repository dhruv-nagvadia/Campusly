import type { OwnerOptionDto } from '@/api/dto/enquiries';
import { isWorkingDate, weekDayName } from '@/domain/academic';
import { type EnquiryStage } from '@/domain/admissions';
import { isClosedEnquiryStage, overdueDays } from '@/domain/enquiries';
import { ROLE_LABELS, type RoleKey } from '@/domain/roles';
import { formatDate } from '@/lib/format';
import type { AdmissionSettingsRecord, EnquiryRecord, MockDb, SchoolRecord, StaffRecord } from './db';
import { logEvent } from './services';
import type { Caller } from './handlers/schools';

/**
 * Flow 10 (C): what the enquiry, follow-up, visit and public-form handlers share.
 * Access and settings are in admissionService.ts (shared with the registration half).
 */

/** The site address used in links sent to parents (the mock has one fixed address, like the invite links). */
export const ADMISSION_BASE_URL = 'https://app.campusly.example';

/** Roles that can own an enquiry or host a campus visit. */
export const DESK_ROLE_KEYS: readonly RoleKey[] = ['counsellor', 'receptionist', 'administrative_officer'];

export interface DeskPerson {
  staff: StaffRecord;
  personId: string;
  name: string;
  mobile: string;
  roleKey: RoleKey;
}

/** Staff of the school who work the admission desk (Counsellor, Receptionist, Administrative Officer) and have not left. */
export function deskPeople(db: MockDb, schoolId: string): DeskPerson[] {
  const out: DeskPerson[] = [];
  for (const st of db.staff) {
    if (st.schoolId !== schoolId || st.status === 'left') continue;
    const asg = db.assignments.find((a) => a.id === st.assignmentId);
    const person = db.people.find((p) => p.id === st.personId);
    if (!asg || !person || !DESK_ROLE_KEYS.includes(asg.roleKey)) continue;
    out.push({ staff: st, personId: person.id, name: person.name, mobile: person.mobile, roleKey: asg.roleKey });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export const ownerOptions = (db: MockDb, schoolId: string): OwnerOptionDto[] => deskPeople(db, schoolId).map((p) => ({ staffId: p.staff.id, name: p.name, roleLabel: ROLE_LABELS[p.roleKey] }));

/** Staff who can host a visit: the desk people and the Principal. */
export function hostOptions(db: MockDb, schoolId: string): OwnerOptionDto[] {
  const out = ownerOptions(db, schoolId);
  for (const st of db.staff) {
    if (st.schoolId !== schoolId || st.status === 'left') continue;
    const asg = db.assignments.find((a) => a.id === st.assignmentId);
    const person = db.people.find((p) => p.id === st.personId);
    if (asg?.roleKey === 'principal' && person) out.push({ staffId: st.id, name: person.name, roleLabel: ROLE_LABELS.principal });
  }
  return out;
}

export const staffName = (db: MockDb, staffId: string): string => {
  const st = db.staff.find((x) => x.id === staffId);
  return db.people.find((p) => p.id === st?.personId)?.name ?? 'Former staff';
};

/** The staff record of the person asking, in this school. */
export const selfStaff = (c: Caller, s: SchoolRecord): StaffRecord | undefined => c.db.staff.find((x) => x.schoolId === s.id && x.personId === c.person.id && x.status !== 'left');

/** The owner of a public or unassigned enquiry: the first active Admission Counsellor, else an Administrative Officer, else the first desk person. */
export function defaultOwner(db: MockDb, schoolId: string): DeskPerson | undefined {
  const people = deskPeople(db, schoolId);
  return people.find((p) => p.roleKey === 'counsellor') ?? people.find((p) => p.roleKey === 'administrative_officer') ?? people[0];
}

export const childNameOf = (e: Pick<EnquiryRecord, 'firstName' | 'lastName'>): string => `${e.firstName} ${e.lastName}`.trim();
export const isOpenEnquiry = (e: Pick<EnquiryRecord, 'stage'>): boolean => !isClosedEnquiryStage(e.stage);

const norm = (v: string): string => v.trim().toLowerCase();

/** An open enquiry for the same child: same first name and same mobile (FR-14-13). */
export function duplicateEnquiry(db: MockDb, schoolId: string, firstName: string, mobile: string, exceptId?: string): EnquiryRecord | undefined {
  return db.enquiries.find((e) => e.schoolId === schoolId && e.id !== exceptId && e.mobile === mobile && norm(e.firstName) === norm(firstName) && isOpenEnquiry(e));
}

/* ---------- campus visits ---------- */

/** Why a day cannot be used for a campus visit, or null when it is a working day. Uses the calendar of the year the school admits for, else the weekly days of the school. */
export function visitDayProblem(db: MockDb, school: SchoolRecord, settings: AdmissionSettingsRecord, date: string): string | null {
  const years = db.academicYears.filter((y) => y.schoolId === school.id);
  const calendar = years.find((y) => y.id === settings.yearId) ?? years.find((y) => y.status === 'current');
  const holiday = db.holidays.find((h) => years.some((y) => y.id === h.yearId) && h.date === date);
  if (holiday) return `${formatDate(date)} is a holiday (${holiday.name}). Choose a working day.`;
  const working = calendar ? isWorkingDate(date, calendar.workingDays, calendar.saturdayRule) : school.workingDays.includes(weekDayName(date));
  return working ? null : `${formatDate(date)} is not a working day. Choose a working day.`;
}

/** Visits booked or done in a slot of a day (cancelled and no-show ones do not hold a place). */
export function slotBooked(db: MockDb, schoolId: string, date: string, slot: string): number {
  let n = 0;
  for (const e of db.enquiries) {
    if (e.schoolId !== schoolId) continue;
    for (const v of e.visits) if (v.date === date && v.slot === slot && (v.status === 'booked' || v.status === 'visited')) n++;
  }
  return n;
}

/* ---------- follow-up escalation ---------- */

/** Open enquiries of a school whose follow-up is more than `escalationDays` late. */
export function escalatedEnquiries(db: MockDb, schoolId: string, escalationDays: number, today: string): EnquiryRecord[] {
  return db.enquiries.filter((e) => e.schoolId === schoolId && isOpenEnquiry(e) && overdueDays(e.nextFollowUp, today) > escalationDays);
}

/**
 * The daily notice to the Administrative Officer and the Principal about follow-ups late more than the escalation days.
 * One security event per school per day (staff notifications have no inbox yet, decision D8).
 */
export function reportEscalations(db: MockDb, school: SchoolRecord, settings: AdmissionSettingsRecord, today: string): void {
  const late = escalatedEnquiries(db, school.id, settings.escalationDays, today);
  if (late.length === 0) return;
  const key = `${today} ${school.name}`;
  if (db.events.some((e) => e.type === 'enquiry_followups_escalated' && e.detail.startsWith(key))) return;
  logEvent('enquiry_followups_escalated', `${key}: ${late.length} ${late.length === 1 ? 'follow-up is' : 'follow-ups are'} late by more than ${settings.escalationDays} days. Notice to the Administrative Officer and the Principal.`);
}

/** Order of the stages as columns on the board. */
export const STAGE_ORDER: readonly EnquiryStage[] = ['new', 'contacted', 'visit_scheduled', 'visited', 'registered', 'lost'];
