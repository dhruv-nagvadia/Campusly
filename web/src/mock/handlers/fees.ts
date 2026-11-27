import type { FeeAccountDto, FeeHeadDto, FeeHeadsDto } from '@/api/dto/fees';
import { maskAccountNo, suggestHeadCode, type HeadBilling } from '@/domain/fees';
import { feeAccountSchema, feeHeadSchema } from '@/lib/validationFees';
import { id } from '@/lib/ids';
import { badRequest, forbidden, notFound } from '../http';
import type { FeeAccountRecord, FeeHeadRecord, MockDb } from '../db';
import { ensureFeeDefaults } from '../feeService';
import { feeAccess, NO_FEE_SETUP } from '../feeAccess';
import { route } from '../server';
import { logEvent } from '../services';
import { fieldError } from './schools';
import { validate } from './auth';
import { caller, type Caller } from './schools';

/**
 * Flow 11 (7 to 9): fee heads and receiving accounts of a Trust.
 * A head or account that has been used is never deleted, only made inactive (BR-17-08, BR-17-09).
 */

const usedIn = (db: MockDb, headId: string): number => db.feeStructures.filter((s) => s.amounts.some((a) => a.headId === headId)).length;
const accountUsed = (a: FeeAccountRecord): boolean => a.lastNo > 0;

function accountDto(a: FeeAccountRecord, owner: boolean): FeeAccountDto {
  return {
    id: a.id,
    holder: a.holder,
    shortName: a.shortName,
    bank: a.bank,
    accountNo: owner ? a.accountNo : maskAccountNo(a.accountNo),
    ifsc: a.ifsc,
    pan: a.pan,
    prefix: a.prefix,
    main: a.main,
    lastNo: a.lastNo,
    active: a.active,
    used: accountUsed(a),
  };
}

const accountName = (db: MockDb, accountId: string): string => {
  const a = db.feeAccounts.find((x) => x.id === accountId);
  return a ? a.shortName || a.holder : '';
};

function headDto(db: MockDb, h: FeeHeadRecord): FeeHeadDto {
  return {
    id: h.id,
    code: h.code,
    name: h.name,
    type: h.type,
    billing: h.billing,
    accountId: h.accountId,
    accountName: accountName(db, h.accountId),
    refundable: h.refundable,
    active: h.active,
    system: h.system,
    usedIn: usedIn(db, h.id),
  };
}

function listFor(c: Caller): FeeHeadsDto {
  const acc = feeAccess(c);
  if (!acc.view) throw forbidden('NOT_ALLOWED', 'Your role cannot open fee heads.');
  ensureFeeDefaults(c.db, c.org.id, c.ctx.now);
  const orgId = c.org.id;
  return {
    heads: c.db.feeHeads
      .filter((h) => h.orgId === orgId)
      .sort((a, b) => Number(a.system) - Number(b.system) || a.name.localeCompare(b.name))
      .map((h) => headDto(c.db, h)),
    accounts: c.db.feeAccounts
      .filter((a) => a.orgId === orgId)
      .sort((a, b) => Number(b.main) - Number(a.main) || a.shortName.localeCompare(b.shortName))
      .map((a) => accountDto(a, acc.owner)),
    can: { editHeads: acc.setup, editAccounts: acc.owner },
    reason: acc.setup ? null : NO_FEE_SETUP,
  };
}

