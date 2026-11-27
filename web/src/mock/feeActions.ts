import { requestNo } from '@/domain/approvals';
import { frcCheck, frcBlockMessage, isEditable } from '@/domain/fees';
import { CLASS_LABELS } from '@/domain/school';
import { HttpError, badRequest } from './http';
import type { ApprovalRequestRecord, FeeStructureRecord, MockDb, PersonRecord } from './db';
import { raiseRequest, registerAction } from './approvalService';
import { billStructure, ensureBilled, recalcConcessions, recalcFamily, recalcOrg, structureTotals } from './feeService';
import { logEvent, sendMessage } from './services';

/**
 * What an approval does to the record behind it (flow 11). Registered with the approvals engine, so every approver path (inbox,
 * request detail, structure page, API) applies the change the same way, once.
 */

const personOf = (db: MockDb, id: string): PersonRecord | undefined => db.people.find((p) => p.id === id);

function tell(db: MockDb, personId: string | undefined, text: string): void {
  const p = personId ? personOf(db, personId) : undefined;
  if (p?.mobile) sendMessage('sms', p.mobile, text);
}

/** People in a school who hold a role (to tell them). */
function holders(db: MockDb, schoolId: string, roleKey: string): string[] {
  return db.assignments.filter((a) => a.schoolId === schoolId && a.roleKey === roleKey).map((a) => a.personId);
}

export const classListOf = (db: MockDb, classIds: readonly string[]): string => {
  const keys = db.classes.filter((c) => classIds.includes(c.id)).map((c) => CLASS_LABELS[c.key]);
  return keys.length ? keys.join(', ') : 'No classes';
};

/* ---------- structures ---------- */

export function structureTitle(db: MockDb, s: FeeStructureRecord, step: 'review' | 'approve'): string {
  const year = db.academicYears.find((y) => y.id === s.yearId)?.name ?? '';
  const word = s.version > 1 ? 'revision' : 'structure';
  return `${step === 'review' ? 'Review' : 'Approve'} fee ${word}: ${s.name} · ${year}`;
}

/** Why a structure cannot be submitted, or null. */
export function submitProblem(db: MockDb, s: FeeStructureRecord): string | null {
  if (!isEditable(s.status)) return 'Only a Draft or Returned structure can be submitted.';
  const { compulsory } = structureTotals(db, s);
  if (compulsory <= 0) return 'Add an amount for at least one compulsory head';
  const frc = frcCheck(s.frcApplies, compulsory, s.frcAmount);
  if (!frc.ok) return 'Above the FRC-approved fee. Get FRC approval first.';
  return null;
}

/** Moves a Draft or Returned structure into review and raises its first request. */
export function submitStructure(db: MockDb, s: FeeStructureRecord, maker: PersonRecord, now: number, today: string): ApprovalRequestRecord {
  const problem = submitProblem(db, s);
  if (problem) throw badRequest('CANNOT_SUBMIT', problem);
  const principal = db.assignments.some((a) => a.personId === maker.id && a.roleKey === 'principal' && a.schoolId === s.schoolId);
  const step = principal ? 'approve' : 'review';
  const { compulsory } = structureTotals(db, s);
  const req = raiseRequest(
    db,
    {
      orgId: s.orgId,
      action: s.version > 1 ? 'structure_revision' : 'fee_structure',
      schoolId: s.schoolId,
      recordKind: 'structure',
      recordId: s.id,
      amount: compulsory,
      title: structureTitle(db, s, step),
      detail: s.revisionReason ?? `${s.name}: ${classListOf(db, s.classIds)}.`,
      maker,
      role: principal ? 'trustee' : 'principal',
      payload: { step },
    },
    now,
    today,
  );
  s.status = principal ? 'Trustee approval' : 'Principal review';
  s.requestId = req.id;
  delete s.returnNote;
  s.history.push({ at: now, by: maker.name, text: principal ? 'Submitted for approval (the Principal prepared it, so it goes to a Trustee)' : 'Submitted for review' });
  s.updatedAt = now;
  logEvent('fee_structure_submitted', `${s.name} (${requestNo(req.seq)})`, maker.id);
  return req;
}

