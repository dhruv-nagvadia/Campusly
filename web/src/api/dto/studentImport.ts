import type { ImportStatus } from '@/domain/students';

/**
 * Flow 9 (student import, history, photos) shapes.
 * Contract: docs/flows/9-student-records-import/0-requirements.md section 14B.
 */

/* ---------- draft and mapping ---------- */

export interface CreateDraftInput {
  fileName: string;
  /** The heading row of the file. */
  headers: string[];
  /** Every row after the headings, as text. Row 1 of the sheet is the headings, so the first student is row 2. */
  rows: string[][];
}

export interface ImportDraftSummaryDto {
  id: string;
  fileName: string;
  rows: number;
  runBy: string;
  startedAt: number;
  expiresAt: number;
  /** The person who started it, or the Principal. */
  canContinue: boolean;
}

export interface ImportStateDto {
  schoolId: string;
  schoolName: string;
  /** The Current year the students are added to; null when the school has none. */
  yearName: string | null;
  draft: ImportDraftSummaryDto | null;
  can: { import: boolean };
  /** Why nothing can be imported (null: the person can import). */
  readOnlyReason: string | null;
}

export interface ImportDraftDto {
  id: string;
  fileName: string;
  rowCount: number;
  headers: string[];
  /** The first rows of the file, to help choose the columns. */
  sample: string[][];
  /** System field key to the index of the file column (null: not in the file). */
  mapping: Record<string, number | null>;
  /** Required fields that have no column yet. */
  missing: string[];
  /** A sensitive column (Aadhaar, category, religion, APAAR ID) is mapped and has values. */
  needsConsent: boolean;
  consentConfirmed: boolean;
  consentConfirmedBy: string | null;
  consentConfirmedAt: number | null;
  runBy: string;
  startedAt: number;
  expiresAt: number;
}

export interface MappingInput {
  mapping: Record<string, number | null>;
}

export interface ConsentConfirmInput {
  confirmed: boolean;
}

/* ---------- check and fix ---------- */

export type ImportRowStatus = 'ok' | 'notice' | 'error';

export interface ImportRowProblemDto {
  /** The system field key, or null for a problem of the whole row. */
  field: string | null;
  message: string;
}

export interface ImportRowDto {
  /** The sheet row: 2 is the first student. */
  row: number;
  /** The value of each mapped field, as in the file (after any fix). */
  cells: Record<string, string>;
  status: ImportRowStatus;
  problems: ImportRowProblemDto[];
  /** For example "Linked as sibling of Patel family". Not an error. */
  notice: string | null;
}

export interface ImportSummaryDto {
  total: number;
  valid: number;
  errors: number;
  /** Rows that join a family that already exists or appears in the file. */
  notices: number;
  /** Up to 50 error rows can be fixed on screen. */
  inlineFix: boolean;
  needsConsent: boolean;
  consentConfirmed: boolean;
  canImport: boolean;
  /** Why Import is disabled (null: it can be used). */
  importReason: string | null;
}

export type ImportRowFilter = 'errors' | 'notices' | 'all';

export interface ImportCheckQuery {
  filter?: ImportRowFilter;
  page?: number;
  pageSize?: number;
}

export interface ImportCheckDto {
  jobId: string;
  fileName: string;
  summary: ImportSummaryDto;
  /** The mapped system fields, in table order. */
  fields: string[];
  rows: ImportRowDto[];
  /** Rows that match the filter. */
  matching: number;
  page: number;
  pageSize: number;
}

export interface FixCellInput {
  field: string;
  value: string;
}

export interface FixCellDto {
  row: ImportRowDto;
  summary: ImportSummaryDto;
}

export interface ErrorFileDto {
  fileName: string;
  /** The original file plus a Problem column. */
  csv: string;
}

export interface ImportResultDto {
  jobId: string;
  fileName: string;
  imported: number;
  linked: number;
  message: string;
}

/* ---------- history ---------- */

export interface RollBackStateDto {
  allowed: boolean;
  /** Why not, as a clause that finishes "This import cannot be rolled back because ...". */
  reason: string | null;
  /** When the 24 hours end. */
  until: number | null;
}

export interface ImportJobDto {
  id: string;
  fileName: string;
  type: 'students' | 'photos';
  status: ImportStatus;
  rows: number;
  imported: number | null;
  linked: number | null;
  runBy: string;
  startedAt: number;
  finishedAt: number | null;
  /** Draft only. */
  expiresAt: number | null;
  failReason: string | null;
  rolledBackAt: number | null;
  rolledBackBy: string | null;
  /** Draft: the person may continue or discard it. */
  canContinue: boolean;
  rollBack: RollBackStateDto;
}

export interface ImportHistoryDto {
  schoolId: string;
  schoolName: string;
  jobs: ImportJobDto[];
  can: { import: boolean };
  readOnlyReason: string | null;
}

export interface RollBackResultDto {
  message: string;
  removed: number;
}

/* ---------- photos ---------- */

export interface PhotoFileInput {
  name: string;
  size: number;
}

export interface PhotoUploadInput {
  zipName: string;
  files: PhotoFileInput[];
  replaceExisting: boolean;
}

export interface PhotoMatchDto {
  fileName: string;
  admissionNo: string;
  studentId: string;
  studentName: string;
  className: string;
  /** add: no photo yet. replace: has one and it will be replaced. keep: has one and it stays. */
  action: 'add' | 'replace' | 'keep';
}

export interface PhotoProblemDto {
  fileName: string;
  reason: string;
}

export interface WithoutPhotoDto {
  admissionNo: string;
  studentName: string;
  className: string;
}

export interface PhotoPreviewDto {
  zipName: string;
  files: number;
  matched: PhotoMatchDto[];
  notMatched: PhotoProblemDto[];
  rejected: PhotoProblemDto[];
  /** Students with no photo once these are added. */
  withoutPhoto: WithoutPhotoDto[];
}

export interface PhotoResultDto {
  jobId: string;
  added: number;
  replaced: number;
  kept: number;
  notMatched: number;
  rejected: number;
  withoutPhoto: WithoutPhotoDto[];
  message: string;
}