function needSetup(c: Caller): void {
  if (!feeAccess(c).setup) throw forbidden(c.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', NO_FEE_SETUP);
}

const nameTaken = (db: MockDb, orgId: string, name: string, exceptId?: string): boolean =>
  db.feeHeads.some((h) => h.orgId === orgId && h.id !== exceptId && h.name.trim().toLowerCase() === name.trim().toLowerCase());

route('GET', '/fees/heads', (ctx) => listFor(caller(ctx)));

route('POST', '/fees/heads', (ctx) => {
  const c = caller(ctx);
  needSetup(c);
  ensureFeeDefaults(c.db, c.org.id, ctx.now);
  const body = validate(feeHeadSchema, ctx.body);
  if (nameTaken(c.db, c.org.id, body.name)) throw fieldError('name', 'A head with this name exists', 'DUPLICATE_NAME');
  const account = c.db.feeAccounts.find((a) => a.id === body.accountId && a.orgId === c.org.id && a.active);
  if (!account) throw fieldError('accountId', 'Pick the account this fee is paid into.');
  const head: FeeHeadRecord = {
    id: id('fhd'),
    orgId: c.org.id,
    name: body.name,
    code: body.code || suggestHeadCode(body.name),
    type: body.type,
    billing: body.billing as HeadBilling,
    accountId: account.id,
    refundable: body.type === 'One-time' ? body.refundable : false,
    active: true,
    system: false,
    createdBy: c.person.name,
    createdAt: ctx.now,
  };
  c.db.feeHeads.push(head);
  logEvent('fee_head_created', `${head.name} (${head.type}) by ${c.person.name}`, c.person.id);
  return headDto(c.db, head);
});

function findHead(c: Caller, hid: string | undefined): FeeHeadRecord {
  const h = c.db.feeHeads.find((x) => x.id === hid && x.orgId === c.org.id);
  if (!h) throw notFound('This fee head was not found.');
  return h;
}

route('PATCH', '/fees/heads/:hid', (ctx) => {
  const c = caller(ctx);
  needSetup(c);
  const head = findHead(c, ctx.params.hid);
  if (head.system) throw forbidden('SYSTEM_HEAD', 'System fee heads cannot be changed.');
  const body = validate(feeHeadSchema, ctx.body);
  const used = usedIn(c.db, head.id);
  if (used > 0 && body.type !== head.type) throw fieldError('type', `Used in ${used} structure${used === 1 ? '' : 's'}, so the type is fixed.`, 'HEAD_USED');
  if (used > 0 && body.billing !== head.billing) throw fieldError('billing', `Used in ${used} structure${used === 1 ? '' : 's'}, so the billing is fixed.`, 'HEAD_USED');
  if (nameTaken(c.db, c.org.id, body.name, head.id)) throw fieldError('name', 'A head with this name exists', 'DUPLICATE_NAME');
  const account = c.db.feeAccounts.find((a) => a.id === body.accountId && a.orgId === c.org.id && (a.active || a.id === head.accountId));
  if (!account) throw fieldError('accountId', 'Pick the account this fee is paid into.');
  head.name = body.name;
  head.code = body.code || suggestHeadCode(body.name);
  head.type = body.type;
  head.billing = body.billing as HeadBilling;
  head.accountId = account.id;
  head.refundable = body.type === 'One-time' ? body.refundable : false;
  logEvent('fee_head_changed', `${head.name} by ${c.person.name}`, c.person.id);
  return headDto(c.db, head);
});

route('POST', '/fees/heads/:hid/status', (ctx) => {
  const c = caller(ctx);
  needSetup(c);
  const head = findHead(c, ctx.params.hid);
  if (head.system) throw forbidden('SYSTEM_HEAD', 'System fee heads cannot be changed.');
  const active = (ctx.body as { active?: unknown }).active;
  if (typeof active !== 'boolean') throw badRequest('VALIDATION_ERROR', 'Say whether the head is active.');
  head.active = active;
  logEvent(active ? 'fee_head_activated' : 'fee_head_deactivated', `${head.name} by ${c.person.name}`, c.person.id);
  return headDto(c.db, head);
});

/* ---------- receiving accounts (Owner) ---------- */

function needOwner(c: Caller): void {
  if (!feeAccess(c).owner) throw forbidden(c.kind === 'trust' ? 'READ_ONLY' : 'OWNER_ONLY', 'Only an Owner can add or change receiving accounts.');
}

const prefixTaken = (db: MockDb, orgId: string, prefix: string, exceptId?: string): boolean =>
  !!prefix && db.feeAccounts.some((a) => a.orgId === orgId && a.id !== exceptId && a.prefix.toUpperCase() === prefix.toUpperCase());

route('POST', '/fees/accounts', (ctx) => {
  const c = caller(ctx);
  needOwner(c);
  ensureFeeDefaults(c.db, c.org.id, ctx.now);
  const body = validate(feeAccountSchema, ctx.body);
  const prefix = (body.prefix ?? '').trim();
  if (!prefix) throw fieldError('prefix', 'Enter the receipt prefix');
  if (prefixTaken(c.db, c.org.id, prefix)) throw fieldError('prefix', 'This prefix is already used by another account', 'DUPLICATE_PREFIX');
  const rec: FeeAccountRecord = {
    id: id('fac'),
    orgId: c.org.id,
    holder: body.holder,
    shortName: (body.shortName ?? '').trim() || body.holder.slice(0, 20),
    bank: body.bank,
    accountNo: body.accountNo,
    ifsc: body.ifsc,
    pan: body.pan,
    prefix,
    main: false,
    lastNo: 0,
    active: true,
    createdBy: c.person.name,
    createdAt: ctx.now,
  };
  c.db.feeAccounts.push(rec);
  logEvent('fee_account_created', `${rec.shortName} (${rec.prefix}) by ${c.person.name}`, c.person.id);
  return accountDto(rec, true);
});

route('PATCH', '/fees/accounts/:aid', (ctx) => {
  const c = caller(ctx);
  needOwner(c);
  const rec = c.db.feeAccounts.find((a) => a.id === ctx.params.aid && a.orgId === c.org.id);
  if (!rec) throw notFound('This account was not found.');
  const body = validate(feeAccountSchema, ctx.body);
  const prefix = rec.main ? '' : (body.prefix ?? '').trim();
  if (!rec.main && !prefix) throw fieldError('prefix', 'Enter the receipt prefix');
  if (!rec.main && prefix !== rec.prefix) {
    if (accountUsed(rec)) throw fieldError('prefix', 'Receipts already use this series.', 'PREFIX_USED');
    if (prefixTaken(c.db, c.org.id, prefix, rec.id)) throw fieldError('prefix', 'This prefix is already used by another account', 'DUPLICATE_PREFIX');
  }
  if (rec.main && body.active === false) throw badRequest('MAIN_ACCOUNT', 'The main account cannot be made inactive.');
  rec.holder = body.holder;
  rec.shortName = (body.shortName ?? '').trim() || body.holder.slice(0, 20);
  rec.bank = body.bank;
  rec.accountNo = body.accountNo;
  rec.ifsc = body.ifsc;
  rec.pan = body.pan;
  rec.prefix = prefix;
  if (typeof body.active === 'boolean') rec.active = body.active;
  logEvent('fee_account_changed', `${rec.shortName} by ${c.person.name}`, c.person.id);
  return accountDto(rec, true);
});