function structureOfRequest(db: MockDb, req: ApprovalRequestRecord): FeeStructureRecord {
  const s = db.feeStructures.find((x) => x.id === req.recordId);
  if (!s) throw new HttpError(409, 'CANNOT_APPLY', 'This fee structure no longer exists. Reject the request.');
  return s;
}

const lastNote = (req: ApprovalRequestRecord): string => [...req.history].reverse().find((h) => h.note)?.note ?? '';

registerAction('fee_structure', {
  apply: applyStructure,
  closed: closeStructure,
});
registerAction('structure_revision', {
  apply: applyStructure,
  closed: closeStructure,
});

function applyStructure(db: MockDb, req: ApprovalRequestRecord, now: number, actor: PersonRecord): void {
  const s = structureOfRequest(db, req);
  const open = s.status === 'Principal review' || s.status === 'Trustee approval';
  if (!open) throw new HttpError(409, 'CANNOT_APPLY', 'This structure is not waiting for a decision any more. Reject the request.');
  if (req.payload?.step === 'review') {
    s.status = 'Trustee approval';
    s.history.push({ at: now, by: actor.name, text: 'Reviewed by Principal; sent to Trustee' });
    const maker = personOf(db, req.makerId);
    if (!maker) throw new HttpError(409, 'CANNOT_APPLY', 'The person who prepared this is no longer here. Reject the request.');
    const next = raiseRequest(
      db,
      {
        orgId: s.orgId,
        action: req.action,
        schoolId: s.schoolId,
        recordKind: 'structure',
        recordId: s.id,
        amount: req.amount,
        title: structureTitle(db, s, 'approve'),
        detail: req.detail,
        maker,
        role: 'trustee',
        payload: { step: 'approve' },
        except: req.id,
      },
      now,
      new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10),
    );
    s.requestId = next.id;
    s.updatedAt = now;
    tell(db, req.makerId, `${requestNo(req.seq)}: ${s.name} was reviewed and sent to the Trustee.`);
    return;
  }
  // the Trustee's approval locks the structure and starts billing
  const frc = frcCheck(s.frcApplies, structureTotals(db, s).compulsory, s.frcAmount);
  if (!frc.ok) throw new HttpError(409, 'CANNOT_APPLY', `${frcBlockMessage(frc.over)} Reject the request.`);
  const taken = db.feeStructures.find((x) => x.id !== s.id && x.yearId === s.yearId && x.status === 'Approved' && x.seriesId !== s.seriesId && x.classIds.some((c) => s.classIds.includes(c)));
  if (taken) throw new HttpError(409, 'CANNOT_APPLY', `${taken.name} already covers one of these classes this year. Reject the request.`);
  s.status = 'Approved';
  s.approvedAt = now;
  s.history.push({ at: now, by: actor.name, text: 'Approved by Trustee; locked for the year' });
  const old = db.feeStructures.find((x) => x.id !== s.id && x.seriesId === s.seriesId && x.status === 'Approved');
  if (old) {
    old.status = 'Superseded';
    old.history.push({ at: now, by: actor.name, text: `Superseded by version ${s.version}` });
  }
  const billed = billStructure(db, s, now, s.effectiveFrom ?? 1);
  s.updatedAt = now;
  logEvent('fee_structure_approved', `${s.name} version ${s.version}: ${billed.students} students billed`, undefined);
  tell(db, req.makerId, `${requestNo(req.seq)}: ${s.name} is approved and locked for the year.`);
  for (const pid of holders(db, s.schoolId, 'principal')) tell(db, pid, `${s.name} is approved and locked for the year.`);
}

function closeStructure(db: MockDb, req: ApprovalRequestRecord, kind: 'Rejected' | 'Withdrawn', now: number, actor: PersonRecord): void {
  const s = db.feeStructures.find((x) => x.id === req.recordId);
  if (!s || !(s.status === 'Principal review' || s.status === 'Trustee approval')) return;
  const note = lastNote(req);
  if (kind === 'Withdrawn') {
    s.status = 'Draft';
    s.history.push({ at: now, by: req.makerName, text: `Withdrawn: ${note}` });
  } else {
    s.status = 'Returned';
    s.returnNote = note;
    s.history.push({ at: now, by: actor.name, text: `Returned: ${note}` });
  }
  delete s.requestId;
  s.updatedAt = now;
}

