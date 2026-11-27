import type { MockDb, AssignmentRecord, InvoiceRecord, SubscriptionRecord, DocumentRecord, LeaderRecord, PersonRecord, SchoolRecord } from './db';
import { seedState } from './db';
import type { DocumentStatus } from '@/domain/documents';
import type { RoleKey, WorkspaceKind } from '@/domain/roles';
import { financialYear, quote } from '@/domain/billing';
import { seedAcademic } from './academicSeed';
import { seedStudents } from './studentSeed';
import { seedOnline } from './onlineSeed';
import { seedLeave } from './leaveSeed';
import { seedAttendance } from './attendanceSeed';
import { seedStaffAttendance } from './staffAttendanceSeed';
import { seedProxyDemo } from './substitutionSeed';
import { seedCircularDemo } from './circularSeed';
import { seedDiaryDemo } from './diarySeed';
import { seedNotesDemo } from './diaryNotesSeed';
import { seedSyllabusDemo } from './syllabusSeed';
import { seedSyllabusProgressDemo } from './syllabusProgressSeed';
import { seedLessonPlanDemo } from './lessonPlanSeed';
import { seedAdmissions } from './admissionSeed';
import { seedFees } from './feeSeed';
import { seedCollection } from './collectionSeed';
import { seedTimetable } from './timetableSeed';
import { seedCalendarDemo } from './calendarSeed';
import { seedChatDemo } from './chatSeed';
import { seedExamDemo } from './examSeed';
import { seedMarksDemo } from './marksSeed';
import { seedDateSheetDemo } from './examSheetSeed';
import { seedSeatingDemo } from './examSeatingSeed';
import { seedResultsDemo } from './resultSeed';
import { seedStaffDirectory } from './staffSeed';
import { CLASS_LABELS, DEFAULT_END_TIME, DEFAULT_START_TIME, DEFAULT_WORKING_DAYS, defaultAdmissionFormat, defaultReceiptPrefix, defaultStartMonth, type ClassRange } from '@/domain/school';

/**
 * Seed data for the simulated backend: the single demo cast (docs/reference/demo-cast.md).
 * Names, codes and mobiles are demo values only; never use a real person or school.
 */

/** Bump when the seed shape changes: saved demo data from an older version is dropped. */
export const DB_VERSION = 44;

export const DEMO_PASSWORD = 'Demo@12345';
export const DEMO_ORG_ID = 'org_demo';
export const DEMO_SCHOOL_ID = 'sch_bop';
const LONG_AGO = '2026-04-01';

function person(p: Partial<PersonRecord> & Pick<PersonRecord, 'id' | 'name'>): PersonRecord {
  return {
    mobile: '',
    status: 'active',
    language: 'en',
    privacyAcceptedVersion: null,
    parentConsentPurposes: null,
    ...p,
  };
}

function assign(
  personId: string,
  roleKey: RoleKey,
  kind: WorkspaceKind,
  extra: Partial<AssignmentRecord> = {},
): AssignmentRecord {
  return {
    id: `asg_${personId.replace('per_', '')}_${roleKey}${extra.schoolId ? '_' + extra.schoolId.replace('sch_', '') : ''}`,
    personId,
    roleKey,
    kind,
    startsOn: LONG_AGO,
    ...extra,
  };
}

const bop = { orgId: DEMO_ORG_ID, schoolId: DEMO_SCHOOL_ID };

/**
 * A school record with sensible defaults, so the seed lists only what differs. `numbersIssued` schools
 * have given out admission, receipt and employee numbers (their code and series are locked).
 */
function school(s: Partial<SchoolRecord> & Pick<SchoolRecord, 'id' | 'orgId' | 'name' | 'code' | 'status'>, now: number): SchoolRecord {
  const ranges: ClassRange[] = s.ranges ?? [{ from: '1', to: '10', board: 'CBSE', medium: 'English' }];
  return {
    city: 'Ahmedabad',
    address: '',
    district: '',
    state: 'Gujarat',
    pin: '',
    phone: '',
    email: '',
    logoName: '',
    ranges,
    management: 'private_unaided',
    campus: 'day',
    intake: 'coed',
    udise: '',
    affiliationNo: '',
    schoolCode: '',
    recognitionNo: '',
    recognitionDate: '',
    workingDays: DEFAULT_WORKING_DAYS,
    startTime: DEFAULT_START_TIME,
    endTime: DEFAULT_END_TIME,
    yearStartMonth: defaultStartMonth(ranges),
    admissionFormat: defaultAdmissionFormat(s.code),
    receiptPrefix: defaultReceiptPrefix(s.code),
    receiptStart: 1,
    employeePrefix: s.code,
    numbersIssued: false,
    academicYear: null,
    counts: { students: 0, staff: 0, divisions: 0, openDues: 0 },
    loaded: { departments: 14, subjects: 0 },
    createdAt: now - 30 * 86_400_000,
    ...s,
  };
}

