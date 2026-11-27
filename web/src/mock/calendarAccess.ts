import { CAL_MSG } from '@/domain/calendar';
import type { AssignmentRecord, MockDb, PersonRecord } from './db';

/**
 * Who may do what on the school calendar (Flow 14a-3, CR16, CD11). Read: every school staff role and the Trustees of the Trust. Write: the
 * Principal, Vice Principal and Administrative Officer. Parents and students never reach the staff calendar.
 */

export interface CalCaller {
  kind: 'trust' | 'school';
  assignment: AssignmentRecord;
  person: PersonRecord;
  db: MockDb;
  today: string;
}

export interface CalAccess {
  kind: 'trust' | 'school';
  role: string;
  personId: string;
  personName: string;
  read: boolean;
  write: boolean;
}

export const WRITE_ROLES = ['principal', 'vice_principal', 'administrative_officer'] as const;

export function calendarAccess(c: CalCaller): CalAccess {
  const role = c.kind === 'trust' ? '' : c.assignment.roleKey;
  return { kind: c.kind, role, personId: c.person.id, personName: c.person.name, read: true, write: c.kind === 'school' && (WRITE_ROLES as readonly string[]).includes(role) };
}

/** Why the caller cannot change the calendar at all, or null. */
export const roleReason = (a: CalAccess): string | null => (a.write ? null : a.kind === 'trust' ? CAL_MSG.readOnlyTrustee : CAL_MSG.readOnlyRole);
