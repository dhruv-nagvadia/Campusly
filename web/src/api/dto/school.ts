import type { BillingState, SchoolBillingDto, SchoolPlanChoice } from './billing';
import type {
  CampusType,
  ClassKey,
  ClassRange,
  IntakeType,
  LeaderRole,
  LeadershipRole,
  ManagementType,
  ScopeKind,
  SchoolStatus,
  WeekDay,
} from '@/domain/school';

/** Flow 4: School setup. REST contract: docs/flows/4-school-setup/0-requirements.md section 14 */

/** Everything the wizard collects and the Edit drawer changes. */
export interface SchoolDetailsInput {
  name: string;
  code: string;
  city: string;
  address: string;
  district: string;
  state: string;
  pin: string;
  phone: string;
  email: string;
  /** File name of the chosen logo; empty to remove it. */
  logoName: string;
  ranges: ClassRange[];
  management: ManagementType;
  campus: CampusType;
  intake: IntakeType;
  udise: string;
  affiliationNo: string;
  schoolCode: string;
  recognitionNo: string;
  /** yyyy-mm-dd or empty. */
  recognitionDate: string;
}

export interface CreateSchoolRequest extends SchoolDetailsInput {
  /** 1 to 12. */
  yearStartMonth: number;
  /** The plan the school is bought on. Payment is a separate call (POST /billing/schools/:id/pay). */
  billing: SchoolPlanChoice;
}

/** What a Principal may change in Edit details (screen 7). */
export type SchoolContactInput = Pick<SchoolDetailsInput, 'address' | 'district' | 'state' | 'pin' | 'phone' | 'email'>;

export interface SchoolSettingsInput {
  workingDays: WeekDay[];
  /** HH:MM, 24 hours. */
  startTime: string;
  endTime: string;
  yearStartMonth: number;
  admissionFormat: string;
  receiptPrefix: string;
  receiptStart: number;
  employeePrefix: string;
}

/** What a Principal may change in School settings (screen 8). */
export type SchoolTimingsInput = Pick<SchoolSettingsInput, 'workingDays' | 'startTime' | 'endTime'>;

export interface SchoolListItemDto {
  id: string;
  name: string;
  code: string;
  campus: CampusType;
  management: ManagementType;
  /** "CBSE, GSEB · English, Gujarati" */
  boards: string;
  city: string;
  staff: number;
  divisions: number;
  /** "2026-27", or null before the academic year is created. */
  academicYear: string | null;
  status: SchoolStatus;
  udiseMissing: boolean;
  billing: BillingState;
}

export interface SchoolListDto {
  items: SchoolListItemDto[];
  /** False when the caller may not add schools. */
  canCreate: boolean;
  /** Why the New school button is disabled. */
  createBlockedReason?: 'READ_ONLY';
  /** Schools that need a payment now. */
  needPayment: number;
}

export interface NewSchoolDefaultsDto {
  trustName: string;
  state: string;
  /** The Trust's one free trial is still unused. */
  trialAvailable: boolean;
  trialDays: number;
  /** The caller may pay (an Owner). Full access can add the school, which then waits for an Owner. */
  canPay: boolean;
}

export interface LeaderSummaryDto {
  id: string;
  name: string;
  since: string;
}

export interface SchoolDto {
  id: string;
  organizationName: string;
  name: string;
  code: string;
  status: SchoolStatus;
  /** Set while archived: the status Restore goes back to. */
  archivedFrom?: 'setting_up' | 'live';
  city: string;
  address: string;
  district: string;
  state: string;
  pin: string;
  phone: string;
  email: string;
  logoName: string;
  ranges: ClassRange[];
  /** "CBSE, GSEB · English, Gujarati" */
  boards: string;
  management: ManagementType;
  campus: CampusType;
  intake: IntakeType;
  udise: string;
  affiliationNo: string;
  schoolCode: string;
  recognitionNo: string;
  recognitionDate: string;
  udiseMissing: boolean;
  /** Name of another school of the Trust that uses the same UDISE code (a warning, not an error). */
  udiseSharedWith: string | null;
  settings: SchoolSettingsInput;
  /** Short code and number series are locked once a number was issued. */
  locks: { code: boolean; numbers: boolean };
  academicYear: string | null;
  counts: { students: number; staff: number; divisions: number };
  readiness: { done: number; total: number };
  loaded: { departments: number; subjects: number };
  principal: LeaderSummaryDto | null;
  /** Vice Principals, Section Heads and Coordinators. */
  leadersCount: number;
  createdAt: string;
  /** Where this school stands with its subscription. */
  billing: SchoolBillingDto;
  can: {
    /** 'full' everything but archive, 'contact' phone, email and address only. */
    edit: 'full' | 'contact' | 'none';
    /** 'full' everything on the settings page, 'timings' working days and times only. */
    settings: 'full' | 'timings' | 'none';
    goLive: boolean;
    archive: boolean;
    restore: boolean;
    managePrincipal: boolean;
    manageLeaders: boolean;
    /** An Owner may pay for or cancel this school's subscription. */
    pay: boolean;
  };
}

export interface GoLiveItemDto {
  key: 'udise' | 'readiness' | 'principal' | 'payment';
  label: string;
  ok: boolean;
  /** What is missing, in plain words. */
  detail?: string;
}

export interface GoLiveDto {
  items: GoLiveItemDto[];
  ready: boolean;
  /** First blocker, shown as the reason beside the disabled button. */
  blockedReason?: string;
}

export interface ArchiveCheckDto {
  blockers: { label: string; count: number }[];
  /** "Clear these first: 312 active students, 14 open fee dues." Empty when nothing blocks. */
  message?: string;
}

export interface LeaderDto {
  id: string;
  personId: string;
  name: string;
  mobile: string;
  role: LeadershipRole;
  roleLabel: string;
  scope: string;
  /** yyyy-mm-dd */
  since: string;
  /** yyyy-mm-dd, set for a past or leaving Principal. */
  until?: string;
  isYou: boolean;
  /** The person has not accepted the invite yet. */
  invited: boolean;
}

export interface LeadershipDto {
  school: { id: string; name: string; code: string; status: SchoolStatus };
  principal: LeaderDto | null;
  /** Takes over from the Principal on a later date. */
  upcoming: LeaderDto | null;
  leaders: LeaderDto[];
  past: LeaderDto[];
  scopes: { kind: ScopeKind; label: string }[];
  classes: { key: ClassKey; label: string }[];
  can: { assign: boolean; replace: boolean; cancelHandover: boolean; manageLeaders: boolean };
  /** Why Replace is disabled, when it is. */
  replaceBlockedReason?: string;
}

export interface StaffOptionDto {
  staffId: string;
  name: string;
  designation: string;
  schoolName: string;
}

/** Who is chosen: a staff member (staffId) or a new person (name and mobile). The unused fields are empty. */
export interface PersonChoice {
  mode: 'existing' | 'new';
  staffId: string;
  name: string;
  mobile: string;
}

export interface AssignPrincipalRequest extends PersonChoice {
  /** yyyy-mm-dd, today or later. */
  effectiveDate: string;
}

export interface AddLeaderRequest extends PersonChoice {
  role: LeaderRole;
  scope: ScopeKind;
  scopeFrom?: ClassKey;
  scopeTo?: ClassKey;
}