/**
 * Billing catalogue: slabs, perks, add-ons, settings and coupons. A setting of the platform console,
 * never typed on a screen or written into a rule (docs/reference/billing-model.md). Prices are rupees
 * without GST. The console will edit this same record.
 */
export const CATALOG: MockDb['catalog'] = {
  settings: {
    gstPercent: 18,
    trialDays: 14,
    termMonths: 12,
    goLiveDays: 90,
    goLiveReminderDays: [60, 80],
    goLiveExtensionDays: 30,
    refundWindowDays: 14,
    renewalReminderDays: [30, 7, 1],
    graceDays: 7,
    slabTolerancePercent: 10,
    maxArchivedMonths: 12,
  },
  plans: [
    { key: 'up_to_500', name: 'Up to 500 students', maxStudents: 500, price: 25_000, perks: [] },
    { key: 'up_to_1000', name: 'Up to 1,000 students', maxStudents: 1000, price: 45_000, perks: [{ key: 'message_credits', label: 'Message credits', quantity: 2000 }] },
    { key: 'enterprise', name: 'Enterprise', maxStudents: null, price: null, perks: [] },
  ],
  addOns: [
    {
      key: 'message_credits',
      name: 'Message credits pack',
      description: '5,000 WhatsApp or SMS messages. Used until finished; beyond that, messages are billed at the rate shown.',
      price: 3500,
      unit: 'per_pack',
      oneTime: false,
      unitLabel: 'per pack',
      scope: 'school',
    },
    {
      key: 'bus_tracking',
      name: 'Live bus tracking',
      description: 'Parents see the bus on a map. Tracking hardware is not included.',
      price: 400,
      unit: 'per_bus_month',
      oneTime: false,
      unitLabel: 'per bus per month',
      scope: 'school',
    },
    {
      key: 'white_label_app',
      name: 'White-label parent app',
      description: 'Your Trust name and logo on the parent app. Store fees are separate. Bought once for the whole Trust.',
      price: 30000,
      unit: 'per_year',
      oneTime: false,
      unitLabel: 'per year',
      scope: 'trust',
    },
    {
      key: 'migration_training',
      name: 'Data migration and training',
      description: 'We bring your existing records in and train your staff.',
      price: 15000,
      unit: 'one_time',
      oneTime: true,
      unitLabel: 'one time',
      scope: 'school',
    },
  ],
  coupons: [
    {
      code: 'WELCOME10',
      description: '10% off the first payment of a school',
      type: 'percent',
      value: 10,
      validFrom: '2026-01-01',
      validUntil: '2027-03-31',
      maxUses: 200,
      maxUsesPerTrust: 1,
      appliesTo: { kind: 'any' },
      renewals: false,
      active: true,
    },
    {
      code: 'SAVE2000',
      description: 'Rs 2,000 off any order, also on renewals',
      type: 'flat',
      value: 2000,
      validFrom: '2026-01-01',
      validUntil: '2026-12-31',
      maxUses: null,
      maxUsesPerTrust: 5,
      appliesTo: { kind: 'any' },
      renewals: true,
      active: true,
    },
    {
      code: 'EXTRA60',
      description: '60 extra days on the first year',
      type: 'free_days',
      value: 60,
      validFrom: '2026-01-01',
      validUntil: '2027-03-31',
      maxUses: 50,
      maxUsesPerTrust: 1,
      appliesTo: { kind: 'any' },
      renewals: false,
      active: true,
    },
    {
      code: 'MESSAGES50',
      description: '50% off message credit packs',
      type: 'percent',
      value: 50,
      validFrom: '2026-01-01',
      validUntil: '2027-03-31',
      maxUses: null,
      maxUsesPerTrust: 3,
      appliesTo: { kind: 'add_on', keys: ['message_credits'] },
      renewals: false,
      active: true,
    },
    {
      code: 'EARLYBIRD',
      description: 'Early bird offer (ended)',
      type: 'percent',
      value: 15,
      validFrom: '2026-01-01',
      validUntil: '2026-06-30',
      maxUses: 100,
      maxUsesPerTrust: 1,
      appliesTo: { kind: 'any' },
      renewals: false,
      active: true,
    },
  ],
};

/**
 * Nirav Sharma's student login and Parent workspace are written before any student exists, with the placeholder id `stu_aarav`. Once the
 * online-payment demo has given him his family and children, point them at the real Aarav Sharma of that family (same mobile) and give the login his real class and division.
 */
function linkDemoStudentLogin(db: MockDb): void {
  const person = db.people.find((p) => p.id === 'per_nirav');
  const login = person?.studentLogins?.find((l) => l.studentId === 'stu_aarav');
  const families = new Set(db.guardians.filter((g) => g.mobile === person?.mobile).map((g) => g.familyId));
  const student = db.students.find((st) => families.has(st.familyId) && st.firstName === 'Aarav' && st.lastName === 'Sharma');
  if (!login || !student) return;
  const year = db.academicYears.find((y) => y.schoolId === student.schoolId && y.status === 'current');
  const en = db.enrolments.find((e) => e.studentId === student.id && e.yearId === year?.id);
  const cls = db.classes.find((c) => c.id === en?.classId);
  const div = db.divisions.find((d) => d.id === en?.divisionId);
  login.studentId = student.id;
  if (cls) login.className = `${CLASS_LABELS[cls.key]}${div ? `-${div.name}` : ''}`;
  for (const a of db.assignments) if (a.personId === 'per_nirav' && a.studentId === 'stu_aarav') a.studentId = student.id;
}

