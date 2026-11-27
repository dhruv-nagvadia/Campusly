import type { AttachmentDto, AudienceType, CircularChannel, CircularKind, CircularStatus, CommunicationRulesDto, CreditLedgerRowDto, StepKey } from '@/api/dto/communication';
import type { DiaryRulesDto, HomeworkAttachmentDto, HomeworkStatus, HomeworkType, NoteCategory, SubmissionFileDto, SubmissionStatus } from '@/api/dto/diary';
import type { NoteAckSource, NoteChannel, NoteHistoryKind, NoteLanguage, NoteRecipientStatus, NoteReplySide, NoteStatus, NoteVoiceDto } from '@/api/dto/diaryNotes';
import type { CatalogDto, CouponDto, PaymentMethod } from '@/api/dto/billing';
import type { OnboardingData } from '@/api/dto/onboarding';
import type { SubscriptionFacts } from '@/domain/billing';
import type { AccessLevel, GovernanceRole } from '@/domain/access';
import type { DocumentStatus, RegisteredAs } from '@/domain/documents';
import type { AccessRole, EmploymentType, Gender, StaffDocumentType, StaffStatus } from '@/domain/staff';
import type { RoleKey, WorkspaceKind } from '@/domain/roles';
import type { AllowanceStatus, AwaySource, CannotTakeReason, CoverType, OnDutyKind, ProxyRules, SubStatus } from '@/domain/substitution';
import type { AppliesTo, SlotType, TimetableRules, TtDay, WeekKey } from '@/domain/timetable';
import type { HolidaySource, HolidayType, RoomStatus, RoomType, SaturdayRule, YearStatus } from '@/domain/academic';
import type { SubjectType } from '@/domain/boardPack';
import type { Board, CampusType, ClassKey, ClassRange, Medium, IntakeType, LeadershipRole, LeaderScope, ManagementType, SchoolStatus, WeekDay } from '@/domain/school';
import type { ApaarStatus, ConsentMethod, ConsentPurpose, CorrectionField, CorrectionStatus, ImportStatus, RollRule, StudentDocStatus, StudentDocType, StudentGender, StudentStatus } from '@/domain/students';
import type {
  AdmissionDocType,
  AgeStatus,
  AppDocStatus,
  ApplicationStage,
  DecisionKind,
  DocRule,
  EnquiryChannel,
  EnquiryStage,
  ExtraField,
  OfferLanguage,
  OfferStatus,
  PayMode,
  Quota,
  VisitStatus,
} from '@/domain/admissions';
import type { ApproverRole, ChainStep, HistoryKind, MatrixRow, RequestStatus } from '@/domain/approvals';
import type { ChannelSetting, FineRule, LogChannel, LogKind, ReminderStep } from '@/domain/dues';
import type { FeePayer, GatewayState, OrderStatus, PayMethod, WebhookEvent, WebhookResult } from '@/domain/onlinePay';
import type { AttendanceGroup, AttendanceRules, CorrectionKind, DayStatus, EntryStatus, HistoryKind as AttHistoryKind, MarkerKind } from '@/domain/attendance';
import type {
  AlertChannel,
  AlertKind,
  AlertStatus,
  CallOutcome,
  DocumentState,
  FollowupCloseReason,
  FollowupLevel,
  FollowupStatus,
  LeaveChannel,
  LeaveKind,
  LeaveStatus as StudentLeaveStatus,
  LeaveStep,
  ReasonType,
} from '@/domain/attendanceLeave';
import type { LateRuleFacts, SettingsFacts as StaffAttSettingsFacts, ShiftFacts } from '@/domain/staffAttendance';
import type { HalfDay, LeaveSettingsFacts, LeaveStatus, LeaveTypeFacts, LedgerKind, PolicyRow, StaffCategory } from '@/domain/leave';
import type {
  ConcessionLine,
  ConcessionStatus,
  ConcessionType,
  FeeCategory,
  FundSource,
  HandType,
  HeadBilling,
  HeadType,
  InstalmentDraft,
  InstalmentPlan,
  StructureStatus,
} from '@/domain/fees';
import type { TrustProfileInput } from '@/api/dto/trust';
import type { NodeStatus, PlanHistoryRowDto, PlanRequestStatus, SyllabusChangeKind, SyllabusSettingsDto, SyllabusSource, SyllabusStatus } from '@/api/dto/syllabus';
import type { SyllabusAlertKind } from '@/api/dto/syllabusProgress';
import type { LessonPlanAction, LessonPlanStatus, NoClassReason } from '@/api/dto/lessonPlans';
import type { CalendarChangeKind, CalendarSource, CalendarType } from '@/domain/calendar';
import type { ChatSide, ChatTeacherRole } from '@/domain/chat';
import type { FormulaSourceDto } from '@/api/dto/exams';
import type { ComponentEnteredBy, ExamCellScopeKind, ExamSettingsValues, ExamSourceKind, ExamType, FormulaKind, GradingPresetKey, GradingType, MixMode, RoundTo, SeatMode, SetupStatus } from '@/domain/exams';
import type { DutyRole, DutyStatus, SeatingLogKind } from '@/domain/examSeating';
import type { ResultSettingsValues, ResultStatus } from '@/domain/results';
import type { MarkHistoryAction, MarkReminderKind, MarkSheetPart, MarkValue, MarksSettingsValues } from '@/domain/marks';
import { readStoredDb, writeStoredDb } from './dbStorage';
import { buildSeed, DB_VERSION } from './seed';

/**
 * In-memory database of the simulated backend. Tables are plain arrays so a real database schema
 * can be derived from them one-to-one. The whole DB is saved to localStorage after every write so a
 * page refresh keeps the demo state; `resetMockDb()` restores the seed.
 */

export interface PersonRecord {
  id: string;
  name: string;
  /** 10 digits, unique per person (BR-01-02). Empty for people without a login. */
  mobile: string;
  email?: string;
  emailVerified?: boolean;
  /** Demo only. A real backend stores a hash. */
  password?: string;
  status: 'active' | 'invited' | 'no_login' | 'left';
  language: 'en';
  privacyAcceptedVersion: string | null;
  parentConsentPurposes: string[] | null;
  studentLogins?: StudentLogin[];
  /** Last workspace the person opened: listed first and opened next time (US-01-03). */
  lastWorkspace?: { id: string; at: number };
  /** Console users. */
  authenticatorSecret?: string;
  backupCodes?: string[];
  /** Mobile used for the console SMS fallback. */
  consoleMobile?: string;
  /** Seed only: last activity before any session exists in this demo. */
  lastActiveAt?: number;
}

export interface StudentLogin {
  studentId: string;
  name: string;
  className: string;
  paused?: boolean;
}

export interface OrgRecord {
  id: string;
  name: string;
  status: 'active' | 'suspended';
  emailSignIn: boolean;
  city?: string;
  /** PAN of the Trust: one free trial per PAN (BR-23-09). */
  pan?: string;
  /** The Trust may still use its one free trial. Cleared when a school starts it. */
  trialAvailable?: boolean;
  createdAt?: number;
  /** Flow 3: legal details beyond name, city and PAN (which live above). */
  profile?: ProfileStore;
  /** Flow 3: data processing agreement accepted by an Owner. */
  agreement?: { version: string; acceptedBy: string; acceptedAt: number };
  /** Flow 3: the Owner chose "Skip for now" on the members step. */
  membersSkipped?: boolean;
}

/** Profile fields stored on the organization. Name, city and PAN are the organization's own fields. */
export type ProfileStore = Partial<Omit<TrustProfileInput, 'legalName' | 'city' | 'pan' | 'registeredAs' | 'gstRegistered'>> & {
  registeredAs?: RegisteredAs;
  gstRegistered?: boolean;
};

export interface DocumentVersionRecord {
  fileName: string;
  size: number;
  uploadedAt: number;
  uploadedBy: string;
  status: DocumentStatus;
}

/** One document type of one organization. File contents are not kept in the demo. */
export interface DocumentRecord {
  id: string;
  orgId: string;
  typeKey: string;
  status: DocumentStatus;
  reason?: string;
  versions: DocumentVersionRecord[];
}

/** A person whose mobile was verified at "Start your Trust" and who has no account yet. */
export interface SignupRecord {
  token: string;
  mobile: string;
  verifiedAt: number;
  expiresAt: number;
}

/** Saved wizard progress, tied to a verified mobile and kept 1 year (brief Q5, Q10). */
export interface DraftRecord {
  mobile: string;
  step: number;
  data: Partial<OnboardingData>;
  savedAt: number;
}

export interface SchoolRecord {
  id: string;
  orgId: string;
  name: string;
  code: string;
  status: SchoolStatus;
  /** Set while archived: Restore goes back to this status. */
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
  management: ManagementType;
  campus: CampusType;
  intake: IntakeType;
  udise: string;
  affiliationNo: string;
  schoolCode: string;
  recognitionNo: string;
  recognitionDate: string;
  workingDays: WeekDay[];
  startTime: string;
  endTime: string;
  yearStartMonth: number;
  admissionFormat: string;
  receiptPrefix: string;
  receiptStart: number;
  employeePrefix: string;
  /** A student, receipt or employee number was issued: the code and number series are locked (BR-03-02, BR-03-08). */
  numbersIssued: boolean;
  /** Name of the current academic year, or null when there is none. Flow 6 keeps it in line with the years. */
  academicYear: string | null;
  /** Default division capacity (flow 6, Classes and divisions, Defaults card). */
  divisionDefaults?: { capacity: number; prePrimary: number };
  /** Headline numbers. Flows 5, 6 and 9 will own these; the demo keeps them here. */
  counts: { students: number; staff: number; divisions: number; openDues: number };
  /** Mock only: the demo and the tests treat the setup checklist as complete (Mark Live checks it). Flow 8 reads the real data otherwise. */
  demoReady?: boolean;
  /** What the board packs loaded when the school was created. */
  loaded: { departments: number; subjects: number };
  /** The time the school went Live (the paid year starts then). */
  liveAt?: number;
  /** The time it was archived; the data is exported and removed after the longest archived time. */
  archivedAt?: number;
  createdAt: number;
}

/** A department of a school, or of the whole Trust (schoolId null, shown read-only in the schools it applies to). */
export interface DepartmentRecord {
  id: string;
  orgId: string;
  schoolId: string | null;
  /** Trust departments only: every school, or the school ids. */
  appliesTo?: 'all' | string[];
  name: string;
  /** Key of the template department. Absent for a custom one. */
  templateKey?: string;
  on: boolean;
  /** Staff code of the head, or null (Not set). */
  headStaffId: string | null;
}

export interface DesignationRecord {
  id: string;
  orgId: string;
  schoolId: string | null;
  departmentId: string;
  name: string;
  templateKey?: string;
  level: number;
  reportsToId: string | null;
  role: AccessRole;
  teaching: boolean;
  police: boolean;
}

/** A person on the staff of a school (flow 5). One person can have a record in several schools. */
export interface StaffRecord {
  /** Employee code, e.g. BOP-0012. Never reused. */
  id: string;
  personId: string;
  orgId: string;
  schoolId: string;
  designationId: string;
  departmentId: string;
  secondDepartmentId?: string;
  employmentType: EmploymentType;
  /** yyyy-mm-dd */
  joiningDate: string;
  gender?: Gender;
  dob?: string;
  address?: string;
  qualifications?: string;
  weeklyPeriodLimit?: number;
  photoName?: string;
  /** Number kept for staff without a phone of their own (family or supervisor). Such staff have no app login. */
  contactMobile?: string;
  sharedNumber: boolean;
  pan?: string;
  aadhaarLast4?: string;
  identityConsent: boolean;
  /** An access role picked for this person instead of the designation's default. */
  roleOverride?: AccessRole;
  status: StaffStatus;
  lastWorkingDay?: string;
  leftOn?: string;
  leftReason?: string;
  leftBy?: string;
  /** Subjects the person can teach (flow 6). */
  subjectIds?: string[];
  /** The workspace given by the invite, if app access was chosen. */
  assignmentId?: string;
  /** Set while app access is blocked by someone with authority: the workspace stays but cannot be used. */
  accessBlock?: { on: string; by: string; reason: string };
  /** Invites sent on one day, for the limit of 3 a day. */
  inviteResends?: { day: string; count: number };
  createdAt: number;
}

export interface StaffDocumentRecord {
  id: string;
  staffId: string;
  orgId: string;
  schoolId: string;
  type: StaffDocumentType;
  /** File contents are not kept in the demo. */
  fileName: string;
  size: number;
  issuedOn?: string;
  validUntil?: string;
  remarks?: string;
  uploadedBy: string;
  uploadedAt: number;
}

/** "Ask for a correction" from a staff member to HR (screen 12). */
export interface CorrectionRecord {
  id: string;
  staffId: string;
  schoolId: string;
  orgId: string;
  message: string;
  at: number;
  by: string;
}

/** One leadership role of a school (flow 4). A Principal replaced later keeps the row with `until` set. */
export interface LeaderRecord {
  id: string;
  schoolId: string;
  personId: string;
  role: LeadershipRole;
  scope: LeaderScope;
  /** yyyy-mm-dd, the day the role starts (may be in the future). */
  since: string;
  /** yyyy-mm-dd, the day the role ends. */
  until?: string;
  /** The workspace the role gives the person. */
  assignmentId?: string;
  addedBy: string;
}

/** The subscription of one school. Prices live on the invoices and in the catalogue, never here. */
export interface SubscriptionRecord extends Omit<SubscriptionFacts, 'schoolStatus'> {
  id: string;
  orgId: string;
  schoolId: string;
  planKey: string;
  /** Students the plan was bought for. */
  students: number;
  addOns: { key: string; quantity: number }[];
  /** Price agreed by the platform for an Enterprise school (set in the console). */
  quotedPrice: number | null;
  couponCode?: string;
}

export interface InvoiceRecord {
  id: string;
  number: string;
  orgId: string;
  schoolId: string;
  kind: 'first' | 'renewal' | 'restore';
  issuedAt: number;
  lines: { label: string; amount: number }[];
  subtotal: number;
  discount: number;
  gstPercent: number;
  gst: number;
  total: number;
  couponCode: string | null;
  method: PaymentMethod;
  status: 'paid' | 'refunded';
  creditNote: string | null;
  refundedAt: number | null;
}

export interface EnterpriseRequestRecord {
  id: string;
  orgId: string;
  schoolName: string;
  students: number;
  contactName: string;
  mobile: string;
  note: string;
  requestedAt: number;
}

export interface AssignmentRecord {
  id: string;
  personId: string;
  roleKey: RoleKey;
  kind: WorkspaceKind;
  orgId?: string;
  schoolId?: string;
  level?: AccessLevel | string;
  /** For student/parent workspaces: the student concerned. */
  studentId?: string;
  /** Trustees (flow 3): role in the Trust's governance. */
  governanceRole?: GovernanceRole;
  /** Trustees (flow 3): 'all' branches, including new ones, or the school ids. */
  branchAccess?: 'all' | string[];
  startsOn: string;
  endsOn?: string;
}

export interface SessionRecord {
  id: string;
  token: string;
  personId: string;
  surface: 'school' | 'console';
  deviceName: string;
  platform: string;
  city: string;
  firstSeenAt: number;
  lastActiveAt: number;
  idleExpiresAt: number;
  status: 'active' | 'signed_out' | 'expired' | 'ended';
  endedReason?: 'idle' | 'signed_out' | 'everywhere' | 'admin';
  activeWorkspaceId: string | null;
  chosenProfileId: string | null;
  twoStepDone: boolean;
}