/* ---------- concessions ---------- */

registerAction('concession', {
  apply(db, req, now) {
    const c = db.concessions.find((x) => x.id === req.recordId);
    if (!c) throw new HttpError(409, 'CANNOT_APPLY', 'This concession no longer exists. Reject the request.');
    if (c.status !== 'Pending') throw new HttpError(409, 'CANNOT_APPLY', 'This concession is not waiting any more. Reject the request.');
    const en = db.enrolments.find((e) => e.studentId === c.studentId && e.yearId === c.yearId && (e.status === 'active' || e.status === 'detained'));
    if (!en) throw new HttpError(409, 'CANNOT_APPLY', 'This student is no longer enrolled. Reject the request.');
    c.status = 'Approved';
    c.decidedAt = now;
    ensureBilled(db, c.studentId, c.yearId, now);
    recalcConcessions(db, c.studentId, c.yearId);
    logEvent('concession_approved', `${requestNo(req.seq)} ${c.type} for ${c.studentId}`, undefined);
    tell(db, req.makerId, `${requestNo(req.seq)}: the concession was approved and applied to the student's dues.`);
  },
  closed(db, req, kind, now) {
    const c = db.concessions.find((x) => x.id === req.recordId);
    if (!c || c.status !== 'Pending') return;
    if (kind === 'Withdrawn') {
      db.concessions.splice(db.concessions.indexOf(c), 1);
      return;
    }
    c.status = 'Rejected';
    c.decidedAt = now;
  },
});

registerAction('concession_end', {
  apply(db, req, now) {
    const c = db.concessions.find((x) => x.id === req.recordId);
    if (!c || c.status !== 'Approved') throw new HttpError(409, 'CANNOT_APPLY', 'This concession has already ended. Reject the request.');
    const from = Number(req.payload?.fromInstalment ?? 1);
    c.status = 'Ended';
    c.endedAt = now;
    c.endedFrom = from;
    c.endedReason = String(req.payload?.reason ?? '');
    recalcConcessions(db, c.studentId, c.yearId);
    logEvent('concession_ended', `${requestNo(req.seq)} from instalment ${from}`, undefined);
    tell(db, req.makerId, `${requestNo(req.seq)}: the concession was ended from instalment ${from}.`);
  },
});

registerAction('concession_rule', {
  apply(db, req) {
    const rule = db.concessionRules.find((r) => r.id === req.recordId);
    if (!rule) throw new HttpError(409, 'CANNOT_APPLY', 'This rule no longer exists. Reject the request.');
    const p = req.payload ?? {};
    if (typeof p.enabled === 'boolean') rule.enabled = p.enabled;
    if (typeof p.percent === 'number') rule.percent = p.percent;
    if (Array.isArray(p.headIds)) rule.headIds = p.headIds.map(String);
    rule.updatedBy = req.makerName;
    rule.updatedAt = req.createdAt;
    recalcOrg(db, rule.orgId);
    logEvent('concession_rule_changed', `${rule.type}: ${requestNo(req.seq)}`, undefined);
  },
});

/* ---------- opening dues ---------- */

registerAction('opening_reversal', {
  apply(db, req) {
    const batch = db.openingBatches.find((b) => b.id === req.recordId);
    if (!batch || batch.status !== 'Imported') throw new HttpError(409, 'CANNOT_APPLY', 'This import was already reversed. Reject the request.');
    const keep: typeof db.feeItems = [];
    let removed = 0;
    for (const i of db.feeItems) {
      if (i.batchId === batch.id && i.paid === 0) removed++;
      else keep.push(i);
    }
    db.feeItems.splice(0, db.feeItems.length, ...keep);
    batch.status = 'Reversed';
    logEvent('opening_dues_reversed', `${batch.fileName}: ${removed} items removed`, undefined);
  },
});

/** Recalculates a family when a child is added, moves class or leaves (the sibling rule). */
export function onFamilyChange(db: MockDb, familyId: string, yearId: string): void {
  recalcFamily(db, familyId, yearId);
}