/**
 * `resultsDemo: false` leaves out the Flow 15c-1 demo (tests only, see `useFreshMockDb`): Class 9 of Periodic Test 1 then stays locked, not published, with the
 * 15b-2 marks change still waiting, which is the situation the Flow 15a and 15b tests were written against.
 */
export function buildSeed(options: { resultsDemo?: boolean } = {}): MockDb {
  const now = Date.now();
  const day = 86_400_000;

  const people: PersonRecord[] = [
    // Platform team (console)
    person({
      id: 'per_nikhil',
      name: 'Nikhil Verma',
      mobile: '9825010001',
      email: 'nikhil.verma@campusly.example',
      emailVerified: true,
      password: DEMO_PASSWORD,
      consoleMobile: '9825010001',
      authenticatorSecret: 'JBSWY3DPEHPK3PXP',
      backupCodes: ['4821-9037', '1175-6642', '8803-2519', '3394-7706', '6657-1182'],
      privacyAcceptedVersion: '1.0',
    }),
    person({
      id: 'per_sana',
      name: 'Sana Qureshi',
      mobile: '9825010002',
      email: 'sana.qureshi@campusly.example',
      emailVerified: true,
      password: DEMO_PASSWORD,
      consoleMobile: '9825010002',
    }),
    // Trustees
    person({ id: 'per_harish', name: 'Harish Patel', mobile: '9825020001', privacyAcceptedVersion: '1.0', lastActiveAt: now - 2 * 3_600_000 }),
    person({ id: 'per_priya', name: 'Priya Nair', mobile: '9825020002', lastActiveAt: now - day }),
    person({ id: 'per_anil', name: 'Anil Kumar', mobile: '9825020003', lastActiveAt: now - 3 * day }),
    person({ id: 'per_meena', name: 'Meena Shah', mobile: '9825020004', lastActiveAt: now - 8 * day }),
    // Trust invites: one waiting, one past its 7 days (flow 3, screen 7)
    person({ id: 'per_vandana', name: 'Vandana Joshi', mobile: '9825020005', status: 'invited' }),
    person({ id: 'per_rajesh', name: 'Rajesh Amin', mobile: '9825020006', status: 'invited' }),
    // School staff
    person({
      id: 'per_kiran',
      name: 'Kiran Desai',
      mobile: '9825030001',
      email: 'kiran.desai@demo-school.example',
      emailVerified: true,
      password: DEMO_PASSWORD,
      privacyAcceptedVersion: '1.0',
    }),
    person({ id: 'per_sunita', name: 'Sunita Mehta', mobile: '9825030002' }),
    person({
      id: 'per_rohan',
      name: 'Rohan Patel',
      mobile: '9825040001',
      email: 'rohan.patel@demo-school.example',
      emailVerified: true,
      password: DEMO_PASSWORD,
    }),
    person({ id: 'per_neha', name: 'Neha Shah', mobile: '9825040002' }),
    person({ id: 'per_karan', name: 'Karan Trivedi', mobile: '9825040003', status: 'invited' }),
    person({ id: 'per_rakesh', name: 'Rakesh Shah', mobile: '9825040004' }),
    person({ id: 'per_hiral', name: 'Hiral Modi', mobile: '9825040005' }),
    person({ id: 'per_isha', name: 'Isha Menon', mobile: '9825050001' }),
    person({ id: 'per_meera', name: 'Meera Joshi', mobile: '9825060001' }),
    person({ id: 'per_suresh', name: 'Suresh Rana', mobile: '9825060002' }),
    person({ id: 'per_mahesh', name: 'Mahesh Parmar', status: 'no_login' }),
    // Parent who shares one mobile with a student login (screen 16)
    person({
      id: 'per_nirav',
      name: 'Nirav Sharma',
      mobile: '9825070001',
      studentLogins: [{ studentId: 'stu_aarav', name: 'Aarav Sharma', className: 'Class 5-A' }],
    }),
    // Leaders and staff of Demo Education Trust schools (flow 4)
    person({ id: 'per_rekha', name: 'Rekha Joshi', mobile: '9825030003' }),
    person({ id: 'per_mpandya', name: 'Mitesh Pandya', mobile: '9825030004' }),
    person({ id: 'per_sunil', name: 'Sunil Trivedi', mobile: '9825030005' }),
    person({ id: 'per_anjali', name: 'Anjali Mehta', mobile: '9825030006' }),
    person({ id: 'per_pallavi', name: 'Pallavi Dave', mobile: '9825030007' }),
    person({ id: 'per_bharat', name: 'Bharat Solanki', status: 'no_login' }),
    // Edge cases for the sign-in screens
    person({ id: 'per_mitesh', name: 'Bhavesh Pandya', mobile: '9825080001' }), // only a suspended organization
    person({ id: 'per_hetal', name: 'Hetal Trivedi', mobile: '9825080002' }), // one active, one suspended
    person({ id: 'per_dev', name: 'Dev Parekh', mobile: '9825080003', status: 'left' }),
    // Example Group of Schools: free trial ended without payment, so the workspace is blocked (flow 2, screen 14)
    person({ id: 'per_jaydeep', name: 'Jaydeep Bhatt', mobile: '9825080004', privacyAcceptedVersion: '1.0' }),
    person({ id: 'per_kavita', name: 'Kavita Rao', mobile: '9825080005', privacyAcceptedVersion: '1.0' }),
  ];

  const assignments: AssignmentRecord[] = [
    assign('per_nikhil', 'platform_admin', 'platform'),
    assign('per_sana', 'support', 'platform'),
    assign('per_harish', 'trustee', 'trust', { orgId: DEMO_ORG_ID, level: 'Owner', governanceRole: 'Chairman', branchAccess: 'all' }),
    assign('per_priya', 'trustee', 'trust', { orgId: DEMO_ORG_ID, level: 'Full access', governanceRole: 'Managing Trustee', branchAccess: 'all' }),
    assign('per_anil', 'trustee', 'trust', { orgId: DEMO_ORG_ID, level: 'Approver', governanceRole: 'Treasurer', branchAccess: 'all' }),
    assign('per_meena', 'trustee', 'trust', { orgId: DEMO_ORG_ID, level: 'View only', governanceRole: 'Trustee', branchAccess: [DEMO_SCHOOL_ID] }),
    assign('per_vandana', 'trustee', 'trust', { orgId: DEMO_ORG_ID, level: 'View only', governanceRole: 'Trustee', branchAccess: ['sch_sat'] }),
    assign('per_rajesh', 'trustee', 'trust', { orgId: DEMO_ORG_ID, level: 'Approver', governanceRole: 'MD / Director', branchAccess: 'all' }),
    // Q-cast-1: Kiran Desai is Principal and a Full access trustee
    assign('per_kiran', 'principal', 'school', bop),
    assign('per_kiran', 'trustee', 'trust', { orgId: DEMO_ORG_ID, level: 'Full access', governanceRole: 'Secretary', branchAccess: 'all' }),
    assign('per_sunita', 'vice_principal', 'school', bop),
    assign('per_sunil', 'section_head', 'school', bop),
    assign('per_anjali', 'coordinator', 'school', bop),
    assign('per_pallavi', 'principal', 'school', { orgId: DEMO_ORG_ID, schoolId: 'sch_sat' }),
    assign('per_rohan', 'administrative_officer', 'school', bop),
    assign('per_neha', 'counsellor', 'school', bop),
    assign('per_karan', 'receptionist', 'school', bop),
    assign('per_rakesh', 'accountant', 'school', bop),
    assign('per_hiral', 'cashier', 'school', bop),
    assign('per_isha', 'teacher', 'school', bop),
    assign('per_meera', 'department_staff', 'school', bop),
    assign('per_suresh', 'driver', 'school', bop),
    assign('per_nirav', 'parent', 'parent', { ...bop, studentId: 'stu_aarav' }),
    assign('per_nirav', 'student', 'student', { ...bop, studentId: 'stu_aarav' }),
    assign('per_mitesh', 'principal', 'school', { orgId: 'org_vidya', schoolId: 'sch_svs' }),
    assign('per_hetal', 'teacher', 'school', { orgId: DEMO_ORG_ID, schoolId: 'sch_sat' }),
    assign('per_hetal', 'teacher', 'school', { orgId: 'org_vidya', schoolId: 'sch_svs' }),
    assign('per_jaydeep', 'trustee', 'trust', { orgId: 'org_example', level: 'Owner', governanceRole: 'Chairman', branchAccess: 'all' }),
    assign('per_kavita', 'principal', 'school', { orgId: 'org_example', schoolId: 'sch_egs' }),
  ];

  const schools: SchoolRecord[] = [
      school(
        {
          id: DEMO_SCHOOL_ID,
          orgId: DEMO_ORG_ID,
          name: 'Demo School Bopal',
          code: 'BOP',
          status: 'live',
          address: '12, Demo Campus Road, Bopal',
          district: 'Ahmedabad',
          pin: '380058',
          phone: '07940001234',
          email: 'office@demo-school-bopal.example',
          logoName: 'bopal-logo.png',
          ranges: [{ from: 'nursery', to: '12', board: 'CBSE', medium: 'English' }],
          udise: '24010100101',
          affiliationNo: '430155',
          schoolCode: '21805',
          recognitionNo: 'GJ/AHD/REC/2011/0457',
          recognitionDate: '2011-06-10',
          numbersIssued: true,
          academicYear: '2026-27',
          counts: { students: 538, staff: 62, divisions: 28, openDues: 41 },
          createdAt: now - 400 * 86_400_000,
        },
        now,
      ),
      school(
        {
          id: 'sch_sat',
          orgId: DEMO_ORG_ID,
          name: 'Demo School Satellite',
          code: 'SAT',
          status: 'live',
          city: 'Ahmedabad',
          address: '48, Demo Society Road, Satellite',
          district: 'Ahmedabad',
          pin: '380015',
          phone: '07940005678',
          email: 'office@demo-school-satellite.example',
          ranges: [{ from: '1', to: '10', board: 'GSEB', medium: 'Gujarati' }],
          management: 'govt_aided',
          udise: '24010100999',
          affiliationNo: 'GSEB-2210',
          recognitionNo: 'GSEB/REC/2014/0212',
          recognitionDate: '2014-05-20',
          numbersIssued: true,
          academicYear: '2026-27',
          counts: { students: 312, staff: 28, divisions: 14, openDues: 14 },
          createdAt: now - 300 * 86_400_000,
        },
        now,
      ),
      // Setting up: ready except the UDISE code and a Principal, so Mark Live shows both states (flow 4, screen 13)
      school(
        {
          id: 'sch_dst',
          orgId: DEMO_ORG_ID,
          name: 'Demo School Thaltej',
          code: 'DST',
          status: 'setting_up',
          city: 'Ahmedabad',
          address: '7, Demo Garden Road, Thaltej',
          district: 'Ahmedabad',
          pin: '380054',
          phone: '07940009012',
          ranges: [
            { from: 'nursery', to: '8', board: 'CBSE', medium: 'English' },
            { from: '1', to: '8', board: 'GSEB', medium: 'Gujarati' },
          ],
          academicYear: '2026-27',
          counts: { students: 0, staff: 6, divisions: 12, openDues: 0 },
          loaded: { departments: 14, subjects: 214 },
          createdAt: now - 8 * 86_400_000,
        },
        now,
      ),
      school({ id: 'sch_svs', orgId: 'org_vidya', name: 'Sample Vidya School', code: 'SVS', status: 'live', city: 'Vadodara', udise: '24020200301', numbersIssued: true, academicYear: '2026-27' }, now),
      // Live since the free trial started; the trial ended 12 days ago unpaid, so the school is blocked (flow 4 billing)
      school({ id: 'sch_egs', orgId: 'org_example', name: 'Example Public School', code: 'EPS', status: 'live', city: 'Surat', liveAt: now - 26 * 86_400_000, createdAt: now - 30 * 86_400_000 }, now),
  ];
  const directory = seedStaffDirectory(now, schools, people, assignments);
  const academic = seedAcademic(now, schools);

  const db: MockDb = {
    version: DB_VERSION,
    people,
    orgs: [
      { id: DEMO_ORG_ID, name: 'Demo Education Trust', status: 'active', emailSignIn: true, city: 'Ahmedabad', pan: 'ABCTE1234F', createdAt: now - 400 * day,
        profile: {
          registeredAs: 'trust',
          registrationNo: 'E/4521/Ahmedabad',
          registrationDate: '2009-06-15',
          twelveAB: 'AABTD1234F/12A/2019',
          eightyG: 'AABTD1234F/80G/2019',
          gstRegistered: true,
          gstin: '24ABCTE1234F1Z5',
          address: '12, Demo Campus Road, Bopal',
          district: 'Ahmedabad',
          pin: '380058',
          state: 'Gujarat',
          officialEmail: 'office@demo-trust.example',
          phone: '07940001234',
          website: 'https://www.demo-trust.example',
          logoName: 'demo-trust-logo.png',
          language: 'en',
          timezone: 'Asia/Kolkata',
        },
        agreement: { version: '1.0', acceptedBy: 'Harish Patel', acceptedAt: now - 380 * day },
      },
      { id: 'org_vidya', name: 'Sample Vidya Society', status: 'suspended', emailSignIn: false, city: 'Vadodara', pan: 'AAACS5678K', createdAt: now - 300 * day },
      {
        id: 'org_example',
        name: 'Example Group of Schools',
        status: 'active',
        emailSignIn: false,
        city: 'Surat',
        pan: 'AABTE4321L',
        trialAvailable: false,
        createdAt: now - 30 * day,
      },
    ],
    schools,
    assignments,
    sessions: [],
    challenges: [],
    invites: [
      {
        token: 'inv_valid',
        personId: 'per_karan',
        invitedBy: 'Kiran Desai',
        orgId: DEMO_ORG_ID,
        schoolId: DEMO_SCHOOL_ID,
        roleLabel: 'Receptionist',
        createdAt: now - 2 * day,
        validUntil: now + 5 * day,
        status: 'pending',
      },
      {
        token: 'inv_expired',
        personId: 'per_karan',
        invitedBy: 'Kiran Desai',
        orgId: DEMO_ORG_ID,
        schoolId: DEMO_SCHOOL_ID,
        roleLabel: 'Receptionist',
        createdAt: now - 12 * day,
        validUntil: now - 5 * day,
        status: 'pending',
      },
      {
        token: 'inv_revoked',
        personId: 'per_neha',
        invitedBy: 'Kiran Desai',
        orgId: DEMO_ORG_ID,
        schoolId: DEMO_SCHOOL_ID,
        roleLabel: 'Admission Counsellor',
        createdAt: now - 3 * day,
        validUntil: now + 4 * day,
        status: 'revoked',
      },
      {
        token: 'inv_trust_valid',
        personId: 'per_vandana',
        invitedBy: 'Harish Patel',
        orgId: DEMO_ORG_ID,
        roleLabel: 'Trustee',
        createdAt: now - 2 * day,
        validUntil: now + 5 * day,
        status: 'pending',
        assignmentId: 'asg_vandana_trustee',
      },
      {
        token: 'inv_trust_expired',
        personId: 'per_rajesh',
        invitedBy: 'Harish Patel',
        orgId: DEMO_ORG_ID,
        roleLabel: 'MD / Director',
        createdAt: now - 12 * day,
        validUntil: now - 5 * day,
        status: 'pending',
        assignmentId: 'asg_rajesh_trustee',
      },
      {
        token: 'inv_accepted',
        personId: 'per_rohan',
        invitedBy: 'Harish Patel',
        orgId: DEMO_ORG_ID,
        schoolId: DEMO_SCHOOL_ID,
        roleLabel: 'Administrative Officer',
        createdAt: now - 20 * day,
        validUntil: now - 13 * day,
        status: 'accepted',
      },
    ],
    resets: [
      { token: 'reset_valid', email: 'kiran.desai@demo-school.example', expiresAt: now + 30 * 60_000, used: false },
      { token: 'reset_expired', email: 'kiran.desai@demo-school.example', expiresAt: now - 60_000, used: false },
    ],
    outbox: [],
    events: [],
    rates: [],
    privacyNotice: { currentVersion: '1.0', updatedOn: '2026-10-09' },
    signups: [],
    // Numbers with no account yet and a saved setup: one still kept, one older than a year (screen 2)
    drafts: [
      {
        mobile: '9825090001',
        step: 3,
        savedAt: now - 9 * day,
        data: { trustName: 'Example Learning Trust', city: 'Rajkot', pan: 'AAATE9876M' },
      },
      { mobile: '9825090002', step: 2, savedAt: now - 400 * day, data: { trustName: 'Old Draft Trust', city: 'Anand' } },
    ],
    catalog: CATALOG,
    ...seedBilling(now),
    documents: seedDocuments(now),
    departments: directory.departments,
    designations: directory.designations,
    staff: directory.staff,
    staffDocuments: directory.staffDocuments,
    corrections: directory.corrections,
    ...academic,
    classTeachers: [],
    subjectAllocations: [],
    bellSchedules: [],
    timetableRules: [],
    timetableVersions: [],
    timetableEntries: [],
    structureReady: [],
    setupCopies: [],
    families: [],
    guardians: [],
    pickupPersons: [],
    students: [],
    enrolments: [],
    studentDocuments: [],
    studentCorrections: [],
    studentConsents: [],
    subjectChoices: [],
    divisionRolls: [],
    rollSettings: [],
    importJobs: [],
    admissionSettings: [],
    enquiries: [],
    applications: [],
    rteImports: [],
    feeAccounts: [],
    feeHeads: [],
    feeStructures: [],
    feeItems: [],
    feeCredits: [],
    feeCategories: [],
    openingBatches: [],
    concessionRules: [],
    concessions: [],
    approvalMatrices: [],
    approvalRequests: [],
    delegations: [],
    services: [],
    serviceEnrolments: [],
    payments: [],
    receipts: [],
    ledger: [],
    cheques: [],
    dayCloses: [],
    fineRules: [],
    reminderSchedules: [],
    reminderLog: [],
    gatewayOrders: [],
    webhookLog: [],
    gatewaySettings: [],
    leaveTypes: [],
    leavePolicies: [],
    leaveSettings: [],
    leaveProfiles: [],
    leaveLedger: [],
    leaveApplications: [],
    attendanceRules: [],
    attendanceFreezes: [],
    attendanceRegisters: [],
    attendanceOpening: [],
    attendancePeriodRegisters: [],
    attendanceOpeningBatches: [],
    attendanceCorrections: [],
    studentLeaves: [],
    attendanceFollowups: [],
    attendanceAlerts: [],
    attendanceAlertRuns: [],
    attendanceLowNotices: [],
    shifts: [],
    staffAttSettings: [],
    staffPunches: [],
    devices: [],
    deviceUsers: [],
    punchImports: [],
    staffAbsentMarks: [],
    regularisations: [],
    lateWaivers: [],
    lateDeductions: [],
    attendanceMonths: [],
    proxyRules: [],
    proxyExemptions: [],
    onDutyEntries: [],
    substitutions: [],
    proxyAllowances: [],
    communicationRules: [],
    messageCredits: [],
    circulars: [],
    circularReads: [],
    circularDeliveries: [],
    circularResponses: [],
    diaryRules: [],
    homework: [],
    diaryVisits: [],
    notes: [],
    noteTemplates: [],
    syllabi: [],
    syllabusChanges: [],
    chapterPlans: [],
    planLocks: [],
    planChangeRequests: [],
    syllabusSettings: [],
    topicProgress: [],
    syllabusAlerts: [],
    syllabusRuns: [],
    lessonPlans: [],
    lessonPlanVersions: [],
    calendarEntries: [],
    calendarNotices: [],
    chatThreads: [],
    chatAccess: [],
    examSettings: [],
    examGroups: [],
    exams: [],
    gradingSchemes: [],
    termFormulas: [],
    examDateSheets: [],
    examChanges: [],
    hallTickets: [],
    examSeatingPlans: [],
    examDuties: [],
    examDutyEvents: [],
    examNotices: [],
    examJobs: [],
    examReads: [],
    marksSettings: [],
    markOpens: [],
    markSheets: [],
    markHistory: [],
    markImports: [],
    markReminders: [],
    markRequests: [],
    markLocks: [],
    markGrace: [],
    resultSettings: [],
    resultPublications: [],
    resultRemarks: [],
    resultViews: [],
    resultAcks: [],
    resultInformed: [],
    resultReminders: [],
    resultRechecks: [],
    resultCorrections: [],
    resultNotices: [],
    resultJobs: [],
    refunds: [],
    receiptSeqs: [],
    leaders: seedLeaders(),
    agreement: { currentVersion: '1.0', updatedOn: '2025-09-01' },
  };
  seedTimetable(db, now);
  seedStudents(db, now);
  seedAdmissions(db, now);
  seedFees(db, now);
  seedState.building = true;
  try {
    seedCollection(db, now);
    seedOnline(db, now);
    linkDemoStudentLogin(db);
    seedLeave(db, now);
    seedAttendance(db, now);
    seedStaffAttendance(db, now);
    seedProxyDemo(db, now);
    seedCircularDemo(db, now);
    seedDiaryDemo(db, now);
    seedNotesDemo(db, now);
    seedSyllabusDemo(db, now);
    seedSyllabusProgressDemo(db, now);
    seedLessonPlanDemo(db, now);
    seedCalendarDemo(db, now);
    seedChatDemo(db, now);
    seedExamDemo(db, now);
    seedMarksDemo(db, now);
    seedDateSheetDemo(db, now);
    seedSeatingDemo(db, now);
    if (options.resultsDemo !== false) seedResultsDemo(db, now);
  } finally {
    seedState.building = false;
  }
  // Bopal was structure ready once; today some seats have no teacher, so its checklist says "Needs attention" (flow 8).
  db.structureReady.push({ schoolId: DEMO_SCHOOL_ID, readyAt: now - 200 * 86_400_000, readyBy: 'Kiran Desai', hoursSinceSignup: 22, hoursSinceFirstSchool: 6 });
  return db;
}

