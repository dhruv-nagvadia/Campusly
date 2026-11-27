import type { CircularKind } from '@/api/dto/communication';
import { FORM_MSG } from '@/domain/communicationForms';
import { canSeeCircular, isLeaderInScope, isOffice, TRUSTEE_READ, type CirAccess } from './circularAccess';
import type { CircularRecord, MockDb } from './db';

/**
 * Who may do what with polls and consent forms (Flow 14a-2, R2, R27, R28, section 20): hidden or disabled with a reason, never silent.
 * Seeing a form follows `canSeeCircular` (the sender, the office, a leader in scope, trustees read).
 */

/** Why the person may not send this kind, or null (R2). A teacher sends circulars only. */
export function kindReason(a: CirAccess, kind: CircularKind): string | null {
  if (kind === 'circular') return null;
  if (a.kind === 'trust') return TRUSTEE_READ;
  if (isOffice(a)) return null;
  if (kind === 'consent' && isLeaderInScope(a)) return null;
  return kind === 'poll' ? FORM_MSG.kindNotAllowedPoll : FORM_MSG.kindNotAllowedConsent;
}

/** The kinds this caller may send, for the composer. */
export const kindsOf = (a: CirAccess): CircularKind[] => (['circular', 'poll', 'consent'] as const).filter((k) => kindReason(a, k) === null);

/** Close early: the sender, the office and a leader who can see the form. */
export const canCloseForm = (db: MockDb, a: CirAccess, c: CircularRecord): boolean => a.kind === 'school' && canSeeCircular(db, a, c);

/** Record a paper consent: the Administrative Officer, Principal, Vice Principal and the sender. */
export const canRecordPaperRole = (a: CirAccess, c: CircularRecord): boolean => a.kind === 'school' && (isOffice(a) || c.senderPersonId === a.personId);