export interface ChallengeRecord {
  id: string;
  kind: 'otp' | 'console' | 'signup' | 'owner_transfer' | 'approval';
  /** approval: the request the code is for. */
  requestId?: string;
  /** Empty for a sign-up challenge (the person does not exist yet). */
  personId: string;
  mobile: string;
  otp: string;
  createdAt: number;
  expiresAt: number;
  lastSentAt: number;
  wrongTries: number;
  /** Set when the challenge was started from an invite link. */
  inviteToken?: string;
  /** owner_transfer: the member who becomes an Owner when the code is right. */
  targetAssignmentId?: string;
  /** Console only. */
  passwordOk?: boolean;
  /** Console only: authenticator secret being enrolled (screen 19). */
  pendingSecret?: string;
  /** Console only: the second factor has been proven; setup may continue. */
  stepOneDone?: boolean;
}

export interface InviteRecord {
  token: string;
  personId: string;
  invitedBy: string;
  orgId: string;
  schoolId?: string;
  roleLabel: string;
  createdAt: number;
  validUntil: number;
  status: 'pending' | 'accepted' | 'revoked';
  /** Trust invites (flow 3): the assignment the invite activates. */
  assignmentId?: string;
  resendCount?: number;
}

export interface ResetTokenRecord {
  token: string;
  email: string;
  expiresAt: number;
  used: boolean;
}

export interface OutboxMessage {
  id: string;
  channel: 'sms' | 'whatsapp' | 'email';
  to: string;
  body: string;
  sentAt: number;
}

export interface SecurityEvent {
  id: string;
  at: number;
  type: string;
  personId?: string;
  detail: string;
  result: 'ok' | 'failed';
}

export interface RateRecord {
  /** e.g. "otp:9825041234" */
  key: string;
  times: number[];
  blockedUntil?: number;
  fails?: number;
}

/* ---------- flow 6: academic years, classes, subjects, rooms ---------- */

export interface YearTermRecord {
  id: string;
  name: string;
  start: string;
  end: string;
}

export interface AcademicYearRecord {
  id: string;
  orgId: string;
  schoolId: string;
  /** Generated from the start date: "2026-27". */
  name: string;
  start: string;
  end: string;
  status: YearStatus;
  terms: YearTermRecord[];
  /** Monday to Friday days that are working days. Sunday is always off; Saturday follows the rule. */
  workingDays: WeekDay[];
  saturdayRule: SaturdayRule;
  /** Set while a Closed year is open again for changes (the "Reopened" tag). */
  reopen?: { by: string; at: number; reason: string };
  madeCurrentAt?: number;
  closedBy?: string;
  closedAt?: number;
  createdBy: string;
  createdAt: number;
}

export interface HolidayRecord {
  id: string;
  yearId: string;
  date: string;
  name: string;
  type: HolidayType;
  source: HolidaySource;
}

export interface SchoolEventRecord {
  id: string;
  yearId: string;
  name: string;
  date: string;
  note?: string;
  noTeaching: boolean;
}

/** One class of one year. Two boards that share a class number are two classes. */
export interface ClassRecord {
  id: string;
  schoolId: string;
  yearId: string;
  key: ClassKey;
  board: Board;
  medium: Medium;
}

export interface DivisionRecord {
  id: string;
  schoolId: string;
  yearId: string;
  classId: string;
  name: string;
  capacity: number;
  /** Students placed in it. Flow 9 owns this number; the demo seeds it. */
  enrolled: number;
  roomId?: string;
  /** Classes 11 and 12: the stream key. */
  stream?: string;
  /** Set in teacher allocation (flow 9). */
  classTeacherId?: string;
}

export interface SubjectRecord {
  id: string;
  schoolId: string;
  name: string;
  nameGu?: string;
  /** 2 to 4 capital letters, unique in the school. */
  code: string;
  /** Default board code (up to 6 characters). A class can use another one. */
  boardCode: string;
  type: SubjectType;
  active: boolean;
}

/** A subject taught in a class (or one stream of Classes 11 and 12) with its periods per week. */
export interface ClassSubjectRecord {
  id: string;
  yearId: string;
  classId: string;
  /** Stream key, or "" for a class without streams. */
  stream: string;
  subjectId: string;
  periods: number;
  /** Board code for this class; absent means the subject's default. "" means no code. */
  boardCode?: string;
}

export interface ElectiveGroupRecord {
  id: string;
  yearId: string;
  classId: string;
  stream: string;
  name: string;
  chooseN: number;
  subjectIds: string[];
  /** Periods per week the group shares. */
  periods: number;
}

/** A division that runs other periods than its class: one row per subject of the division. */
export interface DivisionOverrideRecord {
  id: string;
  yearId: string;
  divisionId: string;
  subjectId: string;
  periods: number;
}

/* ---------- flow 7: teacher allocation, bell schedules, timetable ---------- */

export type AllocPart = 'whole' | 'theory' | 'practical';
export type ClassTeacherRole = 'class' | 'co';

/** Who is the class teacher (or co-class teacher) of a division, and from when. Rows are ended, never edited, once the year has started. */
export interface ClassTeacherRecord {
  id: string;
  yearId: string;
  divisionId: string;
  staffId: string;
  role: ClassTeacherRole;
  from: string;
  to?: string;
  by: string;
  reason?: string;
  at: number;
}

/** Who teaches one subject (or one part of it) in a division, and from when. */
export interface SubjectAllocationRecord {
  id: string;
  yearId: string;
  divisionId: string;
  subjectId: string;
  part: AllocPart;
  /** Periods of this part in a week. For a whole subject the periods of the class are used and this is 0. */
  periods: number;
  staffId: string;
  from: string;
  to?: string;
  by: string;
  reason?: string;
  at: number;
}

export interface BellSlotRecord {
  type: SlotType;
  name: string;
  start: string;
  end: string;
}

export interface BellScheduleRecord {
  id: string;
  schoolId: string;
  yearId: string;
  name: string;
  appliesTo: AppliesTo;
  days: TtDay[];
  validFrom: string;
  validUntil?: string;
  slots: BellSlotRecord[];
  createdBy: string;
}

/** Rules and weekly limits of one school (per branch). */
export interface TimetableRulesRecord {
  schoolId: string;
  rules: TimetableRules;
  /** Weekly limit per designation. A designation not listed uses its starter value. */
  designationLimits: Record<string, number>;
}

export interface TimetableVersionRecord {
  id: string;
  schoolId: string;
  yearId: string;
  divisionId: string;
  status: 'draft' | 'published';
  /** 1, 2 ... for published versions. */
  version?: number;
  effectiveFrom?: string;
  publishedBy?: string;
  publishedAt?: number;
  /** Periods still not placed when it was published anyway (older saved data has none). */
  unplaced?: number;
  createdAt: number;
}

export interface TimetableEntryRecord {
  id: string;
  versionId: string;
  day: TtDay;
  /** P1, Z1, E1 ... */
  slot: string;
  week: WeekKey;
  subjectId: string;
  staffId: string | null;
  roomId: string | null;
  part: AllocPart;
  /** Both periods of a double period carry the flag. */
  double?: boolean;
  /** The elective group when this cell is one subject of an elective block. */
  blockId?: string;
}

/** Flow 8: the first time a school reached Structure ready. Used for the "Needs attention" label and time-to-ready. */
export interface StructureReadyRecord {
  schoolId: string;
  readyAt: number;
  readyBy: string;
  hoursSinceSignup: number | null;
  hoursSinceFirstSchool: number | null;
}

/** Flow 8: one copy of setup from one school to another (audit). */
export interface SetupCopyRecord {
  id: string;
  sourceSchoolId: string;
  targetSchoolId: string;
  copied: string[];
  skipped: string[];
  copiedBy: string;
  copiedAt: number;
}

/* ---------- flow 9: students, families, consent, documents, corrections, roll numbers, import ---------- */

export interface AddressRecord {
  line1: string;
  line2?: string;
  area?: string;
  city: string;
  district?: string;
  state: string;
  pin: string;
}

/** One family per school: guardians and siblings. One mobile belongs to one family (BR-12-05). */
export interface FamilyRecord {
  id: string;
  orgId: string;
  schoolId: string;
  /** For example "Patel family". */
  name: string;
}

export interface GuardianRecord {
  id: string;
  familyId: string;
  name: string;
  relation: string;
  /** 10 digits, no country code. Unique across the guardians of a school. */
  mobile: string;
  email?: string;
  occupation?: string;
  incomeBand?: string;
  education?: string;
  /** Exactly one guardian per family is the primary contact (BR-12-06). */
  primary: boolean;
  emergency: boolean;
  canPickUp: boolean;
  receivesMessages: boolean;
  /** Flow 14b-II "Do not send notes" (set by the Administrative Officer or the Principal from a written instruction). The guardian is never told. */
  notesBlocked?: { reason: string; letterRef?: string; by: string; byPersonId: string; at: number };
  /** Flow 15c-1 "No access to results" (P12): the guardian sees no result, report card or result message of the children of the family. Set when the Principal approves; the other guardian is never told. */
  resultsBlocked?: { reason: string; letterRef?: string; by: string; byPersonId: string; at: number };
  /** Flow 14a-4: when this guardian accepted the first-use chat notice (CH23). Not accepted: absent. */
  chatNoticeAt?: number;
}

/** A person authorised to collect the child (gate security, flow 17). */
export interface PickupPersonRecord {
  id: string;
  familyId: string;
  name: string;
  relation: string;
  mobile: string;
  idProof: string;
  photoName?: string;
  /** yyyy-mm-dd */
  validTill: string;
}

export interface StudentRecord {
  id: string;
  orgId: string;
  schoolId: string;
  familyId: string;
  /** Unique in the school, never reused (BR-12-02). */
  admissionNo: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: StudentGender;
  /** yyyy-mm-dd */
  dob: string;
  /** Only the file name is kept in the demo. */
  photoName?: string;
  bloodGroup?: string;
  category?: string;
  religion?: string;
  motherTongue?: string;
  nationality: string;
  medium: Medium;
  cwsn?: string;
  bpl: boolean;
  rte: boolean;
  /** Aadhaar is never stored in full here; a real backend encrypts it. */
  aadhaarLast4?: string;
  pen?: string;
  apaarId?: string;
  apaarStatus: ApaarStatus;
  previousSchool?: string;
  /** yyyy-mm-dd */
  joinedOn: string;
  status: StudentStatus;
  statusDate?: string;
  statusReason?: string;
  medicalAlert?: string;
  currentAddress: AddressRecord;
  /** null: same as the current address. */
  permanentAddress: AddressRecord | null;
  importJobId?: string;
  createdBy: string;
  createdAt: number;
}

export interface EnrolmentDivisionSpell {
  divisionId: string | null;
  /** yyyy-mm-dd */
  from: string;
  to?: string;
  /** Why the student moved into this division (a move of a student who was already in a division). */
  reason?: string;
}

/** One row per student per academic year. History is never overwritten (BR-12-03). */
export interface EnrolmentRecord {
  id: string;
  schoolId: string;
  studentId: string;
  yearId: string;
  classId: string;
  /** Absent: not in a division yet. */
  divisionId?: string;
  roll?: number;
  status: StudentStatus;
  /** yyyy-mm-dd, the day this enrolment started. */
  from: string;
  to?: string;
  reason?: string;
  /** Kept in this division by a person: automatic placing and balancing never move it. */
  pinned?: boolean;
  divisions: EnrolmentDivisionSpell[];
}

export interface StudentDocumentRecord {
  id: string;
  studentId: string;
  type: StudentDocType;
  fileName: string;
  size: number;
  version: number;
  status: Exclude<StudentDocStatus, 'missing'>;
  uploadedBy: string;
  uploadedAt: number;
  verifiedBy?: string;
  verifiedAt?: number;
  /** Set when "not matching the original" sent the paper back to Missing (the record is then deleted and the remark kept on the history). */
  remark?: string;
  previous: { fileName: string; uploadedAt: number; uploadedBy: string }[];
}

export interface StudentCorrectionRecord {
  id: string;
  schoolId: string;
  studentId: string;
  field: CorrectionField;
  oldValue: string;
  newValue: string;
  reason: string;
  documentName: string;
  status: CorrectionStatus;
  raisedByPersonId: string;
  raisedBy: string;
  raisedAt: number;
  decidedBy?: string;
  decidedByPersonId?: string;
  decidedAt?: number;
  decisionReason?: string;
}

/** One consent for one purpose (FR-12-16). Withdrawal removes the stored value. */
export interface StudentConsentRecord {
  id: string;
  studentId: string;
  guardianId: string;
  purpose: ConsentPurpose;
  method: ConsentMethod;
  /** yyyy-mm-dd */
  date: string;
  wordingVersion: string;
  scanName?: string;
  recordedBy: string;
  recordedAt: number;
  withdrawnAt?: number;
  withdrawnBy?: string;
}

/** The elective chosen in one group by one student for one year. */
export interface SubjectChoiceRecord {
  id: string;
  studentId: string;
  yearId: string;
  groupId: string;
  subjectIds: string[];
}

/** Roll list of one division: locked, confirmed by the class teacher, or reported. */
export interface DivisionRollRecord {
  divisionId: string;
  locked: boolean;
  lockedBy?: string;
  lockedAt?: number;
  confirmedBy?: string;
  confirmedAt?: number;
  unlockReason?: string;
  problem?: { note: string; by: string; at: number };
}

export interface RollSettingRecord {
  schoolId: string;
  rule: RollRule;
}

export interface ImportJobRecord {
  id: string;
  orgId: string;
  schoolId: string;
  yearId: string;
  type: 'students' | 'photos';
  fileName: string;
  /** Heading row and data rows of the file. Kept while the job is a Draft and after it, for the history. */
  headers: string[];
  rows: string[][];
  /** System field key to column index (null: not mapped). */
  mapping: Record<string, number | null>;
  consentConfirmed: boolean;
  consentConfirmedBy?: string;
  consentConfirmedAt?: number;
  status: ImportStatus;
  rowCount: number;
  imported?: number;
  linkedToFamilies?: number;
  failReason?: string;
  /** What the job created, for the roll back. */
  createdStudentIds: string[];
  createdFamilyIds: string[];
  runBy: string;
  runByPersonId: string;
  startedAt: number;
  finishedAt?: number;
  rolledBackAt?: number;
  rolledBackBy?: string;
  /** Draft only: when it expires (7 days). */
  expiresAt?: number;
  /** Admission numbers given by a job that was rolled back: never reused (BR-12-02). */
  retiredAdmissionNos?: string[];
  /** Photos job only: the students whose photo the job set. */
  photoStudentIds?: string[];
}

export interface RoomRecord {
  id: string;
  schoolId: string;
  name: string;
  type: RoomType;
  floor: string;
  capacity: number;
  canBeHome: boolean;
  status: RoomStatus;
}

/* ---------- flow 10: enquiries, registration, admission, RTE ---------- */