/** Documents of Demo Education Trust in a mix of statuses (flow 3, screen 4). */
function seedDocuments(now: number): DocumentRecord[] {
  const day = 86_400_000;
  const doc = (key: string, status: DocumentStatus, fileName: string, daysAgo: number, reason?: string): DocumentRecord => ({
    id: `doc_demo_${key}`,
    orgId: DEMO_ORG_ID,
    typeKey: key,
    status,
    reason,
    versions: [{ fileName, size: 420_000 + key.length * 37_000, uploadedAt: now - daysAgo * day, uploadedBy: 'Harish Patel', status }],
  });
  return [
    doc('org_pan', 'verified', 'trust-pan-card.pdf', 60),
    doc('signatory_pan', 'verified', 'harish-patel-pan.jpg', 60),
    doc('signatory_address', 'in_review', 'harish-patel-aadhaar-masked.pdf', 2),
    doc('signatory_authorisation', 'in_review', 'authorisation-letter.pdf', 2),
    doc('trust_deed', 'verified', 'trust-deed-complete.pdf', 58),
    doc('trust_registration', 'needs_new_file', 'registration-certificate.jpg', 9, 'The page with the registration number is cut off.'),
    doc('tax_exemption', 'uploaded', '12a-80g-certificate.pdf', 1),
  ];
}

