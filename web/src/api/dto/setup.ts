import type { CopyItemKey, SetupStatus, SetupStepKey } from '@/domain/setup';

/** Flow 8: the setup checklist of a school and of a Trust. Everything here is read from live records. */

export interface SetupStepDto {
  key: SetupStepKey;
  /** 1 to 10, the fixed order. */
  number: number;
  title: string;
  status: SetupStatus;
  /** A gap that does not lock later steps: shown with "!" and Fix (a missing UDISE code). */
  attention: boolean;
  /** One line with the live fact: "62 active staff, 40 teachers". */
  fact: string;
  /** Path to open the step. */
  to: string;
  /** What the button says: Open, Continue, Fix or View. */
  action: 'Open' | 'Continue' | 'Fix' | 'View';
  /** The steps this one still waits for. */
  needs: { key: SetupStepKey; title: string; status: SetupStatus }[];
  lockedReason: string | null;
  /** Work already entered for this step; a locked step with data is never hidden. */
  hasData: boolean;
}

/** Setting up, Structure ready, or Structure ready once and a step is no longer Done. */
export type SetupState = 'setting_up' | 'ready' | 'attention';

export interface SetupDto {
  schoolId: string;
  schoolName: string;
  schoolStatus: 'setting_up' | 'live' | 'suspended' | 'archived';
  year: { id: string; name: string } | null;
  steps: SetupStepDto[];
  done: number;
  total: number;
  percent: number;
  state: SetupState;
  /** When Structure ready was first reached. */
  readyAt: number | null;
  /** While `state` is attention: the first step that is no longer Done. */
  attentionStep: string | null;
  next: { key: SetupStepKey; title: string; to: string } | null;
  can: { check: boolean; copy: boolean };
  readOnlyReason: string | null;
}

export type CheckHeadline = 'not_ready' | 'ready' | 'ready_with_warnings' | 'attention';

export interface CheckItemDto {
  key: string;
  title: string;
  text: string;
  to: string;
}

export interface StructureCheckDto {
  headline: CheckHeadline;
  /** Steps that are not Done; only these block Structure ready. */
  blocking: CheckItemDto[];
  /** Gaps that never block. */
  warnings: CheckItemDto[];
  checkedAt: number;
  readyAt: number | null;
  attentionStep: string | null;
}

export interface SchoolSetupCardDto {
  id: string;
  name: string;
  city: string;
  boards: string[];
  status: 'setting_up' | 'live' | 'suspended';
  done: number;
  total: number;
  percent: number;
  state: SetupState;
  readyAt: number | null;
  attentionStep: string | null;
  next: { key: SetupStepKey; title: string; to: string } | null;
}

export interface TrustSetupDto {
  trustName: string;
  counts: { schools: number; live: number; staff: number; divisions: number; members: number; pendingInvites: number };
  schools: SchoolSetupCardDto[];
  can: { newSchool: boolean };
  readOnlyReason: string | null;
}

/* ---------- copy setup ---------- */

export interface CopyItemDto {
  key: CopyItemKey;
  label: string;
  /** What the source has: custom departments, classes, subjects with periods, schedules. */
  count: number;
  countText: string;
  /** Why it cannot be ticked, or null. */
  disabledReason: string | null;
  /** The target already has this: it is skipped (listed in the result). */
  targetHasData: boolean;
}

export interface CopySourceDto {
  id: string;
  name: string;
  city: string;
  items: CopyItemDto[];
}

export interface CopyOptionsDto {
  schoolId: string;
  schoolName: string;
  sources: CopySourceDto[];
}

export interface CopyInput {
  sourceSchoolId: string;
  items: CopyItemKey[];
}

export interface CopyResultDto {
  sourceName: string;
  copied: { key: CopyItemKey; label: string; text: string }[];
  skipped: { key: CopyItemKey | 'detail'; label: string; reason: string }[];
}
