import type { FeePayer, GatewayOutcome, GatewayState, OrderStatus, PayMethod, WebhookEvent, WebhookFilter } from '@/domain/onlinePay';
import type { ReceiptStatus } from '@/domain/collection';
import type { ReceiptMode } from './collection';

/** Flow 12c contract: parent fees and receipts, the order and the test gateway, and the staff Online payments page. Money in paise, dates YYYY-MM-DD. */

/* ---------- parent fees (screen 16) ---------- */

export interface ParentLineDto {
  itemId: string;
  head: string;
  period: string;
  due: string;
  amount: number;
  concession: number;
  paid: number;
  balance: number;
  overdue: boolean;
  fine: boolean;
}

export interface ParentChildDto {
  id: string;
  name: string;
  className: string;
  admissionNo: string;
  left: boolean;
  /** Paise due on or before today (fines included). */
  dueNow: number;
  totalDue: number;
  credit: number;
  /** Open lines in the school's payment order. */
  lines: ParentLineDto[];
  /** Why this child cannot be paid online (left school, closed year, no structure), or null. */
  note: string | null;
  payable: boolean;
}

export interface ParentWaitingDto {
  orderId: string;
  amount: number;
  at: number;
  parked: boolean;
}

export interface ParentFeesDto {
  school: { id: string; name: string };
  year: { id: string; name: string; status: 'current' | 'closed' } | null;
  children: ParentChildDto[];
  online: { open: boolean; methods: PayMethod[]; reason: string | null };
  waiting: ParentWaitingDto[];
  today: string;
}

/* ---------- order (screen 17) ---------- */

export interface OrderLineDto {
  itemId: string;
  studentName: string;
  head: string;
  period: string;
  amount: number;
}

export interface OrderReceiptDto {
  id: string;
  no: string;
  studentName: string;
  amount: number;
}

export interface OrderDto {
  id: string;
  no: string;
  status: OrderStatus;
  amount: number;
  method: PayMethod | null;
  methods: PayMethod[];
  createdAt: number;
  expiresAt: number;
  lines: OrderLineDto[];
  gatewayRef: string;
  paidAt: number | null;
  failReason: string | null;
  receipts: OrderReceiptDto[];
  /** The gateway has the money but it could not be applied yet; the school office has been told. */
  parked: boolean;
  /** The gateway holds the money and the parent can press Check status. */
  canCheck: boolean;
  canPay: boolean;
  canCancel: boolean;
  maskedMobile: string;
  gatewayPath: string | null;
}

export interface OrderInput {
  lines: { itemId: string; balance: number }[];
}

export interface StartOrderResultDto {
  gatewayPath: string;
}

/* ---------- the test gateway page ---------- */

export interface GatewayOrderDto {
  orderNo: string;
  school: string;
  amount: number;
  method: PayMethod;
  /** Open means the buttons work; otherwise `message` says what happened. */
  open: boolean;
  message: string | null;
  returnPath: string;
  status: GatewayState;
}

export interface GatewayOutcomeInput {
  outcome: GatewayOutcome;
  upi?: string;
  bank?: string;
}

/** The signed confirmation a gateway sends to Campusly. */
export interface GatewayCallbackInput {
  event: WebhookEvent;
  orderRef: string;
  paymentRef: string;
  amount: number;
  reason?: string;
  signature: string;
}

/* ---------- parent receipts (screen 18) ---------- */

export interface ParentReceiptRowDto {
  id: string;
  no: string;
  at: number;
  studentId: string;
  studentName: string;
  mode: ReceiptMode;
  amount: number;
  status: ReceiptStatus;
  chequePending: boolean;
  online: boolean;
  yearName: string;
}

export interface ParentReceiptsDto {
  rows: ParentReceiptRowDto[];
  total: number;
  count: number;
  paidThisYear: number;
  children: { id: string; name: string }[];
  years: { id: string; name: string }[];
  page: number;
  pageSize: number;
  waiting: ParentWaitingDto[];
}

export interface ParentReceiptFilters {
  studentId?: string;
  yearId?: string;
  mode?: ReceiptMode | 'All';
  page?: number;
}

/* ---------- staff: Online payments (screen 19) ---------- */

export interface OnlineCan {
  /** Changes the settings (Accountant, Principal). */
  settings: boolean;
  /** Applies or resolves a parked event (Accountant). */
  resolve: boolean;
}

export interface OnlineTotals {
  today: number;
  month: number;
  waiting: number;
  attention: number;
}

export interface OnlineOrderRowDto {
  id: string;
  no: string;
  at: number;
  parentName: string;
  maskedMobile: string;
  children: string[];
  method: PayMethod | null;
  amount: number;
  status: OrderStatus;
  gatewayRef: string;
  receipts: { id: string; no: string }[];
  parked: boolean;
}

export interface OnlineOrdersFilters {
  from?: string;
  to?: string;
  status?: OrderStatus | 'All';
  method?: PayMethod | 'All';
  q?: string;
  page?: number;
}

export interface OnlineOrdersDto {
  rows: OnlineOrderRowDto[];
  total: number;
  page: number;
  pageSize: number;
  totals: OnlineTotals;
  from: string;
  to: string;
  problem: string | null;
}

export interface OnlineOrderDetailDto extends OnlineOrderRowDto {
  lines: OrderLineDto[];
  timeline: { at: number; text: string }[];
  events: WebhookRowDto[];
  fee: number;
  failReason: string | null;
}

export interface SettlementRowDto {
  date: string;
  count: number;
  amount: number;
  fee: number;
  net: number;
  status: 'Pending' | 'Settled';
  utr: string;
  orders: { id: string; no: string; amount: number }[];
}

export interface SettlementsDto {
  rows: SettlementRowDto[];
  totals: OnlineTotals;
}

export interface WebhookRowDto {
  id: string;
  receivedAt: number;
  event: WebhookEvent;
  orderId: string | null;
  orderNo: string;
  amount: number;
  payloadHash: string;
  signatureOk: boolean;
  handledAt: number | null;
  result: Exclude<WebhookFilter, 'All'>;
  note: string;
  /** Open parked events can be applied or resolved. */
  open: boolean;
  resolvedBy: string | null;
  resolvedNote: string | null;
}

export interface WebhookFilters {
  result?: WebhookFilter;
  from?: string;
  to?: string;
  page?: number;
}

export interface WebhooksDto {
  rows: WebhookRowDto[];
  total: number;
  page: number;
  pageSize: number;
  totals: OnlineTotals;
  can: OnlineCan;
  from: string;
  to: string;
  problem: string | null;
}

export interface OnlineSettingsDto {
  enabled: boolean;
  methods: Record<PayMethod, boolean>;
  feePayer: FeePayer;
  updatedBy: string | null;
  updatedAt: number | null;
  can: OnlineCan;
  reason: string | null;
  totals: OnlineTotals;
}

export interface OnlineSettingsInput {
  enabled: boolean;
  methods: Record<PayMethod, boolean>;
}

export interface ResolveInput {
  note: string;
}