/** Leadership of the demo schools. Past Principal: Bharat Solanki. Demo School Thaltej has none yet. */
function seedLeaders(): LeaderRecord[] {
  const lead = (l: Omit<LeaderRecord, 'addedBy'>): LeaderRecord => ({ addedBy: 'Harish Patel', ...l });
  return [
    lead({ id: 'ldr_bharat', schoolId: DEMO_SCHOOL_ID, personId: 'per_bharat', role: 'principal', scope: { kind: 'whole' }, since: '2019-06-10', until: '2024-03-31' }),
    lead({ id: 'ldr_kiran', schoolId: DEMO_SCHOOL_ID, personId: 'per_kiran', role: 'principal', scope: { kind: 'whole' }, since: '2024-04-01', assignmentId: 'asg_kiran_principal_bop' }),
    lead({ id: 'ldr_sunita', schoolId: DEMO_SCHOOL_ID, personId: 'per_sunita', role: 'vice_principal', scope: { kind: 'whole' }, since: '2024-04-01', assignmentId: 'asg_sunita_vice_principal_bop' }),
    lead({ id: 'ldr_sunil', schoolId: DEMO_SCHOOL_ID, personId: 'per_sunil', role: 'section_head', scope: { kind: 'primary' }, since: '2025-04-01', assignmentId: 'asg_sunil_section_head_bop' }),
    lead({ id: 'ldr_anjali', schoolId: DEMO_SCHOOL_ID, personId: 'per_anjali', role: 'coordinator', scope: { kind: 'middle_secondary' }, since: '2025-04-01', assignmentId: 'asg_anjali_coordinator_bop' }),
    lead({ id: 'ldr_pallavi', schoolId: 'sch_sat', personId: 'per_pallavi', role: 'principal', scope: { kind: 'whole' }, since: '2022-06-13', assignmentId: 'asg_pallavi_principal_sat' }),
  ];
}