/** Season rules of one school (screen 16). One row per school. */
export interface AdmissionSettingsRecord {
  schoolId: string;
  /** The academic year the school is admitting for (Current or Upcoming); null until chosen. */
  yearId: string | null;
  /** Admissions open: the public link and online registration work only while this is on. */
  open: boolean;
  /** yyyy-mm-dd: age is counted on this day. */
  cutoffDate: string;
  /** Minimum age in whole years per entry class (class key). */
  minAge: Record<string, number>;
  /** Registration fee in rupees. 0 means no registration fee. */
  registrationFee: number;
  offerDays: number;
  /** Interaction is allowed from this class upwards; null means never. */
  interactionFromClass: ClassKey | null;
  /** The RTE entry class and percent of its seats (0 to 100, rounded down). */
  rteClass: ClassKey | null;
  rtePercent: number;
  /** Management quota seats per class key (absent means no limit set). */
  managementLimit: Record<string, number>;
  /** Document list with mandatory flag, per document type and classes. */
  docRules: DocRule[];
  /** Optional extras on the registration form. */
  extras: ExtraField[];
  visitSlotLimit: number;
  /** A follow-up overdue more than this many days is reported to the Administrative Officer and Principal. */
  escalationDays: number;
  updatedBy?: string;
  updatedAt?: number;
}

export interface FollowUpEntry {
  id: string;
  at: number;
  /** Staff display name. */
  by: string;
  note: string;
  /** Set when this entry moved the stage. */
  stageTo?: EnquiryStage;
  /** yyyy-mm-dd the next follow-up was set to. */
  nextFollowUp?: string;
}

export interface VisitEntry {
  id: string;
  /** yyyy-mm-dd, a working day. */
  date: string;
  slot: string;
  hostStaffId: string;
  status: VisitStatus;
  note?: string;
  bookedBy: string;
  bookedAt: number;
}

export interface EnquiryRecord {
  id: string;
  orgId: string;
  schoolId: string;
  /** The year the school was admitting for when this came in. */
  yearId: string | null;
  /** ENQ/26/0007: per school and season. */
  number: string;
  firstName: string;
  lastName: string;
  gender?: StudentGender;
  dob?: string;
  /** The entry class wanted. */
  classKey?: ClassKey;
  parentName: string;
  /** 10 digits. */
  mobile: string;
  channel: EnquiryChannel;
  source: string;
  referredBy?: string;
  note?: string;
  stage: EnquiryStage;
  /** Staff id (BOP-0004) of the owner. */
  ownerStaffId: string;
  /** yyyy-mm-dd; always set unless the stage is Lost or Registered (BR-14-03). */
  nextFollowUp?: string;
  lostReason?: string;
  lostNote?: string;
  /** Set once a registration is completed from this enquiry. */
  applicationId?: string;
  /** Public form consent line (online enquiries). */
  consent?: boolean;
  /** Tag of the shared link it came from (hoarding, ...). */
  linkTag?: string;
  followUps: FollowUpEntry[];
  visits: VisitEntry[];
  createdBy: string;
  createdAt: number;
}

export interface AppDocumentRecord {
  id: string;
  type: AdmissionDocType;
  mandatory: boolean;
  status: AppDocStatus;
  fileName?: string;
  size?: number;
  uploadedBy?: string;
  uploadedAt?: number;
  verifiedBy?: string;
  verifiedAt?: number;
  /** Reason shown to the parent when Rejected. */
  rejectReason?: string;
}

export interface InteractionRecord {
  /** yyyy-mm-dd and HH:mm. */
  date: string;
  time: string;
  mode: string;
  result?: string;
  remarks?: string;
  recordedBy?: string;
  recordedAt?: number;
}

export interface DecisionRecord {
  kind: DecisionKind;
  /** 'principal' decides every application; 'trustee' decides a management quota one after the Principal. */
  by: 'principal' | 'trustee';
  byName: string;
  at: number;
  note?: string;
  /** Out-of-order waitlist offer. */
  outOfOrder?: boolean;
  /** Offer terms chosen with an Approve; a management quota offer is sent with them once the Trustee approves. */
  terms?: { days: number; amount: number; language: OfferLanguage };
}

export interface OfferRecord {
  sentAt: number;
  /** yyyy-mm-dd. */
  validUntil: string;
  days: number;
  amount: number;
  language: OfferLanguage;
  status: OfferStatus;
  extendedBy?: string;
  /** Payment of the admission fee, when the parent or the desk records it. */
  paid?: { mode: PayMode; reference: string; at: number; by: string };
}

export interface RegFeeRecord {
  amount: number;
  mode: PayMode;
  reference: string;
  /** REG/26/0007: never edited or deleted (BR-14-09). */
  receiptNo: string;
  collectedBy: string;
  at: number;
  status: 'received' | 'cancel_requested' | 'cancelled';
  cancel?: { requestedBy: string; /** Person id of the maker: the decision is never theirs (Q1). */ requestedById?: string; reason: string; at: number; decidedBy?: string; decidedAt?: number; approved?: boolean; decisionNote?: string };
}

export interface TimelineEntry {
  at: number;
  by: string;
  text: string;
}

export interface WaitlistEntry {
  /** Epoch ms when the child was put on the waitlist. */
  since: number;
  reason: string;
}

export interface ApplicationRecord {
  id: string;
  orgId: string;
  schoolId: string;
  yearId: string;
  /** APP/26/0007. */
  number: string;
  enquiryId?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: StudentGender;
  dob: string;
  classKey: ClassKey;
  medium: Medium;
  previousSchool?: { name: string; classKey?: string; tcNo?: string };
  father?: { name: string; mobile: string; occupation?: string };
  mother?: { name: string; mobile: string; occupation?: string };
  guardian?: { name: string; mobile: string; relation?: string };
  /** The mobile of the primary contact: the parent link, OTP and family match. */
  mobile: string;
  address: { line1: string; area?: string; city: string; state: string; pin: string };
  source: string;
  /** Values of the optional extras the school switched on. */
  extras: Record<string, string>;
  /** Consent line ticked for the extras that need it. */
  extrasConsent?: boolean;
  ageCheck: { status: AgeStatus; years: number; months: number; minYears: number; cutoff: string };
  ageRelaxation?: { reason: string; decided?: 'granted' | 'refused'; decidedBy?: string; decidedAt?: number };
  quota: Quota;
  fee?: RegFeeRecord;
  stage: ApplicationStage;
  /** Why the application left the pipeline: rejected, withdrawn or expired. */
  closedReason?: string;
  documents: AppDocumentRecord[];
  interaction?: InteractionRecord;
  decisions: DecisionRecord[];
  waitlist?: WaitlistEntry;
  offer?: OfferRecord;
  /** Set when admission is confirmed (flow 9 student). */
  admission?: { studentId: string; admissionNo: string; divisionId: string; at: number; by: string };
  /** RTE list import this came from. */
  rteImportId?: string;
  rteAllotmentNo?: string;
  /** Opaque token of the parent links (registration, documents, offer): no login for a parent. */
  token: string;
  timeline: TimelineEntry[];
  createdBy: string;
  createdAt: number;
}

export interface RteImportRecord {
  id: string;
  orgId: string;
  schoolId: string;
  yearId: string;
  round: number;
  fileName: string;
  rowCount: number;
  added: number;
  skipped: number;
  importedBy: string;
  importedAt: number;
}

/* ---------- flow 11: fees, concessions and approvals (money in paise) ---------- */

/** A bank account that receives money. The main account has no prefix of its own: receipts use each school's prefix. */
export interface FeeAccountRecord {
  id: string;
  orgId: string;
  holder: string;
  shortName: string;
  bank: string;
  accountNo: string;
  ifsc: string;
  pan: string;
  /** Empty for the main account. Fixed after the first receipt (BR-17-09). */
  prefix: string;
  main: boolean;
  lastNo: number;
  active: boolean;
  createdBy: string;
  createdAt: number;
}

export interface FeeHeadRecord {
  id: string;
  orgId: string;
  name: string;
  code: string;
  type: HeadType;
  billing: HeadBilling;
  accountId: string;
  refundable: boolean;
  active: boolean;
  /** Made with the Trust: cannot be edited or deleted. */
  system: boolean;
  createdBy: string;
  createdAt: number;
}

export interface StructureAmountRecord {
  headId: string;
  category: FeeCategory;
  /** Paise per year. */
  amount: number;
}

export interface StructureHistoryEntry {
  at: number;
  by: string;
  text: string;
}

export interface FeeStructureRecord {
  id: string;
  orgId: string;
  schoolId: string;
  yearId: string;
  name: string;
  /** Class ids of that year. A class is in one live structure per year (BR-17-06). */
  classIds: string[];
  plan: InstalmentPlan;
  frcApplies: boolean;
  /** Paise: the FRC-approved annual fee. */
  frcAmount?: number;
  frcOrder?: string;
  status: StructureStatus;
  /** 1 for the first structure, +1 for each revision of the same series. */
  version: number;
  /** Id of version 1: the series every revision belongs to. */
  seriesId: string;
  amounts: StructureAmountRecord[];
  instalments: InstalmentDraft[];
  /** Revision: the first instalment (1-based) the new amounts apply from, and why. */
  effectiveFrom?: number;
  revisionReason?: string;
  preparedById: string;
  preparedBy: string;
  /** Open request while the structure is in review. */
  requestId?: string;
  returnNote?: string;
  approvedAt?: number;
  history: StructureHistoryEntry[];
  createdAt: number;
  updatedAt: number;
}

export type FeeItemSource = 'structure' | 'service' | 'adhoc' | 'opening' | 'fine';

export interface FeeItemRecord {
  id: string;
  studentId: string;
  yearId: string;
  headId: string;
  /** 1-based instalment number; 0 for an opening balance. */
  instalment: number;
  /** Only for items that do not come from a structure instalment (an opening balance). */
  label?: string;
  /** Paise before concessions. Negative: an opening advance. */
  amount: number;
  /** Paise taken off by concessions. */
  concession: number;
  /** Absent when there are none (keeps the stored table small). */
  concessions?: ConcessionLine[];
  paid: number;
  due: string;
  source: FeeItemSource;
  structureId?: string;
  /** Opening dues batch. */
  batchId?: string;
  /** Request that gave the item a concession or created it. */
  requestId?: string;
  /** Flow 11b: the service enrolment that created this item. */
  enrolmentId?: string;
  /** Flow 12a: paise refunded out of what was paid (a caution deposit). The balance does not change. */
  refunded?: number;
}

/** Money kept for a student and set against the next due (a lowered paid instalment, a late concession). */
export interface FeeCreditRecord {
  id: string;
  studentId: string;
  yearId: string;
  amount: number;
  reason: string;
  /** 'admission_advance': money paid before a structure existed, set against the Admission fee once billed (Q5). */
  kind?: 'admission_advance';
  at: number;
}

/** Fee-only facts about a student (visible to fee roles only). */
/** Flow 11b: one choice of a service with its fee (paise per month, or once). */
export interface ServiceOptionRecord {
  id: string;
  label: string;
  fee: number;
}

