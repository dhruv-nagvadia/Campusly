import { teachersOf } from './attendanceService';
import type { DivisionRecord, GuardianRecord, MockDb, PersonRecord, StudentRecord } from './db';
import { sendMessage } from './services';

/**
 * Who gets a message about attendance (13c): the guardians of a child, the class teacher, the Principal. Shared by the leave, follow-up
 * and alert services so none of them imports another.
 */

export const guardiansOf = (db: MockDb, st: StudentRecord): GuardianRecord[] => db.guardians.filter((g) => g.familyId === st.familyId);

/** The person is a guardian of the child: the same mobile as one of the family's guardians (R25). */
export function isGuardianOf(db: MockDb, person: PersonRecord, st: StudentRecord): boolean {
  return person.mobile !== '' && guardiansOf(db, st).some((g) => g.mobile === person.mobile);
}

export const principalPersonOf = (db: MockDb, schoolId: string): PersonRecord | undefined => {
  const a = db.assignments.find((x) => x.roleKey === 'principal' && x.schoolId === schoolId);
  return a ? db.people.find((p) => p.id === a.personId) : undefined;
};

/** A short message to a staff member: it lands in the outbox like the other demo messages. */
export function tellStaff(person: PersonRecord | undefined, text: string): void {
  if (person && person.mobile) sendMessage('sms', person.mobile, text);
}

/** The class teacher of a division on a date (the co-class teacher when there is none). */
export function classTeacherPerson(db: MockDb, division: DivisionRecord, date: string): PersonRecord | undefined {
  const t = teachersOf(db, division, date);
  const staff = t.cls ?? t.co[0];
  return staff ? db.people.find((p) => p.id === staff.personId) : undefined;
}
