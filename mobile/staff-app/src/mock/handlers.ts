import { DEMO_OTP } from '@/mock/data/accounts';
import { COLLECT_STUDENTS } from '@/mock/data/collection';
import { badgeCounts, buildHome } from '@/mock/data/homes';
import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import { staffRoutes } from '@/mock/routes/staff';
import { nowIso, requireAccount } from '@/mock/session';
import type { MockHandler, MockRequest } from '@/mock/types';
import type { DecideApprovalBody } from '@/redux/api/approvals/types';
import type { SubmitAttendanceBody } from '@/redux/api/attendance/types';
import type { RequestOtpBody, RequestOtpResponse, VerifyOtpBody, VerifyOtpResponse } from '@/redux/api/auth/types';
import type { CollectPaymentBody, CollectPaymentResponse, StudentDues } from '@/redux/api/collection/types';
import { formatRupees } from '@/utils/formatRupees';
import { maskMobile } from '@/utils/formatMobile';

const receiptNumber = (serial: number) => `BOP/26-27/${String(serial).padStart(4, '0')}`;
const now = nowIso;

const routes: Record<string, MockHandler> = {
  ...staffRoutes,
  'POST /auth/otp': (body): RequestOtpResponse => {
    const { mobile } = body as RequestOtpBody;
    if (!db.findAccount(mobile)) throw new MockHttpError(404, 'This mobile number is not registered with your school.');
    return { maskedMobile: maskMobile(mobile), demoCode: DEMO_OTP };
  },
  'POST /auth/verify': (body): VerifyOtpResponse => {
    const { mobile, code } = body as VerifyOtpBody;
    const account = db.findAccount(mobile);
    if (!account) throw new MockHttpError(404, 'This mobile number is not registered with your school.');
    if (code !== DEMO_OTP) throw new MockHttpError(422, 'That code is not right. Check the SMS and try again.');
    db.signIn(mobile);
    return { token: `demo-token-${account.user.id}`, user: account.user };
  },
  'POST /auth/logout': () => {
    db.signOut();
    return { ok: true };
  },

  'GET /home': () => {
    const { user } = requireAccount();
    return buildHome(user.name, user.initials, user.role, user.roleLabel);
  },
  'GET /badges': () => badgeCounts(requireAccount().user.role),

  'GET /attendance/class': () => {
    requireAccount('teacher');
    return db.attendance;
  },
  'POST /attendance/class/submit': (body) => {
    requireAccount('teacher');
    const { marks } = body as SubmitAttendanceBody;
    const missing = db.attendance.students.filter((student) => !marks[student.id]);
    if (missing.length > 0) throw new MockHttpError(422, `Mark all students. ${missing.length} not marked.`);
    db.attendance = {
      ...db.attendance,
      submittedAt: now(),
      students: db.attendance.students.map((student) => ({ ...student, mark: marks[student.id] })),
    };
    return db.attendance;
  },

  'GET /approvals': () => {
    const { user } = requireAccount('principal');
    // A maker never approves their own request.
    const items = db.approvals.filter((item) => item.requester.name !== user.name);
    return { items: items.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)) };
  },
  'POST /approvals/decide': (body) => {
    requireAccount('principal');
    const { id, decision, remark } = body as DecideApprovalBody;
    const item = db.approvals.find((approval) => approval.id === id);
    if (!item) throw new MockHttpError(404, 'This request was withdrawn.');
    if (item.status !== 'waiting') throw new MockHttpError(409, 'This request was already decided.');
    const text = remark?.trim() ?? '';
    if (decision === 'return' && (text.length < 10 || text.length > 500)) {
      throw new MockHttpError(422, 'Write 10 to 500 characters to say what to change.');
    }
    item.status = decision === 'approve' ? 'approved' : 'returned';
    item.decidedAt = now();
    item.remark = text || null;
    Object.values(db.me).forEach((me) =>
      me.leaves.forEach((leave) => {
        if (leave.approvalId !== id) return;
        leave.status = decision === 'approve' ? 'approved' : 'rejected';
        leave.decidedBy = 'Kiran Desai';
        leave.remark = text || null;
      }),
    );
    return { ok: true };
  },

  'GET /collect/students': (_body, params) => {
    requireAccount('cashier');
    const query = (params.q ?? '').trim().toLowerCase();
    if (query.length < 2) return [];
    return COLLECT_STUDENTS.filter((student) =>
      `${student.name} ${student.admissionNo} ${student.parentMobile}`.toLowerCase().includes(query),
    );
  },
  'GET /collect/dues': (_body, params): StudentDues => {
    requireAccount('cashier');
    const student = COLLECT_STUDENTS.find((item) => item.id === params.studentId);
    if (!student) throw new MockHttpError(404, 'Student not found.');
    return {
      student,
      dues: db.dues[student.id] ?? [],
      cashInHand: db.cashInHand,
      nextReceiptNumber: receiptNumber(db.receiptSerial),
    };
  },
  'POST /collect/pay': (body): CollectPaymentResponse => {
    requireAccount('cashier');
    const { studentId, dueIds, mode, amount, reference } = body as CollectPaymentBody;
    const dues = db.dues[studentId] ?? [];
    const selected = dues.filter((due) => dueIds.includes(due.id));
    if (selected.length === 0) throw new MockHttpError(422, 'Choose at least one due.');
    const total = selected.reduce((sum, due) => sum + due.amount, 0);
    if (amount !== total) throw new MockHttpError(422, `Amount received must be ${formatRupees(total)} for the chosen dues.`);
    if (mode !== 'cash' && !reference?.trim()) throw new MockHttpError(422, 'Enter the transaction or cheque number.');
    db.dues[studentId] = dues.filter((due) => !dueIds.includes(due.id));
    if (mode === 'cash') {
      db.cashInHand += amount;
      db.handedOverAt = null;
    }
    db.collectedToday = { amount: db.collectedToday.amount + amount, receipts: db.collectedToday.receipts + 1 };
    const modeTotal = db.modeTotals.find((m) => m.mode === mode);
    if (modeTotal) {
      modeTotal.amount += amount;
      modeTotal.count += 1;
    }
    const number = receiptNumber(db.receiptSerial);
    const student = COLLECT_STUDENTS.find((item) => item.id === studentId);
    const receiptId = `rc_${db.receiptSerial}`;
    db.receipts.unshift({
      id: receiptId,
      number,
      studentName: student?.name ?? '',
      classLabel: student?.classLabel ?? '',
      amount,
      mode,
      at: now(),
      items: selected.map((due) => ({ title: due.title, amount: due.amount })),
      reference: reference?.trim() || null,
      parentName: student?.parentName ?? '',
      collectedBy: 'Hiral Modi',
    });
    db.receiptSerial += 1;
    return { receiptId, receiptNumber: number };
  },
};

export const handleRequest = (request: MockRequest): unknown => {
  const key = `${request.method ?? 'GET'} ${request.url}`;
  const handler = routes[key];
  if (!handler) throw new MockHttpError(404, `No mock route for ${key}`);
  return handler(request.body, request.params ?? {});
};