/** Flow 11b: an optional service a school sells (transport, lunch, hostel). Switched off, never deleted. */
export interface ServiceRecord {
  id: string;
  orgId: string;
  schoolId: string;
  name: string;
  description: string;
  departmentId: string;
  /** Fee head of type Optional service; its account receives the money. */
  headId: string;
  billing: 'monthly' | 'one-time';
  /** An Active enrolment makes the child a boarder (the Boarder amounts of the structure apply). */
  boarding: boolean;
  offered: boolean;
  options: ServiceOptionRecord[];
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

/** Flow 11b: a child on a service. A changed option is a new row (the old one ends the month before). */
export interface ServiceEnrolmentRecord {
  id: string;
  orgId: string;
  schoolId: string;
  serviceId: string;
  optionId: string;
  studentId: string;
  yearId: string;
  /** First and last month billed, "2026-10". */
  from: string;
  to: string;
  status: 'Requested' | 'Active' | 'Stopped' | 'Rejected';
  enteredBy: string;
  enteredAt: number;
  stoppedBy?: string;
  stoppedAt?: number;
  reason?: string;
  /** The row this one replaced when the option was changed. */
  previousId?: string;
}

/** Flow 12a: one line of a receipt, the money put against a fee item. */
export interface ReceiptLineRecord {
  itemId: string;
  headId: string;
  /** What the line pays, "Term 1" or "Opening balance". */
  period: string;
  /** Paise. */
  amount: number;
  /** Paise refunded from this line later. */
  refunded: number;
}

/** Flow 12a: a numbered receipt of one receiving account for one child. Never edited or deleted (R1). */
export interface ReceiptRecord {
  id: string;
  orgId: string;
  schoolId: string;
  yearId: string;
  accountId: string;
  paymentId: string;
  studentId: string;
  /** BOP/26/000123 */
  no: string;
  at: number;
  mode: PayMode | 'Online';
  reference: string;
  chequeId?: string;
  remark: string;
  lines: ReceiptLineRecord[];
  /** Paise credited to items: money received plus credit used. */
  total: number;
  /** Paise of the total that came from the student's credit. */
  creditUsed: number;
  balanceAfter: number;
  status: 'Valid' | 'Cancel requested' | 'Cancelled' | 'Cheque bounced';
  collectedBy: string;
  collectedById: string;
  printed: number;
  sentTo?: string;
  cancel?: { requestId: string; requestedBy: string; requestedById: string; reason: string; at: number; decidedBy?: string; decidedAt?: number; note?: string; approved?: boolean };
}

/** Flow 12a: the act of paying. One payment can make several receipts (an account per head, a child per receipt). */
export interface PaymentRecord {
  id: string;
  orgId: string;
  schoolId: string;
  studentIds: string[];
  /** Paise credited to items. */
  total: number;
  /** Paise that came in through the mode (total less credit used). */
  received: number;
  mode: PayMode | 'Online';
  reference: string;
  source: 'Counter' | 'Parent web' | 'Gateway callback';
  /** A repeat of the same key is answered with the first result. */
  key: string;
  receiptIds: string[];
  by: string;
  byId: string;
  at: number;
}

/** Flow 12a: append-only money events of a child. Billed and Concession rows are worked out when read. */
export interface LedgerEntryRecord {
  id: string;
  studentId: string;
  yearId: string;
  at: number;
  kind: 'Billed' | 'Concession' | 'Receipt' | 'Cancelled receipt' | 'Refund' | 'Credit added' | 'Credit used' | 'Charge' | 'Fine' | 'Waiver' | 'Cheque bounced';
  detail: string;
  /** Paise as shown: plus or minus. */
  amount: number;
  /** Paise change of the balance due (credit rows change none). */
  effect: number;
  ref?: { kind: 'receipt' | 'request'; id: string };
  by: string;
}

export interface ChequeRecord {
  id: string;
  orgId: string;
  schoolId: string;
  studentId: string;
  receiptId: string;
  number: string;
  bank: string;
  /** YYYY-MM-DD */
  date: string;
  amount: number;
  status: 'Received' | 'Deposited' | 'Cleared' | 'Bounced';
  receivedAt: number;
  receivedBy: string;
  depositedOn?: string;
  clearedOn?: string;
  bouncedOn?: string;
  bounceReason?: string;
  bounceNote?: string;
  /** Paise charged for the bounce (0 when the switch was off). */
  bounceCharge?: number;
}

/** Flow 12b: a school's late fine rule (one row per school; created with the defaults when first read). */
export interface FineRuleRecord extends FineRule {
  id: string;
  orgId: string;
  schoolId: string;
  updatedBy?: string;
  updatedAt?: number;
}

/** Flow 12b: a school's reminder steps and channels, and when the schedule last ran. */
export interface ReminderScheduleRecord {
  id: string;
  orgId: string;
  schoolId: string;
  steps: ReminderStep[];
  channels: ChannelSetting[];
  lastRunAt?: number;
  lastRunBy?: string;
  updatedBy?: string;
  updatedAt?: number;
}

/** Flow 12b: what was sent, skipped or printed for a child. Never edited or deleted. */
export interface ReminderLogRecord {
  id: string;
  orgId: string;
  schoolId: string;
  studentId: string;
  at: number;
  kind: LogKind;
  /** Days from the due date for a Scheduled reminder. */
  step?: number;
  channel: LogChannel;
  result: 'Sent' | 'Skipped';
  reason?: string;
  /** Paise overdue (or about to be due) at that time. */
  amount: number;
  /** child|due|step for each step this entry covers, so a step is sent once. */
  keys: string[];
  by: string;
}

/** Flow 12c: one online payment attempt by a parent (the simulated gateway's "order"). Never deleted. */
export interface GatewayOrderRecord {
  id: string;
  orgId: string;
  schoolId: string;
  yearId: string;
  personId: string;
  mobile: string;
  studentIds: string[];
  /** The lines as the parent saw them: paying `pay` (the whole balance) on an item whose balance was `balance`. */
  lines: { itemId: string; studentId: string; pay: number; balance: number }[];
  /** Paise. */
  amount: number;
  /** Paise the gateway keeps (the school pays it). */
  fee: number;
  method: PayMethod | null;
  status: OrderStatus;
  /** What the gateway holds, apart from what Campusly has been told: a delayed confirmation leaves this paid while the status is Pending. */
  gateway: GatewayState;
  /** Gateway order number, like order_8KxQ2mT4pLw9. */
  gatewayRef: string;
  /** The secret in the gateway page address. */
  token: string;
  /** Gateway payment id, set when the gateway captured the money. */
  paymentRef?: string;
  paymentId?: string;
  failReason?: string;
  /** Masked UPI id or the bank picked on the gateway page. Never card data. */
  detail?: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  paidAt?: number;
  timeline: { at: number; text: string }[];
}

/** Flow 12c: one confirmation the gateway sent. Never edited; only `parked` changes when the Accountant resolves it. */
export interface WebhookRecord {
  id: string;
  orgId: string;
  schoolId: string;
  orderId: string | null;
  event: WebhookEvent;
  paymentRef: string;
  /** Paise the gateway reported. */
  amount: number;
  payloadHash: string;
  signatureOk: boolean;
  receivedAt: number;
  handledAt: number | null;
  result: WebhookResult;
  note: string;
  parked?: { reason: string; status: 'Open' | 'Resolved'; note?: string; by?: string; at?: number; applied?: boolean };
}

/** Flow 12c: which methods a school accepts online. */
export interface GatewaySettingsRecord {
  orgId: string;
  schoolId: string;
  enabled: boolean;
  methods: Record<PayMethod, boolean>;
  feePayer: FeePayer;
  updatedBy: string | null;
  updatedAt: number | null;
}

export interface DayCloseRecord {
  id: string;
  orgId: string;
  schoolId: string;
  /** YYYY-MM-DD */
  date: string;
  status: 'Open' | 'Closed';
  /** Paise by mode at the time of closing. */
  totals: Partial<Record<string, number>>;
  counted: number;
  difference: number;
  remark: string;
  closedBy?: string;
  closedAt?: number;
  reopenedBy?: string;
  reopenedAt?: number;
  reopenReason?: string;
}

export interface RefundRecord {
  id: string;
  orgId: string;
  schoolId: string;
  studentId: string;
  yearId: string;
  /** A paid line (item) or the student's credit. */
  source: 'line' | 'credit';
  receiptId?: string;
  itemId?: string;
  amount: number;
  reason: string;
  mode: 'Cash' | 'Bank transfer' | 'Cheque';
  holder?: string;
  accountNo?: string;
  ifsc?: string;
  payee?: string;
  requestId: string;
  status: 'Requested' | 'Approved' | 'Paid' | 'Rejected' | 'Withdrawn';
  paidOn?: string;
  paidBy?: string;
  reference?: string;
  createdBy: string;
  createdAt: number;
}

/** Last number issued per receipt series (main account: per school and year; other accounts: per account and year). */
export interface ReceiptSeqRecord {
  key: string;
  last: number;
}

export interface FeeCategoryRecord {
  studentId: string;
  staffWard: boolean;
  staffId?: string;
  updatedBy: string;
  updatedAt: number;
}

export interface OpeningRowRecord {
  admissionNo: string;
  studentId: string;
  amount: number;
  belongsTo: string;
  remarks?: string;
}

export interface OpeningBatchRecord {
  id: string;
  orgId: string;
  schoolId: string;
  yearId: string;
  fileName: string;
  rows: OpeningRowRecord[];
  skipped: number;
  replaced: number;
  status: 'Imported' | 'Reversed';
  reversalRequestId?: string;
  importedBy: string;
  importedAt: number;
}

export interface ConcessionRuleRecord {
  id: string;
  orgId: string;
  type: ConcessionType;
  enabled: boolean;
  /** Percent for the automatic rules; hand-granted types carry their value on each grant. */
  percent: number;
  headIds: string[];
  /** Automatic rules apply without a request; the others need an approved one. */
  automatic: boolean;
  note: string;
  updatedBy: string;
  updatedAt: number;
}

export interface StudentConcessionRecord {
  id: string;
  orgId: string;
  schoolId: string;
  studentId: string;
  yearId: string;
  type: HandType;
  percent?: number;
  /** Paise. */
  fixed?: number;
  headIds: string[];
  source: FundSource;
  scheme?: string;
  reference?: string;
  reason: string;
  docs: { name: string; size: number }[];
  status: ConcessionStatus;
  requestId: string;
  /** Paise: rupee value for the rest of the year, which is what the request is judged on. */
  value: number;
  createdBy: string;
  createdAt: number;
  decidedAt?: number;
  endedAt?: number;
  endedReason?: string;
  /** Ended: the first instalment that no longer has the concession (1-based). */
  endedFrom?: number;
}

export interface ApprovalMatrixRecord {
  orgId: string;
  rows: MatrixRow[];
  updatedBy: string;
  updatedAt: number;
}

export interface RequestHistoryEntry {
  id: string;
  kind: HistoryKind;
  actorId: string;
  actorName: string;
  note?: string;
  /** Name of the person a delegate acted for. */
  onBehalfOf?: string;
  otpUsed?: boolean;
  /** Approver role the request moved to, when a step finished. */
  movedTo?: ApproverRole;
  at: number;
}

export interface ApprovalRequestRecord {
  id: string;
  orgId: string;
  /** The running number inside the Trust: REQ-0007 is 7. */
  seq: number;
  action: string;
  schoolId: string;
  /** The record this is about: 'structure', 'concession', 'rule', 'opening_batch' and so on. */
  recordKind: string;
  recordId: string;
  amount: number;
  title: string;
  detail: string;
  attachments: { name: string; size: number }[];
  makerId: string;
  makerName: string;
  /** The role that decides this request, taken from the matrix when it was raised (BR-21-03). */
  approverRole: ApproverRole;
  /** Flow 13: the people who may decide the current step (a reporting head); empty or absent means the role decides. */
  approverIds?: string[];
  /** Flow 13: the steps of a chain and the one the request is at. Absent for single-step requests. */
  steps?: ChainStep[];
  stepIndex?: number;
  status: RequestStatus;
  /** Values the action needs when it is applied (for example the rule change, or `step: 'review'` for a structure's first step). */
  payload?: Record<string, unknown>;
  /** Set once, when the approved change was applied (apply-once). */
  appliedAt?: number;
  history: RequestHistoryEntry[];
  /** Start of the current wait: raised, or the last reply or step. */
  waitingSince: number;
  createdAt: number;
  updatedAt: number;
}

export interface DelegationRecord {
  id: string;
  orgId: string;
  /** Set for a Principal's delegation to a Vice Principal. */
  schoolId?: string;
  role: ApproverRole;
  fromId: string;
  toId: string;
  /** yyyy-mm-dd. */
  until: string;
  enabled: boolean;
  createdAt: number;
}

/* ---------- flow 13a: staff leave ---------- */

export interface LeaveTypeRecord extends LeaveTypeFacts {
  id: string;
  orgId: string;
  schoolId: string;
}

export interface LeavePolicyRecord extends PolicyRow {
  id: string;
  schoolId: string;
}

/** One row per school. `saved` stays false until HR saves, so the screen can say the values are the starter ones. */
export interface LeaveSettingsRecord extends LeaveSettingsFacts {
  schoolId: string;
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
}

/** Created when first needed; only what differs from the default is kept. */
export interface LeaveProfileRecord {
  staffId: string;
  schoolId: string;
  /** Leave category picked by HR instead of the designation's teaching flag. */
  category?: StaffCategory;
  /** A person (not a staff code) who decides the first step instead of the one found from the designation. */
  approverPersonId?: string;
  note?: string;
  updatedBy?: string;
  updatedAt?: number;
}

/** Never edited or deleted: a correction is a new entry. `days` is signed. */
export interface LeaveLedgerRecord {
  id: string;
  schoolId: string;
  staffId: string;
  typeCode: string;
  yearId: string;
  kind: LedgerKind;
  days: number;
  /** An application number, a request number or a note about where the entry came from. */
  ref: string;
  reason?: string;
  by: string;
  at: number;
  /** Makes an automatic entry happen once (credit for a month, carry forward). */
  key?: string;
}

export interface LeavePartRecord {
  typeCode: string;
  from: string;
  to: string;
  half: HalfDay;
  days: number;
}

/* ---------- flow 13b: student attendance ---------- */

/** Rules of a school (the defaults) with a cut-off override per class group. Created the first time they are read. */
export interface AttendanceRulesRecord {
  schoolId: string;
  rules: AttendanceRules;
  overrides: { group: AttendanceGroup; cutoff: string }[];
  /** False until a person saves them: starter values. */
  saved: boolean;
  /** Demo school only: the day and 5-minute slot the demo punches were last topped up to. */
  demoKey?: string;
  updatedBy: string | null;
  updatedAt: number | null;
}

/** No change is allowed in a register dated on or before `until` (all classes when classId is null). */
export interface AttendanceFreezeRecord {
  id: string;
  schoolId: string;
  classId: string | null;
  until: string;
  reason: string;
  byName: string;
  at: number;
}

/** An exception row of a register. Present has no row. */
export interface AttendanceEntryRecord {
  studentId: string;
  status: EntryStatus;
  remark?: string;
  arrivedAt?: string;
  /** The approved leave behind a Leave row, or the "after" leave that explains an Absent row (13c). */
  leaveId?: string;
  /** An Absent day covered by an approved explanation: it stays Absent in the percentage (R29). */
  explained?: boolean;
}

export interface AttendanceHistoryRecord {
  id: string;
  studentId: string;
  /** The status before ('N' = not marked yet, which reads as Present on screen) and after. */
  from: DayStatus;
  to: DayStatus;
  byName: string;
  role: string;
  at: number;
  kind: AttHistoryKind;
  reason?: string;
  requestNo?: string;
}

/** One register per division and date (daily mode). Only the exceptions are stored. */
export interface AttendanceRegisterRecord {
  id: string;
  schoolId: string;
  yearId: string;
  divisionId: string;
  date: string;
  /** Students on the list when it was first saved. */
  total: number;
  entries: AttendanceEntryRecord[];
  markedBy: { personId: string; name: string; kind: MarkerKind };
  markedAt: number;
  markedLate: boolean;
  changedAfterCutoff: boolean;
  corrected: boolean;
  version: number;
  clientRequestId?: string;
  history: AttendanceHistoryRecord[];
}

/**
 * One register per division, date and period (13f), only for a group the rules switched to period-wise attendance. Only the exceptions are stored.
 * The first period of the day also writes the daily register, so alerts, follow-ups and the daily percentage keep working.
 */
export interface AttendancePeriodRegisterRecord {
  id: string;
  schoolId: string;
  yearId: string;
  divisionId: string;
  date: string;
  /** P1, P2 ... as in the timetable. */
  slot: string;
  subjectId: string;
  /** The teacher the timetable gives the period to. */
  staffId: string | null;
  /** Period time, HH:MM. */
  start: string;
  end: string;
  /** True for the first teaching period of the division on the date: it also feeds the daily register. */
  first: boolean;
  /** Students on the list when it was first saved. */
  total: number;
  entries: AttendanceEntryRecord[];
  markedBy: { personId: string; name: string; kind: MarkerKind };
  markedAt: number;
  version: number;
  clientRequestId?: string;
}

/** Totals before the first register of a school that starts in the middle of a year (added to the percentage). */
export interface AttendanceOpeningRecord {
  studentId: string;
  yearId: string;
  asOf: string;
  marked: number;
  absent: number;
  leave: number;
  half: number;
  late: number;
}

/** One import of opening totals (13f), kept to show the last import and what it replaced. */
export interface AttendanceOpeningBatchRecord {
  id: string;
  schoolId: string;
  yearId: string;
  fileName: string;
  rows: number;
  /** Rows that replaced an earlier opening row of the same student. */
  replaced: number;
  importedBy: string;
  importedAt: number;
}

export interface AttendanceCorrectionLineRecord {
  studentId: string;
  from: DayStatus;
  to: DayStatus;
  remark?: string;
}

/** The record behind an approvals request of action attendance_correction. */
export interface AttendanceCorrectionRecord {
  id: string;
  schoolId: string;
  divisionId: string;
  date: string;
  kind: CorrectionKind;
  lines: AttendanceCorrectionLineRecord[];
  reason: string;
  requestId: string;
  raisedBy: string;
  raisedByName: string;
  createdAt: number;
  /** The approved leave behind a leave_conversion correction (13c). */
  leaveId?: string;
}

/** A student leave application (13c). Not an approvals request: the parent is the maker and the teacher decides. */
export interface StudentLeaveRecord {
  id: string;
  schoolId: string;
  yearId: string;
  seq: number;
  /** LVR/26/0001 */
  no: string;
  studentId: string;
  /** The division of the child when it was asked. */
  divisionId: string;
  kind: LeaveKind;
  from: string;
  to: string;
  workingDays: number;
  reasonType: ReasonType;
  reason: string;
  attachments: { name: string; size: number }[];
  requestedBy: { kind: 'guardian' | 'staff'; id: string; name: string; relation: string };
  channel: LeaveChannel;
  /** The date of the call or letter, when a staff member recorded it. */
  receivedOn: string | null;
  status: StudentLeaveStatus;
  step: LeaveStep;
  long: boolean;
  document: DocumentState;
  /** Who decided each step and what they wrote. */
  decisions: { step: LeaveStep; decision: 'approved' | 'rejected'; byId: string; byName: string; at: number; note: string }[];
  cancelled: { byName: string; at: number; note: string } | null;
  /** Register conversions and explained days raised when it was approved: shown in the Decide result. */
  effects: { leaveDays: number; explainedDays: number; conversions: number } | null;
  createdAt: number;
}

export interface AttendanceFollowupRecord {
  id: string;
  schoolId: string;
  yearId: string;
  studentId: string;
  divisionId: string;
  /** The first date of the run of absent days. */
  since: string;
  days: number;
  level: FollowupLevel;
  status: FollowupStatus;
  closedReason: FollowupCloseReason | null;
  notes: { id: string; text: string; outcome: CallOutcome; byName: string; at: number }[];
  ownerName: string | null;
  createdAt: number;
  escalatedAt: number | null;
  /** The level the Principal was last told about. */
  toldLevel: FollowupLevel;
  closedAt: number | null;
}

/** One message to a guardian about attendance: the record behind the Absent alerts screen. */
export interface AttendanceAlertRecord {
  id: string;
  schoolId: string;
  kind: AlertKind;
  date: string;
  divisionId: string;
  studentId: string;
  guardianId: string;
  guardianName: string;
  mobile: string;
  queuedAt: number;
  dueAt: number;
  status: AlertStatus;
  channel: AlertChannel | null;
  sentAt: number | null;
  runId: string | null;
  /** Why it was not delivered or cancelled. */
  note: string;
  /** The status the child was corrected to, for a correction message. */
  text: string;
}

export interface AttendanceAlertRunRecord {
  id: string;
  schoolId: string;
  date: string;
  at: number;
  by: string;
  sent: number;
  whatsapp: number;
  sms: number;
  notDelivered: number;
}

/** The last low-attendance message of a child, so the same state is not sent again for 14 days. */
export interface AttendanceLowNoticeRecord {
  studentId: string;
  state: 'watch' | 'below';
  at: number;
}

export interface LeaveApplicationRecord {
  id: string;
  orgId: string;
  schoolId: string;
  yearId: string;
  /** Running number per school and year. */
  seq: number;
  no: string;
  staffId: string;
  /** The person of the staff record, for who-is-away checks. */
  staffPersonId: string;
  parts: LeavePartRecord[];
  from: string;
  to: string;
  days: number;
  reason: string;
  contact?: string;
  expectedDelivery?: string;
  livingChildren?: number;
  attachments: { name: string; size: number }[];
  /** Sick leave: the certificate is promised within 3 days of returning. */
  docDueBy?: string;
  status: LeaveStatus;
  requestId: string;
  appliedLate: boolean;
  onBehalf?: { byPersonId: string; byName: string; reason: string };
  /** The last day the person was away, when they came back early (shortened). */
  endedOn?: string;
  cancel?: { byName: string; at: number; reason: string; recall: boolean };
  createdBy: string;
  createdAt: number;
  decidedAt?: number;
}

/* ---------- flow 13d: staff attendance ---------- */

/** A shift (3h): applies to a category or to named staff; the one with the latest effective date on or before a day is used. */
export interface ShiftRecord {
  id: string;
  schoolId: string;
  name: string;
  /** Teaching or Non-teaching; null when the shift is for named staff only. */
  category: StaffCategory | null;
  /** Staff codes of named staff (they win over a category). */
  staffIds: string[];
  facts: ShiftFacts;
  late: LateRuleFacts;
  /** yyyy-mm-dd: a change never recalculates earlier days (R43). */
  effectiveFrom: string;
  createdAt: number;
}

/** Settings of staff attendance for a school: campus, punch rules, regularisation limits, month close day. */
export interface StaffAttSettingsRecord {
  schoolId: string;
  facts: StaffAttSettingsFacts;
  /** The first date attendance is kept from: earlier days show nothing. */
  startsOn: string;
  /** False until a person saves them: starter values. */
  saved: boolean;
  /** Demo school only: the day and 5-minute slot the demo punches were last topped up to. */
  demoKey?: string;
  updatedBy: string;
  updatedAt: number;
}

export type PunchSource = 'biometric' | 'app' | 'offline' | 'regularised' | 'manual';
export type PunchDirection = 'in' | 'out' | 'unknown';
export type PunchReview = 'none' | 'needs_review' | 'accepted' | 'rejected';

/** A raw punch. Never edited or deleted (R36). */
export interface StaffPunchRecord {
  id: string;
  schoolId: string;
  /** Null for a device user nobody is mapped to. */
  staffId: string | null;
  /** yyyy-mm-dd (IST) and the minutes since midnight, with the seconds. */
  date: string;
  minutes: number;
  seconds: number;
  direction: PunchDirection;
  source: PunchSource;
  deviceId?: string;
  deviceUserId?: string;
  distanceM?: number;
  flags?: string[];
  review: PunchReview;
  /** When the server got it, for an offline or imported punch. */
  receivedAt: number;
  enteredBy?: string;
  reason?: string;
  importId?: string;
  regularisationId?: string;
}

export interface BiometricDeviceRecord {
  id: string;
  schoolId: string;
  name: string;
  brand: string;
  model: string;
  serial: string;
  location: string;
  lastImportAt: number | null;
  status: 'Active' | 'Off';
}

export interface DeviceUserRecord {
  id: string;
  schoolId: string;
  deviceId: string;
  deviceUserId: string;
  staffId: string;
}

export interface PunchImportRecord {
  id: string;
  schoolId: string;
  deviceId: string;
  fileName: string;
  rows: number;
  saved: number;
  unmapped: number;
  duplicates: number;
  by: string;
  at: number;
}

/** HR marked a staff day Absent (R40.4); Undo keeps the row and sets `undoneAt`. */
export interface StaffAbsentMarkRecord {
  id: string;
  schoolId: string;
  staffId: string;
  date: string;
  reason: string;
  by: string;
  at: number;
  undoneAt?: number;
  undoneBy?: string;
  undoReason?: string;
}

export type StaffReqStatus = 'Pending' | 'Approved' | 'Rejected' | 'Withdrawn';

/** A missed-punch request (3k). */
export interface RegularisationRecord {
  id: string;
  schoolId: string;
  staffId: string;
  personId: string;
  date: string;
  inTime: string | null;
  outTime: string | null;
  reason: string;
  requestId: string;
  status: StaffReqStatus;
  createdAt: number;
  decidedAt?: number;
}

/** A waiver of late marks (3l): the marks it covers are listed when it is raised. */
export interface LateWaiverRecord {
  id: string;
  schoolId: string;
  reason: string;
  /** Every (staff, date) late mark it covers. */
  marks: { staffId: string; date: string }[];
  requestId: string;
  status: StaffReqStatus;
  createdBy: string;
  createdByName: string;
  createdAt: number;
}

/** One late-rule deduction posted for a person in a month (R42); `restoredAt` is set when a waiver took it back. */
export interface LateDeductionRecord {
  id: string;
  schoolId: string;
  staffId: string;
  month: string;
  n: number;
  effect: 'cl' | 'lwp';
  ledgerId?: string;
  at: number;
  restoredAt?: number;
}

/** A month of staff attendance: Locked by HR (R45). A month with no row is Open. */
export interface AttendanceMonthRecord {
  id: string;
  schoolId: string;
  month: string;
  status: 'Open' | 'Locked';
  /** HR keeps it open past the cut-off day. */
  keepOpen: boolean;
  reopenedCount: number;
  lockedBy?: string;
  lockedAt?: number;
  reopenRequestId?: string;
}

/* ---------- flow 13e: proxy and substitution ---------- */

/** Proxy rules of a school (3o). Created with the starter values the first time they are read. */
export interface ProxyRulesRecord {
  schoolId: string;
  rules: ProxyRules;
  saved: boolean;
  updatedBy: string;
  updatedAt: number;
  /** Demo school only: the day the demo duty, absence and proxies were last made for. */
  demoKey?: string;
  /** Clock jobs (run when a proxy screen is read): the school day the evening-before notice was last sent for. */
  eveningSentFor?: string;
  /** The day the morning notice and the "absence list ready" message were last sent. */
  morningSentFor?: string;
  /** Need keys already warned about as "period still open" (only today's are kept). */
  openAlerted?: string[];
  /** When the sheet of a date was last shared (ms), so the sheet can say "Revised hh:mm" after a later change. */
  sheetSharedAt?: Record<string, number>;
}

/** A person who is never asked to take a proxy for a while (3o). Designation defaults live in the rules. */
export interface ProxyExemptionRecord {
  id: string;
  schoolId: string;
  staffId: string;
  reason: string;
  from: string;
  to?: string;
  by: string;
  at: number;
}

/** Time a teacher is on duty away from class (exam duty, training); it makes them away for those periods (R46). */
export interface OnDutyEntryRecord {
  id: string;
  schoolId: string;
  staffId: string;
  from: string;
  to: string;
  /** 'day' for the whole day, or the slot labels covered. */
  periods: 'day' | string[];
  kind: OnDutyKind;
  reason: string;
  by: string;
  at: number;
  removedAt?: number;
  /** Flow 15a-3: set on the entry a published exam duty made (`examId:date:staffId`). Flow 13e cannot remove it (409 MANAGED_BY_EXAM). */
  examDutyKey?: string;
  examId?: string;
}

/** The substitution row (3n): one need of one division on one date and who covers it. Needs themselves are derived. */
export interface SubstitutionRecord {
  id: string;
  schoolId: string;
  date: string;
  divisionId: string;
  /** P3, Z1, E1, REG or DAY. */
  slot: string;
  start: string;
  end: string;
  subjectId: string | null;
  /** Elective block: the subject of the absent teacher is the one that needs cover. */
  blockId?: string;
  absentStaffId: string;
  source: AwaySource;
  cover: CoverType;
  /** The substitute when the cover is a Teacher, or the supervisor of a fallback. */
  substituteId: string | null;
  /** Merge: the division the class joins. */
  receivingDivisionId?: string;
  status: SubStatus;
  /** Why the row needs attention (Substitute is away, Cannot take, Time changed, Teacher has arrived, Leave cancelled). */
  attention?: string;
  overrideReason?: string;
  cannotTake?: { reason: CannotTakeReason; text?: string; at: number };
  /** Assigned after the period had started. */
  late: boolean;
  notifiedAt: number | null;
  revisedAt: number | null;
  /** Allowance rate in paise frozen when the row was made (0 when the allowance is off). */
  ratePaise: number;
  by: string;
  at: number;
  removedAt?: number;
  removedBy?: string;
  removeReason?: string;
}

/** The allowance of one month, sent for approval (R60). Rows are the snapshot at the time of sending. */
export interface ProxyAllowanceRecord {
  id: string;
  schoolId: string;
  month: string;
  status: AllowanceStatus;
  requestId?: string;
  rows: { staffId: string; periods: number; free: number; paidPeriods: number; amountPaise: number }[];
  totalPaise: number;
  sentBy: string;
  sentAt: number;
}

/* ---------- flow 14a-1: circulars, staff notices, message credits ---------- */

/** Communication rules of a school (one row); `saved` is false until the Principal saves. */
export interface CommunicationRulesRecord {
  schoolId: string;
  rules: CommunicationRulesDto;
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
}

/** Message credits of a school: a counter with a ledger (one WhatsApp or SMS attempt is one credit). */
export interface MessageCreditsRecord {
  schoolId: string;
  balance: number;
  granted: number;
  periodStart: string;
  periodEnd: string;
  warnAt: number;
  ledger: CreditLedgerRowDto[];
}

export interface CircularStepRecord {
  key: StepKey;
  dueAt: number;
  doneAt: number | null;
  sent: number;
  failed: number;
  /** The due time was moved to the end of quiet hours. */
  held: boolean;
  /** Due, but credits ran out part way: the next release continues. */
  waitingForCredits?: boolean;
}

/** A circular, a poll or consent form (14a-2), or a staff notice. A sent circular is never edited. */
export interface CircularRecord {
  id: string;
  schoolId: string;
  yearId: string;
  seq: number;
  /** CIR/26/0004 */
  number: string;
  kind: CircularKind;
  title: string;
  body: string;
  audience: { type: AudienceType; ids: string[] };
  audienceLabel: string;
  /** The audience as it was when the circular went out (D3): families for parents, staff ids for a staff notice. */
  familyIds: string[];
  staffIds: string[];
  guardians: number;
  channels: CircularChannel[];
  emergency: boolean;
  urgent: boolean;
  attachments: AttachmentDto[];
  senderPersonId: string;
  senderName: string;
  senderRole: string;
  status: CircularStatus;
  createdAt: number;
  /** Time it went to parents (the approval time for a teacher circular); null while it was never sent. */
  sentAt: number | null;
  requestId?: string;
  returnedReason?: string;
  withdrawnReason?: string;
  withdrawnBy?: string;
  withdrawnAt?: number;
  correctsId?: string;
  calendarEntryId?: string;
  estimated: number;
  used: number;
  steps: CircularStepRecord[];
  history: { at: number; text: string }[];
  clientRequestId: string;
  approverRemindedAt?: number;
  creditsOverTold?: boolean;
  /** Poll or consent form (14a-2) only: the options, the closing and the children of a consent form. */
  form?: CircularFormRecord;
}

/** The form part of a poll or consent form. It closes at the end of `closesOn`, or at `closedAt` when someone closes it early. Never reopened. */
export interface CircularFormRecord {
  /** Poll options as written; empty for a consent form (the two fixed answers). */
  options: string[];
  /** yyyy-mm-dd */
  closesOn: string;
  closedAt: number | null;
  closedBy: string | null;
  /** Consent form: the children of the audience when it went out (they stay when a child leaves or changes division). Empty for a poll. */
  studentIds: string[];
}

/** One answer given for a family (poll) or a child (consent form). The mobile is kept for the school and is never sent in a DTO. */
export interface CircularResponseEntry {
  /** An option text (poll) or `consent` / `no_consent`. */
  answer: string;
  guardianId: string;
  guardianName: string;
  relation: string;
  mobile: string;
  at: number;
  source: 'app' | 'office';
  /** Office only: the date written on the slip, the file name of the scan, who recorded it. */
  receivedOn?: string;
  scanName?: string;
  recordedBy?: string;
}

/** The answers of one family (poll) or one child (consent form). Append only: the latest entry stands, staff cannot edit any of it. */
export interface CircularResponseRecord {
  circularId: string;
  familyId: string;
  /** Consent form only. */
  studentId?: string;
  history: CircularResponseEntry[];
}

/** One row per family (or per staff member) per circular, the first time it was opened (BR-29-09). */
export interface CircularReadRecord {
  circularId: string;
  /** Absent for a staff read. */
  familyId?: string;
  /** Staff notices only. */
  staffId?: string;
  guardianId?: string;
  channel: CircularChannel;
  at: number;
}

/** One row per guardian for each paid or email attempt that was made (the app step needs no row). */
export interface CircularDeliveryRecord {
  circularId: string;
  familyId: string;
  guardianId: string;
  channel: 'whatsapp' | 'sms' | 'email';
  step: 'first' | 'wait' | 'reminder';
  status: 'delivered' | 'failed';
  /** Failed only: why (R17). The link token of /c/:token is worked out again from the owner and the guardian (`tokenOf`), not stored. */
  reason?: 'no_whatsapp' | 'no_number';
  at: number;
}


/* ---------- flow 14b-I: homework, classwork and the Diary rules ---------- */

/** Diary rules of a school (one row, made on first read); `saved` is false until the Principal or the Administrative Officer saves. */
export interface DiaryRulesRecord {
  schoolId: string;
  rules: DiaryRulesDto;
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
}

/** One upload of a child, kept when a newer one replaces it. */
export interface HomeworkSubmissionVersion {
  files: SubmissionFileDto[];
  submittedAt: number;
  late: boolean;
  status: SubmissionStatus;
  remark: string | null;
  reviewedAt: number | null;
}

/** The current row of a child for a homework; earlier uploads are in `history`. A submission is never deleted. */
export interface HomeworkSubmissionRecord {
  studentId: string;
  uploadedBy: 'guardian' | 'student';
  guardianId?: string;
  uploadedByName: string;
  files: SubmissionFileDto[];
  submittedAt: number;
  late: boolean;
  status: SubmissionStatus;
  remark: string | null;
  reviewedBy: string | null;
  reviewedAt: number | null;
  history: HomeworkSubmissionVersion[];
  clientRequestId?: string;
}

export interface HomeworkHistoryRecord {
  at: number;
  by: string;
  kind: 'edit' | 'withdraw';
  before: { title: string; instructions: string; dueDate: string | null; attachments: HomeworkAttachmentDto[] };
  reason: string | null;
}

/** One homework or classwork for one division and subject (SRS `homework`). Seen marks and submissions are embedded to keep the saved database small (D6). */
export interface HomeworkRecord {
  id: string;
  schoolId: string;
  yearId: string;
  divisionId: string;
  subjectId: string;
  type: HomeworkType;
  title: string;
  instructions: string;
  dueDate: string | null;
  taughtOn: string | null;
  slot: string | null;
  online: boolean;
  attachments: HomeworkAttachmentDto[];
  postedByPersonId: string;
  postedByStaffId: string | null;
  postedByName: string;
  postedAt: number;
  /** The author held the pair only as a covering teacher of the date. */
  cover: boolean;
  clientRequestId: string;
  clientSubmittedAt?: number;
  status: HomeworkStatus;
  editedAt: number | null;
  /** Students who could see it when posted. */
  students: number;
  batchId: string;
  /** Reserved for 14c. */
  syllabusTopicId?: string;
  /** Guardians told when it was posted (App). */
  notified: number;
  history: HomeworkHistoryRecord[];
  /** One tuple per child that has seen it: [studentId, guardianId of the guardian who opened it, at]. */
  seen: [string, string, number][];
  submissions: HomeworkSubmissionRecord[];
  withdrawnReason?: string;
  withdrawnBy?: string;
  withdrawnAt?: number;
}

/** Last time a family opened the Diary of a child (3.7); one row per student. */
export interface DiaryVisitRecord {
  studentId: string;
  guardianId: string;
  at: number;
}

/* ---------- flow 14b-II: notes to parents ---------- */

/** One guardian who got the note (built when it was Sent, less any with "Do not send notes"). The mobile is never kept here. */
export interface NoteRecipientRecord {
  guardianId: string;
  channel: NoteChannel;
  status: NoteRecipientStatus;
  deliveredAt: number | null;
  readAt: number | null;
}

/** An acknowledgement: a guardian's button or reply, or the class teacher's phone record. Never removed. */
export interface NoteAckRecord {
  guardianId: string | null;
  at: number;
  source: NoteAckSource;
  /** Phone only: the class teacher who recorded the call. */
  recordedBy?: string;
  remark?: string;
  clientRequestId?: string;
}

export interface NoteReplyRecord {
  id: string;
  side: NoteReplySide;
  /** The teacher's person id or the guardian's id. */
  authorId: string;
  name: string;
  text: string;
  sentAt: number;
  held: boolean;
  clientRequestId?: string;
}

export interface NoteHistoryRecord {
  at: number;
  by: string;
  kind: NoteHistoryKind;
  reason?: string;
  before?: { category: NoteCategory; text: string };
}

/** One note about one child. Recipients, acknowledgements, replies and history are embedded (D6, the saved database is small). */
export interface NoteRecord {
  id: string;
  schoolId: string;
  yearId: string;
  seq: number;
  studentId: string;
  /** The division the child was in when the note was written. */
  divisionId: string;
  writerPersonId: string;
  writerStaffId: string | null;
  writerName: string;
  createdAt: number;
  category: NoteCategory;
  /** The final text (`{n}` already replaced); empty for a voice-only note. */
  text: string;
  language: NoteLanguage;
  voice: NoteVoiceDto | null;
  /** Copied from the rules at writing (and again when it is sent again). */
  needsApproval: boolean;
  status: NoteStatus;
  /** The open or last approvals request (id, not the number). */
  requestId?: string;
  returnedReason?: string;
  approvedBy?: string;
  approvedAt?: number;
  withdrawnReason?: string;
  withdrawnBy?: string;
  withdrawnAt?: number;
  sentAt: number | null;
  batchId: string;
  clientRequestId: string;
  recipients: NoteRecipientRecord[];
  acks: NoteAckRecord[];
  replies: NoteReplyRecord[];
  /** The one reminder (WhatsApp then SMS) went out for a note not seen. */
  reminderSent?: boolean;
  history: NoteHistoryRecord[];
}

export interface NoteTemplateRecord {
  id: string;
  schoolId: string;
  category: NoteCategory;
  language: NoteLanguage;
  text: string;
  active: boolean;
  updatedAt: number | null;
  updatedBy: string | null;
  clientRequestId?: string;
}

/* ---------- flow 14c-1: syllabus, planned dates, locks, date-change requests ---------- */

export interface SyllabusOutcomeRecord {
  id: string;
  code: string;
  text: string;
  topicIds: string[];
}

export interface SyllabusTopicRecord {
  id: string;
  name: string;
  status: NodeStatus;
}

export interface SyllabusChapterRecord {
  id: string;
  name: string;
  periods: number | null;
  status: NodeStatus;
  dropReason: string | null;
  droppedBy: string | null;
  droppedAt: number | null;
  topics: SyllabusTopicRecord[];
  outcomes: SyllabusOutcomeRecord[];
}

export interface SyllabusUnitRecord {
  id: string;
  name: string;
  termId: string | null;
  chapters: SyllabusChapterRecord[];
}

/** One syllabus of one year, class, stream and subject. The tree is embedded (D9 asked for separate tables; one record keeps the saved database small). */
export interface SyllabusRecord {
  id: string;
  schoolId: string;
  yearId: string;
  classId: string;
  /** Stream key of Classes 11 and 12, else "". */
  stream: string;
  subjectId: string;
  status: SyllabusStatus;
  source: SyllabusSource;
  sourceName: string | null;
  /** 1 once published; one more for each saved batch of changes. */
  version: number;
  units: SyllabusUnitRecord[];
  createdBy: string;
  createdByPersonId: string;
  createdAt: number;
  publishedBy: string | null;
  publishedAt: number | null;
  clientRequestId: string;
}

/** Append-only change log of a syllabus (3.7). */
export interface SyllabusChangeRecord {
  id: string;
  syllabusId: string;
  version: number;
  kind: SyllabusChangeKind;
  detail: string;
  reason: string | null;
  by: string;
  at: number;
  divisionsWithProgress: number;
}

/** The dates, order and "Not for this division" of one chapter for one division. A row exists once someone saved something for it. */
export interface ChapterPlanRecord {
  syllabusId: string;
  divisionId: string;
  subjectId: string;
  chapterId: string;
  start: string | null;
  end: string | null;
  /** Position in this division's order. Used only when the division has its own order (`own`). */
  order: number;
  /** The division has an order of its own (R15); else it follows the class order. Set on every row of the division-subject. */
  own: boolean;
  excluded: boolean;
  excludeReason: string | null;
  setBy: string | null;
  setAt: number | null;
  /** Warning keys the person confirmed with this save. */
  acknowledged: string[];
  history: PlanHistoryRowDto[];
}

/** A lock of the planned dates of a class-subject for a term (or the whole year when `termId` is null). */
export interface PlanLockRecord {
  id: string;
  schoolId: string;
  yearId: string;
  classId: string;
  stream: string;
  subjectId: string;
  termId: string | null;
  lockedBy: string;
  lockedAt: number;
}

export interface PlanRequestRecord {
  id: string;
  schoolId: string;
  yearId: string;
  seq: number;
  /** PCR/26/0004 */
  number: string;
  divisionId: string;
  subjectId: string;
  chapterId: string;
  oldStart: string | null;
  oldEnd: string | null;
  newStart: string;
  newEnd: string;
  reason: string;
  raisedByPersonId: string;
  raisedByName: string;
  raisedAt: number;
  status: PlanRequestStatus;
  decidedByPersonId: string | null;
  decidedBy: string | null;
  decidedAt: number | null;
  note: string | null;
  clientRequestId: string;
}

/** Syllabus settings of a school: a row exists once the Principal has saved. */
export interface SyllabusSettingsRecord {
  schoolId: string;
  settings: SyllabusSettingsDto;
  updatedBy: string;
  updatedAt: number;
}

/* ---------- flow 14c-2: ticks, alerts and the daily check ---------- */

/** One tick of a topic (or of a chapter that has no topic, `topicId` null). Never deleted: an undo sets `undone`. */
export interface TopicProgressRecord {
  id: string;
  schoolId: string;
  syllabusId: string;
  divisionId: string;
  subjectId: string;
  chapterId: string;
  topicId: string | null;
  /** The date the teaching was completed on. */
  completedOn: string;
  /** When it was recorded (epoch ms). */
  at: number;
  byPersonId: string;
  by: string;
  byKind: 'teacher' | 'office';
  /** The reason of an office correction. */
  reason?: string;
  bySubstitute: boolean;
  substituteName?: string;
  /** Rows made by one press of Done share the group. */
  group: string;
  /** The row was made by Done on the chapter (the activity list shows one line). */
  viaChapter?: boolean;
  clientRequestId: string;
  clientTickedAt?: number;
  undone: boolean;
  undoneBy?: string;
  undoneByPersonId?: string;
  undoneByKind?: 'teacher' | 'office';
  undoneAt?: number;
  undoReason?: string;
  /** The undo was of the whole chapter. */
  undoneViaChapter?: boolean;
}

/** One alert or daily summary sent (brief 3.9): what makes "not again for 7 days unless the lag grew" possible. */
export interface SyllabusAlertRecord {
  id: string;
  schoolId: string;
  kind: SyllabusAlertKind;
  /** The check day the alert was sent for. */
  date: string;
  divisionId: string | null;
  subjectId: string | null;
  personId: string;
  lag: number | null;
  message: string;
  queuedAt: number;
  sentAt: number | null;
  /** 14c-3: the Monday of the plan week, for `plan_reminder_1`, `plan_reminder_2` and `plan_not_submitted`. */
  week?: string;
  /** 14c-3: classes of the teacher's blocks, on the plan alerts sent to a teacher, so a Coordinator sees the alerts of own scope. */
  classKeys?: string[];
}

export interface SyllabusRunRecord {
  id: string;
  schoolId: string;
  date: string;
  runAt: number;
  triggeredBy: 'system' | 'person';
  triggeredByName: string;
  rowsChecked: number;
  behind: number;
  alertsSent: number;
  summariesSent: number;
  remindersSent: number;
  notSubmittedSent: number;
  noTeacher: { divisionLabel: string; classLabel: string; subjectName: string }[];
  noPlan: { divisionLabel: string; classLabel: string; subjectName: string }[];
}

/* ---------- flow 14c-3: weekly lesson plans ---------- */

/** One block of a plan: one division-subject. */
export interface LessonPlanLineRecord {
  /** `${divisionId}:${subjectId}` */
  key: string;
  divisionId: string;
  subjectId: string;
  chapterId: string | null;
  topic: string;
  method: string;
  activity: string;
  homework: string;
  noClass: boolean;
  noClassReason: NoClassReason | null;
}

/** One plan of one teacher and one week. `lines` is the working copy: the Draft, or the sent lines of a Submitted or Approved plan. */
export interface LessonPlanRecord {
  id: string;
  schoolId: string;
  yearId: string;
  seq: number;
  /** LP/26/0012 */
  number: string;
  staffId: string;
  personId: string;
  /** Monday of the week. */
  week: string;
  status: LessonPlanStatus;
  /** Null for a Draft; one more for each Submit and each save of a Submitted plan. */
  version: number | null;
  late: boolean;
  submittedAt: number | null;
  firstSubmittedAt: number | null;
  reviewedByPersonId: string | null;
  reviewedBy: string | null;
  reviewerRole: string | null;
  reviewedAt: number | null;
  reviewedVersion: number | null;
  remark: string | null;
  lines: LessonPlanLineRecord[];
  createdAt: number;
  updatedAt: number;
  /** The last request ids of the teacher's saves (a request sent twice is saved once). */
  requestIds: string[];
}

/** Append-only history of a plan: every sent version with its lines, and every decision. */
export interface LessonPlanVersionRecord {
  id: string;
  planId: string;
  schoolId: string;
  /** The version the row belongs to; a decision row carries the version it was made on. */
  version: number | null;
  action: LessonPlanAction;
  byPersonId: string;
  by: string;
  byRole: string;
  at: number;
  remark: string | null;
  /** The lines of the version (empty for a decision row). */
  lines: LessonPlanLineRecord[];
  requestId?: string;
}

/* ---------- flow 14a-3: the school calendar ---------- */

export type CalendarHistoryKind = CalendarChangeKind | 'created' | 'edited' | 'shown' | 'hidden' | 'linked';

/** The "Date changed" or "Cancelled" tag parents see for 14 days (set only when parents were told). */
export interface CalendarTagRecord {
  kind: CalendarChangeKind;
  text: string;
  at: number;
  oldFrom?: string;
  oldTo?: string;
}

/** One date on the school calendar: typed here (`own`), a copy of Flow 6 holiday or event rows (`sourceIds`), or fed by a later flow (`exam`, `ptm`). */
export interface CalendarEntryRecord {
  id: string;
  schoolId: string;
  yearId: string;
  title: string;
  type: CalendarType;
  source: Exclude<CalendarSource, 'deadline'>;
  sourceIds: string[];
  from: string;
  to: string;
  /** Empty: all classes. */
  classIds: string[];
  showToParents: boolean;
  everShown: boolean;
  status: 'active' | 'cancelled';
  cancelReason?: string;
  cancelledAt?: number;
  /** A person name, or "System" for a Flow 6 removal. */
  cancelledBy?: string;
  note: string;
  circularId?: string;
  remind: boolean;
  /** The `from` date the reminder was sent for. */
  reminderFor?: string;
  seriesId?: string;
  /** Starts at 1, +1 on every change. */
  version: number;
  previousFrom?: string;
  previousTo?: string;
  tag?: CalendarTagRecord;
  /** The clientRequestId of the last write (a repeated key is saved once). */
  requestId?: string;
  createdBy: string;
  createdAt: number;
  updatedBy?: string;
  updatedAt?: number;
  history: { at: number; by: string; text: string; kind: CalendarHistoryKind }[];
}

/** One message to families about an entry. The counts are kept; no row per guardian (the saved demo database is already large). */
export interface CalendarNoticeRecord {
  id: string;
  entryId: string;
  schoolId: string;
  kind: CalendarChangeKind;
  at: number;
  text: string;
  oldFrom?: string;
  oldTo?: string;
  /** The classes the families were worked out for (empty: all classes). */
  classIds: string[];
  families: number;
  guardians: number;
  whatsApp: number;
  sms: number;
  short: number;
  /** Epoch ms: the WhatsApp and SMS copies wait for the end of quiet hours. */
  heldUntil?: number;
  released: boolean;
}

/* ---------- flow 14a-4: parent-teacher chat ---------- */

/** One report on one message (CH14). The reported person never sees it (CH17). */
export interface ChatReportRecord {
  /** Guardian id (parent side) or staff code (teacher side). */
  byPersonId: string;
  side: ChatSide;
  reason: string;
  at: number;
  resolved?: boolean;
  resolvedByPersonId?: string;
  resolvedAt?: number;
  note?: string;
}

/** A message is a record and is never changed after it is sent; only delivery, reading and reports are added. */
export interface ChatMessageRecord {
  id: string;
  side: ChatSide;
  /** Guardian id (parent side) or staff code (teacher side). */
  personId: string;
  text: string;
  sentAt: number;
  /** Set while the message waits for the end of the quiet hours; kept after delivery. */
  heldUntil?: number;
  /** When the other side could see it. Absent while held. */
  deliveredAt?: number;
  /** When any person of the other side opened it. */
  readAt?: number;
  requestId: string;
  reports?: ChatReportRecord[];
}

/** One child, one teacher, one school year (CH1). `state` is not stored except Closed; read only is worked out at every read. */
export interface ChatThreadRecord {
  id: string;
  schoolId: string;
  yearId: string;
  studentId: string;
  familyId: string;
  staffId: string;
  /** The role as at the start of the thread. */
  teacherRole: ChatTeacherRole;
  startedBy: ChatSide;
  startedByPersonId: string;
  startedAt: number;
  closed?: { byPersonId: string; byName: string; at: number; reason: string };
  lastMessageAt?: number;
  /** The WhatsApp or SMS note was already sent for the current unread run of the parent side (cleared when the family opens the thread). */
  fallbackNotedAt?: number;
  messages: ChatMessageRecord[];
}

/** Who opened, closed, reopened, exported or resolved a chat, and why (CH19). Never carries message text. */
export interface ChatAccessRecord {
  id: string;
  schoolId: string;
  threadId: string;
  personId: string;
  personName: string;
  roleLabel: string;
  at: number;
  reason: string;
  action: 'opened' | 'closed' | 'reopened' | 'exported' | 'resolved';
  /** The clientRequestId of a close or a reopen (a repeated key is saved once). */
  requestId?: string;
}

/* ---------- flow 15a-1: exams, grading scales, term formulas, exam settings ---------- */

/** Exam settings and the named exam cell members of a school (one row per school, EX35, EX37). */
export interface ExamSettingsRecord {
  schoolId: string;
  values: ExamSettingsValues;
  members: { staffId: string; scope: { kind: ExamCellScopeKind; groupIds: string[] } }[];
  updatedBy: string;
  updatedAt: number;
}

/** A group of classes that share exams, a scale and formulas. Per school, not per year (EXD3). */
export interface ExamGroupRecord {
  id: string;
  schoolId: string;
  name: string;
  board: Board;
  classKeys: ClassKey[];
  noFormalExams: boolean;
}

export interface ExamComponentRecord {
  id: string;
  name: string;
  max: number;
  order: number;
  enteredBy: ComponentEnteredBy;
}

/** One subject of one class in an exam. Embedded in the exam; the id never changes (15a-2 hangs dates on it). */
export interface ExamPaperRecord {
  id: string;
  classId: string;
  stream: string;
  subjectId: string;
  kind: 'marks' | 'grade_only';
  alsoMarks: boolean;
  max: number;
  countsInTerm: boolean;
  components: ExamComponentRecord[];
  /** Written by 15a-2 (the date sheet); a dated paper makes the exam Scheduled. */
  date?: string;
  /** 15a-2: `HH:MM` school time. */
  start?: string;
  end?: string;
  reporting?: string;
  /** Room text up to 40 characters; empty or absent prints "own classroom". */
  room?: string;
  /** 15a-2: the chapters of the 14c syllabus (ids with the names kept) and free text, saved by the exam cell. */
  syllabus?: { chapters: { id: string; name: string }[]; text: string };
  /** 15a-2: a suggestion of the subject teacher that waits for the exam cell. */
  suggested?: { by: string; byName: string; at: number; chapters: { id: string; name: string }[]; text: string };
}

export interface ExamRecord {
  id: string;
  schoolId: string;
  yearId: string;
  name: string;
  type: ExamType;
  termId: string;
  groupId: string;
  classIds: string[];
  from: string | null;
  to: string | null;
  defaultMax: number;
  /** Written by 15b and 15c; absent means Planned or Scheduled. */
  stage?: 'marks_entry' | 'locked' | 'published';
  papers: ExamPaperRecord[];
  source: { kind: ExamSourceKind; text: string };
  reopen?: { by: string; at: number; reason: string };
  /** The clientRequestId of the call that created it (a repeated key is saved once). */
  requestId?: string;
  createdBy: string;
  createdAt: number;
  updatedBy: string;
  updatedAt: number;
}

/* ---------- flow 15a-2: date sheets, hall tickets, notices, jobs ---------- */

/** The publication of the date sheet of one exam and class (D8): Draft until the exam cell sends it, then Sent with a version. */
export interface ExamDateSheetRecord {
  id: string;
  schoolId: string;
  examId: string;
  classId: string;
  status: 'draft' | 'sent';
  /** 0 while Draft; 1 at the first send, plus one for every saved change after it (R22). */
  version: number;
  /** Two papers of one class may share a day when their times do not overlap (Q19). */
  allowTwo: boolean;
  sentBy?: string;
  sentAt?: number;
  families?: number;
  students?: number;
  /** The reason typed when the date sheet went out with less notice than the setting asks. */
  shortNoticeReason?: string;
  updatedAt: number;
}

/** One line of the change log of a sent date sheet (`schedule_changes`). */
export interface ExamChangeRecord {
  id: string;
  schoolId: string;
  examId: string;
  classId: string;
  paperId: string;
  subject: string;
  field: 'date' | 'start' | 'end' | 'reporting' | 'room' | 'syllabus' | 'added' | 'removed';
  old: string;
  new: string;
  by: string;
  at: number;
  /** The date sheet version this change made. */
  version: number;
  /** Families told (0 when the notice was not sent). */
  families: number;
  urgent: boolean;
  /** The hall ticket version made by this change, or null. */
  ticketVersion: number | null;
  reason?: string;
}

export interface HallTicketRecord {
  id: string;
  schoolId: string;
  examId: string;
  studentId: string;
  enrolmentId: string;
  classId: string;
  divisionId: string | null;
  /** The roll number at the time of generation (null: missing, the ticket is then not ready). */
  roll: number | null;
  version: number;
  /** 24 hex characters of the public check (D13). */
  token: string;
  status: 'current' | 'replaced';
  at: number;
  by: string;
  /** The seat text of each paper of a Final seating plan, by paper id ("Room 210, seat 23"): one ticket spans several sittings (15a-3, SD6). */
  seats?: Record<string, string>;
  log: { at: number; by: string; role: 'staff' | 'parent' | 'student'; kind: 'preview' | 'print' | 'download' }[];
}

/** A message to the families of a class about an exam (date sheet sent or changed, hall tickets, evening reminder). The app step is the Exams tab itself. */
export interface ExamNoticeRecord {
  id: string;
  schoolId: string;
  examId: string;
  classIds: string[];
  kind: 'sent' | 'changed' | 'ticket' | 'ticket_changed' | 'reminder' | 'postponed';
  at: number;
  text: string;
  smsText: string;
  urgent: boolean;
  families: number;
  guardians: number;
  students: number;
  whatsApp: number;
  sms: number;
  short: number;
  released: boolean;
  /** Quiet hours: the moment the WhatsApp and SMS copies go out. */
  heldUntil?: number;
  /** The date sheet version the notice is about (for "not opened yet"). */
  version: number;
  /** 15a-3: the notice goes to these families only (the evening reminder with a seat, a changed seat), not to the whole class. */
  familyIds?: string[];
}

/** A clock-driven job that ran: the evening reminder of a paper day (one per exam, class and day) or the late-send alert (one per exam and day). */
export interface ExamJobRecord {
  id: string;
  schoolId: string;
  kind: 'reminder' | 'late_alert';
  examId: string;
  classId: string;
  /** The paper day of a reminder; the alert day of a late alert. */
  date: string;
  at: number;
  count: number;
}

/** The app notice of a date sheet version was opened by a family (the read mark of R22, as in Flow 14). */
export interface ExamReadRecord {
  schoolId: string;
  examId: string;
  classId: string;
  familyId: string;
  version: number;
  at: number;
}

/* ---------- flow 15a-3: seating plans and invigilation duties ---------- */

/** The seating plan of one sitting of one exam (a sitting is derived from the date sheets and never stored; `sittingKey` is `2026-11-02_0900`). One live plan per (exam, sittingKey). */
export interface ExamSeatingPlanRecord {
  id: string;
  schoolId: string;
  examId: string;
  sittingKey: string;
  date: string;
  start: string;
  end: string;
  classIds: string[];
  /** The papers of the sitting when the plan was made: the seat text goes on these papers of the hall tickets. */
  paperIds: string[];
  status: 'draft' | 'final';
  /** 1 at the first plan, plus one for every regenerate. */
  version: number;
  mixMode: MixMode;
  seatMode: SeatMode;
  /** Compact tuples (the storage budget): `[studentId, seatNo]`, the seat number is null in `room_only` mode. */
  rooms: { roomId: string; name: string; capacity: number; seats: [string, number | null][] }[];
  madeBy: string;
  madeAt: number;
  finalBy?: string;
  finalAt?: number;
  /** The last 30 lines, oldest first. */
  log: { id: string; at: number; by: string; kind: SeatingLogKind; text: string }[];
  /** The key vanished from the date sheets: the plan left the board (kept as history). */
  droppedAt?: number;
  /** The last `clientRequestId`s of the writes on this plan (a repeated id is done once). */
  requestIds?: string[];
}

/** One invigilation duty slot: an invigilator of a room or a reserve of a sitting. `replaced` rows are history (the person who was replaced, a cancelled duty). */
export interface ExamDutyRecord {
  id: string;
  schoolId: string;
  examId: string;
  sittingKey: string;
  date: string;
  start: string;
  end: string;
  role: DutyRole;
  roomId: string | null;
  roomName: string | null;
  staffId: string | null;
  status: DutyStatus;
  /** Set by hand: kept by Generate in `fill` mode. */
  manual: boolean;
  /** The teacher was told (the first publish, or a change after it). */
  publishedAt?: number;
  replacesId?: string;
  replacedById?: string;
  note?: string;
  /** `staffId:date`: the evening reminder of that person and date went out. */
  reminderKey?: string;
  /** The Flow 13e On duty entry the duty is linked to. */
  onDutyId?: string;
  changedFrom?: { text: string; at: number };
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

/** A history line of an exam's duties, or a notice for a teacher (a changed or cancelled duty). At most 60 per exam. */
export interface ExamDutyEventRecord {
  id: string;
  schoolId: string;
  examId: string;
  at: number;
  by: string;
  text: string;
  kind: 'history' | 'notice';
  staffId?: string;
  requestId?: string;
}

export interface GradingBandRecord {
  label: string;
  from: number | null;
  to: number | null;
  point: number | null;
  description: string;
}

export interface GradingSchemeRecord {
  id: string;
  schoolId: string;
  yearId: string;
  name: string;
  type: GradingType;
  bands: GradingBandRecord[];
  passMark: number | null;
  groupIds: string[];
  source: { kind: 'preset' | 'own'; presetKey?: GradingPresetKey };
  version: number;
  status: SetupStatus;
  readyBy?: string;
  readyAt?: number;
  requestId?: string;
  createdBy: string;
  createdAt: number;
  updatedBy: string;
  updatedAt: number;
}

export interface TermFormulaLineRecord {
  id: string;
  source: FormulaSourceDto;
  contributes: number;
  bestOf: number | null;
}

export interface TermFormulaRecord {
  id: string;
  schoolId: string;
  yearId: string;
  groupId: string;
  kind: FormulaKind;
  termId: string | null;
  termTotal: number;
  roundTo: RoundTo;
  lines: TermFormulaLineRecord[];
  status: SetupStatus;
  readyBy?: string;
  readyAt?: number;
  version: number;
  updatedBy: string;
  updatedAt: number;
}

/* ---------- flow 15b-1: marks entry ---------- */

/** The marks settings of a school (one row per school, MD17); no row means the defaults. 15b-2 edits it. */
export interface MarksSettingsRecord {
  schoolId: string;
  values: MarksSettingsValues;
  updatedBy: string;
  updatedAt: number;
}

/** Marks entry opened for one class of one exam (MC18): a class is open when its row exists. */
export interface MarkOpenRecord {
  id: string;
  schoolId: string;
  yearId: string;
  examId: string;
  classId: string;
  openedAt: number;
  /** Person id. */
  openedBy: string;
  /** yyyy-mm-dd (school time). The roster day of an exam without dates. */
  openedOn: string;
  deadline: string;
  /** The deadlines before the current one, newest last. */
  deadlineHistory: { deadline: string; by: string; at: number; reason?: string }[];
  earlyReason?: string;
}

/** One cell: the value, when it was written (epoch ms), the revision of the sheet that wrote it and the person id. Kept per student and component id. */
export type MarkCellStore = [MarkValue, number, number, string];

/**
 * One mark sheet: exam, division, subject and part (D15). The owner and the status are never stored (MC2, MC5); the values are compact, one entry per
 * student that has at least one value.
 */
export interface MarkSheetRecord {
  id: string;
  schoolId: string;
  yearId: string;
  examId: string;
  classId: string;
  divisionId: string;
  subjectId: string;
  part: MarkSheetPart;
  paperId: string;
  submitted: boolean;
  /** Set by a send-back, cleared by the next submit; keeps the sheet a Draft when no value remains. */
  sentBackAt?: number;
  version: number;
  revision: number;
  /** Person id. */
  submittedBy: string | null;
  submittedAt: number | null;
  behalf?: { reason: string; byPersonId: string; forStaffId: string | null; at: number };
  firstSavedAt: number | null;
  lastSavedAt: number | null;
  /** Person id. */
  lastSavedBy: string | null;
  /** The staff id of the owner at the last write, null when nobody was allocated (the "Teacher changed" line, M31). */
  lastOwnerId: string | null;
  values: Record<string, Record<string, MarkCellStore>>;
  /** 15b-2: cells changed after the lock (student id, then component id): the first original value, who and when. */
  corrections?: Record<string, Record<string, { original: MarkValue; at: number; byName: string; requestId: string }>>;
}

/** 15b-2: the lock of one class of one exam (D18). A lock is active until `unlockedAt` is set; a later lock is a new row. */
export interface MarkLockRecord {
  id: string;
  schoolId: string;
  yearId: string;
  examId: string;
  classId: string;
  /** Person id. */
  lockedBy: string;
  lockedAt: number;
  unlockedBy?: string;
  unlockedAt?: number;
  unlockReason?: string;
}

/** 15b-2: grace given on one paper total (D20, 3.7). Kept apart from the entered cells; never deleted, a removal sets `removedAt`. */
export interface MarkGraceRecord {
  id: string;
  schoolId: string;
  yearId: string;
  examId: string;
  classId: string;
  divisionId: string;
  studentId: string;
  subjectId: string;
  paperId: string;
  /** The paper total when the grace was given. */
  originalMarks: number;
  grace: number;
  newMarks: number;
  /** The grace limit and the pass mark (in marks) at that time. */
  limitAtTime: number;
  passMarkAtTime: number;
  givenBy: string;
  givenAt: number;
  reason?: string;
  removedBy?: string;
  removedAt?: number;
  removeReason?: string;
}

/** Append only (3.9). */
export interface MarkHistoryRecord {
  id: string;
  schoolId: string;
  sheetId: string;
  at: number;
  byPersonId: string;
  byName: string;
  onBehalfOf: string | null;
  action: MarkHistoryAction;
  summary: string;
  /** At most 20 changed cells (M13). */
  cells: { studentId: string; componentId: string; oldValue: MarkValue; newValue: MarkValue }[];
  /** Changed cells in all (`cells` lists up to 20 of them). */
  changed: number;
  note: string | null;
  version: number;
  /** The revision of the sheet after the line (for "who else saved since", MD4). */
  revision: number;
}

export interface MarkImportRecord {
  id: string;
  schoolId: string;
  sheetId: string;
  fileName: string;
  rowsRead: number;
  rowsImported: number;
  /** The first 200 rejected rows. */
  rejected: { rowNumber: number; admissionNo: string; name: string; problem: string }[];
  rejectedCount: number;
  byPersonId: string;
  at: number;
}

/** One reminder sent (MC23); the key (person, exam, kind, day) stops a second one the same day. */
export interface MarkReminderRecord {
  id: string;
  schoolId: string;
  examId: string;
  kind: MarkReminderKind;
  personId: string;
  /** yyyy-mm-dd, school time. */
  day: string;
  at: number;
  /** Sheets named in the message. */
  sheets: number;
}

/** A `clientRequestId` and the first answer of the call (without the sheet, which is read again), so a repeat is saved once. */
export interface MarkRequestRecord {
  key: string;
  schoolId: string;
  at: number;
  answer: unknown;
}

/* ---------- flow 15c-1: results to parents ---------- */

/** "What parents see" of one school (3.1); absent until the Principal saves, then the defaults apply. */
export interface ResultSettingsRecord {
  schoolId: string;
  values: ResultSettingsValues;
  updatedBy: string | null;
  updatedAt: number | null;
}

/** The publication of one exam and one division (RSD2): created at the first send or publish, never deleted (C23). `requestNo` is read from the approvals request. */
export interface ResultPublicationRecord {
  id: string;
  schoolId: string;
  yearId: string;
  examId: string;
  classId: string;
  divisionId: string;
  status: ResultStatus;
  /** 0 before the first publish; 1 at the first publish, plus one for every publish after a withdrawal. */
  version: number;
  scheduledAt?: number;
  scheduledBy?: string;
  /** The Principal and the exam cell were told that a pending marks change holds this scheduled publish (once). */
  heldNotified?: boolean;
  requestId?: string;
  rejectedNote?: string;
  publishedAt?: number;
  publishedBy?: string;
  withdrawn?: { at: number; by: string; reason: string };
  /** Students counted at the last publish. */
  students: number;
  /** Guardians reached by the last publish (RSD11): no per-guardian rows are written. */
  delivery: { app: number; whatsapp: number; sms: number; held: number; failed: number; noReceiver: number };
}

export interface ResultRemarkRecord {
  schoolId: string;
  examId: string;
  studentId: string;
  subjectId: string;
  text: string;
  by: string;
  byId: string;
  at: number;
  /** The Principal corrected it after publishing. */
  corrected?: boolean;
}

/** One row per publication version, student and viewer (a guardian, or the student): first and last opened. */
export interface ResultViewRecord {
  publicationId: string;
  version: number;
  studentId: string;
  viewer: 'guardian' | 'student';
  viewerId: string;
  firstAt: number;
  lastAt: number;
}

export interface ResultAckRecord {
  publicationId: string;
  version: number;
  studentId: string;
  guardianId: string;
  method: 'app';
  at: number;
}

/** "Informed in person" or "Printed copy given", marked by staff with a date (P11). */
export interface ResultInformedRecord {
  publicationId: string;
  version: number;
  studentId: string;
  method: 'in_person' | 'printed';
  on: string;
  by: string;
  at: number;
}

export interface ResultReminderRecord {
  publicationId: string;
  version: number;
  studentId: string;
  familyId: string;
  on: string;
  at: number;
}

export interface ResultRecheckRecord {
  id: string;
  seq: number;
  schoolId: string;
  yearId: string;
  publicationId: string;
  version: number;
  examId: string;
  studentId: string;
  subjectId: string;
  guardianId: string;
  reason: string;
  raisedAt: number;
  status: 'open' | 'answered';
  reply?: string;
  /** Person ids. */
  answeredBy?: string;
  answeredAt?: number;
  assignedTo?: string;
  onBehalf: boolean;
  changeRequestId?: string;
  /** The day the overdue alert last counted this request. */
  alertedOn?: string;
}

export interface ResultCorrectionRecord {
  id: string;
  schoolId: string;
  publicationId: string;
  kind: 'mark' | 'remark';
  studentId: string;
  subjectId: string;
  oldText: string;
  newText: string;
  reason: string | null;
  requestId: string | null;
  by: string;
  at: number;
}

/** WhatsApp and SMS copies of a result message for a list of students, held for quiet hours (RS6, RS30). One row per publish, reminder, correction or withdrawal. */
export interface ResultNoticeRecord {
  id: string;
  schoolId: string;
  publicationId: string;
  version: number;
  kind: 'published' | 'republished' | 'reminder' | 'updated' | 'withdrawn' | 'recheck_answered';
  studentIds: string[];
  /** `recheck_answered`: the subject the WhatsApp text names. */
  subjectName?: string;
  /** Only guardians of these ids get it (a re-check answer goes to the guardian who asked). */
  guardianId?: string;
  at: number;
  heldUntil?: number;
  released: boolean;
}

/** The clock marker of the results jobs of one school (RSD9). */
export interface ResultJobRecord {
  schoolId: string;
  lastJobsAt: number;
  /** The day the overdue re-check alert was last sent. */
  overdueAlertOn: string | null;
}

export interface MockDb {
  version: number;
  people: PersonRecord[];
  orgs: OrgRecord[];
  schools: SchoolRecord[];
  assignments: AssignmentRecord[];
  sessions: SessionRecord[];
  challenges: ChallengeRecord[];
  invites: InviteRecord[];
  resets: ResetTokenRecord[];
  outbox: OutboxMessage[];
  events: SecurityEvent[];
  rates: RateRecord[];
  privacyNotice: { currentVersion: string; updatedOn: string };
  signups: SignupRecord[];
  drafts: DraftRecord[];
  /** Billing catalogue: slabs, perks, add-ons, settings and coupons. A setting of the platform console. */
  catalog: CatalogDto & { coupons: CouponDto[] };
  subscriptions: SubscriptionRecord[];
  invoices: InvoiceRecord[];
  enterpriseRequests: EnterpriseRequestRecord[];
  documents: DocumentRecord[];
  departments: DepartmentRecord[];
  designations: DesignationRecord[];
  staff: StaffRecord[];
  staffDocuments: StaffDocumentRecord[];
  corrections: CorrectionRecord[];
  leaders: LeaderRecord[];
  academicYears: AcademicYearRecord[];
  holidays: HolidayRecord[];
  schoolEvents: SchoolEventRecord[];
  classes: ClassRecord[];
  divisions: DivisionRecord[];
  subjects: SubjectRecord[];
  classSubjects: ClassSubjectRecord[];
  electiveGroups: ElectiveGroupRecord[];
  divisionOverrides: DivisionOverrideRecord[];
  rooms: RoomRecord[];
  classTeachers: ClassTeacherRecord[];
  subjectAllocations: SubjectAllocationRecord[];
  bellSchedules: BellScheduleRecord[];
  timetableRules: TimetableRulesRecord[];
  timetableVersions: TimetableVersionRecord[];
  timetableEntries: TimetableEntryRecord[];
  structureReady: StructureReadyRecord[];
  setupCopies: SetupCopyRecord[];
  families: FamilyRecord[];
  guardians: GuardianRecord[];
  pickupPersons: PickupPersonRecord[];
  students: StudentRecord[];
  enrolments: EnrolmentRecord[];
  studentDocuments: StudentDocumentRecord[];
  studentCorrections: StudentCorrectionRecord[];
  studentConsents: StudentConsentRecord[];
  subjectChoices: SubjectChoiceRecord[];
  divisionRolls: DivisionRollRecord[];
  rollSettings: RollSettingRecord[];
  importJobs: ImportJobRecord[];
  admissionSettings: AdmissionSettingsRecord[];
  enquiries: EnquiryRecord[];
  applications: ApplicationRecord[];
  rteImports: RteImportRecord[];
  feeAccounts: FeeAccountRecord[];
  feeHeads: FeeHeadRecord[];
  feeStructures: FeeStructureRecord[];
  feeItems: FeeItemRecord[];
  feeCredits: FeeCreditRecord[];
  feeCategories: FeeCategoryRecord[];
  openingBatches: OpeningBatchRecord[];
  concessionRules: ConcessionRuleRecord[];
  concessions: StudentConcessionRecord[];
  approvalMatrices: ApprovalMatrixRecord[];
  approvalRequests: ApprovalRequestRecord[];
  delegations: DelegationRecord[];
  services: ServiceRecord[];
  serviceEnrolments: ServiceEnrolmentRecord[];
  payments: PaymentRecord[];
  receipts: ReceiptRecord[];
  ledger: LedgerEntryRecord[];
  cheques: ChequeRecord[];
  dayCloses: DayCloseRecord[];
  fineRules: FineRuleRecord[];
  reminderSchedules: ReminderScheduleRecord[];
  reminderLog: ReminderLogRecord[];
  gatewayOrders: GatewayOrderRecord[];
  webhookLog: WebhookRecord[];
  gatewaySettings: GatewaySettingsRecord[];
  leaveTypes: LeaveTypeRecord[];
  leavePolicies: LeavePolicyRecord[];
  leaveSettings: LeaveSettingsRecord[];
  leaveProfiles: LeaveProfileRecord[];
  leaveLedger: LeaveLedgerRecord[];
  leaveApplications: LeaveApplicationRecord[];
  attendanceRules: AttendanceRulesRecord[];
  attendanceFreezes: AttendanceFreezeRecord[];
  attendanceRegisters: AttendanceRegisterRecord[];
  attendanceOpening: AttendanceOpeningRecord[];
  attendancePeriodRegisters: AttendancePeriodRegisterRecord[];
  attendanceOpeningBatches: AttendanceOpeningBatchRecord[];
  attendanceCorrections: AttendanceCorrectionRecord[];
  studentLeaves: StudentLeaveRecord[];
  attendanceFollowups: AttendanceFollowupRecord[];
  attendanceAlerts: AttendanceAlertRecord[];
  attendanceAlertRuns: AttendanceAlertRunRecord[];
  attendanceLowNotices: AttendanceLowNoticeRecord[];
  shifts: ShiftRecord[];
  staffAttSettings: StaffAttSettingsRecord[];
  staffPunches: StaffPunchRecord[];
  devices: BiometricDeviceRecord[];
  deviceUsers: DeviceUserRecord[];
  punchImports: PunchImportRecord[];
  staffAbsentMarks: StaffAbsentMarkRecord[];
  regularisations: RegularisationRecord[];
  lateWaivers: LateWaiverRecord[];
  lateDeductions: LateDeductionRecord[];
  attendanceMonths: AttendanceMonthRecord[];
  proxyRules: ProxyRulesRecord[];
  proxyExemptions: ProxyExemptionRecord[];
  onDutyEntries: OnDutyEntryRecord[];
  substitutions: SubstitutionRecord[];
  proxyAllowances: ProxyAllowanceRecord[];
  communicationRules: CommunicationRulesRecord[];
  messageCredits: MessageCreditsRecord[];
  circulars: CircularRecord[];
  circularReads: CircularReadRecord[];
  circularDeliveries: CircularDeliveryRecord[];
  circularResponses: CircularResponseRecord[];
  diaryRules: DiaryRulesRecord[];
  homework: HomeworkRecord[];
  diaryVisits: DiaryVisitRecord[];
  notes: NoteRecord[];
  noteTemplates: NoteTemplateRecord[];
  syllabi: SyllabusRecord[];
  syllabusChanges: SyllabusChangeRecord[];
  chapterPlans: ChapterPlanRecord[];
  planLocks: PlanLockRecord[];
  planChangeRequests: PlanRequestRecord[];
  syllabusSettings: SyllabusSettingsRecord[];
  topicProgress: TopicProgressRecord[];
  syllabusAlerts: SyllabusAlertRecord[];
  syllabusRuns: SyllabusRunRecord[];
  lessonPlans: LessonPlanRecord[];
  lessonPlanVersions: LessonPlanVersionRecord[];
  calendarEntries: CalendarEntryRecord[];
  calendarNotices: CalendarNoticeRecord[];
  chatThreads: ChatThreadRecord[];
  chatAccess: ChatAccessRecord[];
  examSettings: ExamSettingsRecord[];
  examGroups: ExamGroupRecord[];
  exams: ExamRecord[];
  gradingSchemes: GradingSchemeRecord[];
  termFormulas: TermFormulaRecord[];
  examDateSheets: ExamDateSheetRecord[];
  examChanges: ExamChangeRecord[];
  hallTickets: HallTicketRecord[];
  examSeatingPlans: ExamSeatingPlanRecord[];
  examDuties: ExamDutyRecord[];
  examDutyEvents: ExamDutyEventRecord[];
  examNotices: ExamNoticeRecord[];
  examJobs: ExamJobRecord[];
  examReads: ExamReadRecord[];
  marksSettings: MarksSettingsRecord[];
  markOpens: MarkOpenRecord[];
  markSheets: MarkSheetRecord[];
  markHistory: MarkHistoryRecord[];
  markImports: MarkImportRecord[];
  markReminders: MarkReminderRecord[];
  markRequests: MarkRequestRecord[];
  markLocks: MarkLockRecord[];
  markGrace: MarkGraceRecord[];
  resultSettings: ResultSettingsRecord[];
  resultPublications: ResultPublicationRecord[];
  resultRemarks: ResultRemarkRecord[];
  resultViews: ResultViewRecord[];
  resultAcks: ResultAckRecord[];
  resultInformed: ResultInformedRecord[];
  resultReminders: ResultReminderRecord[];
  resultRechecks: ResultRecheckRecord[];
  resultCorrections: ResultCorrectionRecord[];
  resultNotices: ResultNoticeRecord[];
  resultJobs: ResultJobRecord[];
  refunds: RefundRecord[];
  receiptSeqs: ReceiptSeqRecord[];
  /** Current version of the data processing agreement. */
  agreement: { currentVersion: string; updatedOn: string };
}

let db: MockDb | null = null;

/** True while a seed is being built: the seed must not write events or messages into the live database. */
export const seedState = { building: false };

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function load(): MockDb {
  return readStoredDb<MockDb>(storage(), DB_VERSION) ?? buildSeed();
}

export function getDb(): MockDb {
  if (!db) db = load();
  return db;
}

/** Call after every write. A refused save is reported to the shell (storageHealth); the in-memory DB keeps working. */
export function saveDb(): void {
  if (!db) return;
  writeStoredDb(storage(), db);
}

export function resetMockDb(): MockDb {
  db = buildSeed();
  saveDb();
  return db;
}

/** Test helper: the pristine seed, built once per minute and copied for each test (building it takes seconds, copying it milliseconds). */
let pristine: { minute: number; db: MockDb } | null = null;
let pristineBare: { minute: number; db: MockDb } | null = null;

/**
 * Test helper: start from the pristine seed without touching storage. `resultsDemo: false` starts from the seed without the Flow 15c-1 demo (Class 9 locked and not
 * published, the marks change of 15b-2 still waiting, no parent login for Class 9): for the tests of Flows 15a and 15b and the board tests of 15c-1, which need an
 * open Class 9. It is built once per minute like the normal one, so a file that uses both pays for two builds.
 */
export function useFreshMockDb(options: { resultsDemo?: boolean } = {}): MockDb {
  const minute = Math.floor(Date.now() / 60_000);
  if (options.resultsDemo === false) {
    if (!pristineBare || pristineBare.minute !== minute) pristineBare = { minute, db: buildSeed({ resultsDemo: false }) };
    db = structuredClone(pristineBare.db);
    return db;
  }
  if (!pristine || pristine.minute !== minute) pristine = { minute, db: buildSeed() };
  db = structuredClone(pristine.db);
  return db;
}