/**
 * One subscription per school with a mix of states for the demo (flow 4 billing): Bopal active, Satellite
 * expiring in 25 days, Thaltej paid and waiting to go Live, Sample Vidya active, Example Public School
 * blocked after its free trial. Invoices are priced by the same rules the app uses.
 */
function seedBilling(now: number): Pick<MockDb, 'subscriptions' | 'invoices' | 'enterpriseRequests'> {
  const day = 86_400_000;
  const sub = (s: Partial<SubscriptionRecord> & Pick<SubscriptionRecord, 'id' | 'orgId' | 'schoolId' | 'planKey' | 'students'>): SubscriptionRecord => ({
    status: 'paid',
    trial: false,
    paidAt: null,
    startsAt: null,
    termsPaid: 1,
    bonusDays: 0,
    trialEndsAt: null,
    goLiveExtraDays: 0,
    addOns: [],
    quotedPrice: null,
    ...s,
  });
  const subscriptions: SubscriptionRecord[] = [
    sub({ id: 'sub_bop', orgId: DEMO_ORG_ID, schoolId: DEMO_SCHOOL_ID, planKey: 'up_to_1000', students: 538, paidAt: now - 205 * day, startsAt: now - 200 * day, addOns: [{ key: 'bus_tracking', quantity: 6 }] }),
    sub({ id: 'sub_sat', orgId: DEMO_ORG_ID, schoolId: 'sch_sat', planKey: 'up_to_500', students: 312, paidAt: now - 345 * day, startsAt: now - 340 * day }),
    sub({ id: 'sub_dst', orgId: DEMO_ORG_ID, schoolId: 'sch_dst', planKey: 'up_to_500', students: 300, paidAt: now - 8 * day }),
    sub({ id: 'sub_svs', orgId: 'org_vidya', schoolId: 'sch_svs', planKey: 'up_to_500', students: 240, paidAt: now - 105 * day, startsAt: now - 100 * day }),
    sub({ id: 'sub_egs', orgId: 'org_example', schoolId: 'sch_egs', planKey: 'up_to_1000', students: 600, status: 'awaiting_payment', trial: true, trialEndsAt: now - 12 * day }),
  ];

  const counters = new Map<string, number>();
  const invoices: InvoiceRecord[] = subscriptions
    .filter((s) => s.paidAt !== null)
    .sort((a, b) => (a.paidAt ?? 0) - (b.paidAt ?? 0))
    .map((s) => {
      const issuedAt = s.paidAt ?? now;
      const q = quote({ catalog: CATALOG, coupons: CATALOG.coupons, order: { planKey: s.planKey, students: s.students, addOns: s.addOns }, quotedPrice: null, first: true, now: issuedAt, usesOf: () => ({ total: 0, byTrust: 0 }) });
      const fy = financialYear(issuedAt);
      const seq = (counters.get(fy) ?? 0) + 1;
      counters.set(fy, seq);
      return {
        id: `inv_${s.id.slice(4)}`,
        number: `CMP/${fy}/${String(seq).padStart(4, '0')}`,
        orgId: s.orgId,
        schoolId: s.schoolId,
        kind: 'first',
        issuedAt,
        lines: q.lines.map((l) => ({ label: l.label, amount: l.amount })),
        subtotal: q.subtotal,
        discount: q.discount,
        gstPercent: q.gstPercent,
        gst: q.gst,
        total: q.total,
        couponCode: null,
        method: 'upi',
        status: 'paid',
        creditNote: null,
        refundedAt: null,
      };
    });
  return { subscriptions, invoices, enterpriseRequests: [] };
}
