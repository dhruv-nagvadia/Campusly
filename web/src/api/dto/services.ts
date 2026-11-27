import type { EnrolmentStatus, ServiceBilling } from '@/domain/services';

/**
 * Flow 11b: optional services and their enrolments (screens 22 to 24, and the Services card of screen 19).
 * Money is in paise. Months are "2026-10". REST contract: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md section 14.
 */

export interface ServiceOptionDto {
  id: string;
  label: string;
  fee: number;
  /** Active enrolments on this option. */
  enrolled: number;
  /** An enrolment on it has been billed: the fee is fixed and it cannot be removed. */
  billed: boolean;
}

export interface ServiceDto {
  id: string;
  name: string;
  description: string;
  departmentId: string;
  departmentName: string;
  /** Name of the department head, or null (No head set). */
  headName: string | null;
  feeHeadId: string;
  feeHeadName: string;
  /** Receiving account of the fee head, read only. */
  accountName: string;
  billing: ServiceBilling;
  boarding: boolean;
  offered: boolean;
  options: ServiceOptionDto[];
  /** Active enrolments. */
  enrolled: number;
  /** A child is enrolled (or was): fee head, billing and department cannot change. */
  locked: boolean;
  can: { edit: boolean; enrol: boolean };
}

export interface ServiceDepartmentDto {
  id: string;
  name: string;
  headName: string | null;
}

export interface ServiceHeadDto {
  id: string;
  name: string;
  accountName: string;
  billing: ServiceBilling;
}

export interface ServicesDto {
  schoolId: string;
  yearName: string | null;
  yearClosed: boolean;
  /** A department head: only the services of their department are listed. */
  deptView: boolean;
  services: ServiceDto[];
  departments: ServiceDepartmentDto[];
  feeHeads: ServiceHeadDto[];
  /** `act`: the role may enrol, change and stop (any year). `enrol`: and the year is open. */
  can: { add: boolean; act: boolean; enrol: boolean; switchOffered: boolean };
  /** Page line for a role that only reads. */
  reason: string | null;
  /** The months an enrolment, change or stop can start in: the current month to the year end. */
  firstMonth: string | null;
  lastMonth: string | null;
}

export interface ServiceOptionInput {
  /** Present when an existing option is edited. */
  id?: string;
  label: string;
  /** Paise. */
  fee: number;
}

export interface ServiceInput {
  name: string;
  description?: string;
  departmentId: string;
  headId: string;
  boarding: boolean;
  options: ServiceOptionInput[];
}

export interface EnrolmentDto {
  id: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  className: string;
  serviceId: string;
  serviceName: string;
  optionId: string;
  optionLabel: string;
  fee: number;
  billing: ServiceBilling;
  from: string;
  to: string;
  status: EnrolmentStatus;
  enteredBy: string;
  enteredAt: number;
  reason: string | null;
  /** Change option and Stop are allowed on this row for the caller. */
  canAct: boolean;
}

export interface StopResultDto extends EnrolmentDto {
  /** Paid money above the new figure, now credit on the fee plan (paise). */
  credit: number;
}

export interface EnrolmentsDto {
  rows: EnrolmentDto[];
  total: number;
  classes: { id: string; label: string }[];
}

export interface EnrolStudentDto {
  id: string;
  name: string;
  admissionNo: string;
  className: string;
  /** Why the student cannot be picked (already enrolled), or null. */
  disabled: string | null;
}

export interface EnrolInput {
  serviceId: string;
  studentId: string;
  optionId: string;
  from: string;
}

export interface ChangeOptionInput {
  optionId: string;
  from: string;
}

export interface StopServiceInput {
  to: string;
  reason: string;
}

export interface ServicePreviewInput {
  serviceId: string;
  optionId: string;
  studentId: string;
  from: string;
  /** Last month billed, for a stop or change preview. Defaults to the year end. */
  to?: string;
  /** The enrolment being changed or stopped. */
  enrolmentId?: string;
}

export interface ServicePreviewLineDto {
  instalment: number;
  label: string;
  months: number;
  amount: number;
  due: string;
}

export interface ServicePreviewDto {
  months: number;
  total: number;
  lines: ServicePreviewLineDto[];
  /** "Billed from Nov 2026: 5 months, Rs 6,000 this year." */
  text: string;
}

/** One line of the Services card on a child's Fees tab. */
export interface PlanServiceDto {
  enrolmentId: string;
  serviceId: string;
  serviceName: string;
  optionId: string;
  optionLabel: string;
  fee: number;
  billing: ServiceBilling;
  from: string;
  to: string;
  status: EnrolmentStatus;
  amount: number;
  paid: number;
  balance: number;
  canAct: boolean;
}
