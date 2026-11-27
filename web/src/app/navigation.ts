import {
  Award,
  BadgeCheck,
  BookOpen,
  Building2,
  Bus,
  CalendarDays,
  ClipboardCheck,
  Clock,
  DoorOpen,
  FileText,
  GraduationCap,
  House,
  IndianRupee,
  Bell,
  Landmark,
  Layers,
  Library,
  ListChecks,
  Lock,
  Megaphone,
  MessageCircle,
  Fingerprint,
  Phone,
  Receipt,
  School,
  Settings,
  ShieldCheck,
  Smartphone,
  Tags,
  TrendingDown,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { WorkspaceDto } from '@/api/dto/auth';
import type { RoleKey } from '@/domain/roles';
import type { SetupStepKey } from '@/domain/setup';

/**
 * Sidebar menus, one per role, defined in ONE place (rule: the full menu of a role is built once
 * and never changed flow by flow). An item whose screen is not built yet points to /planned/<slug>,
 * which names the flow that will build it. When a flow ships a screen, set `to` to its real path.
 * Menu source: docs/reference/release8-feature-map.md (Release 8 prototype) plus decisions D2 to D5.
 */

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Flow that builds this screen while `to` still points to /planned/. */
  flow?: string;
  /** The setup step this item opens (Flow 8): the menu marks it next or locked. */
  step?: SetupStepKey;
  /** The Setup checklist item itself: the menu shows "N of 10" on it. */
  isChecklist?: boolean;
  /** The Approvals item (Flow 11): the menu shows how many requests wait for this person. */
  isApprovals?: boolean;
  /** Flow 14a-4: the parent's "Chat" and the teacher's "Chat with parents" items; the menu shows how many messages are unread. */
  isChat?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const isPlanned = (item: NavItem) => item.to.startsWith('/planned/');

function item(label: string, icon: LucideIcon, flow: string, to?: string): NavItem {
  return { label, icon, flow, to: to ?? `/planned/${slug(label)}` };
}

/** A school setup item: opens a step of the Flow 8 checklist. */
function stepItem(label: string, icon: LucideIcon, flow: string, to: string, step: SetupStepKey): NavItem {
  return { ...item(label, icon, flow, to), step };
}

const HOME = (): NavItem => ({ label: 'Home', icon: House, to: '/home' });
const APPROVALS = (to = '/school/approvals'): NavItem => ({ ...item('Approvals', ClipboardCheck, '11', to), isApprovals: true });
const MY_REQUESTS = () => item('My requests', ClipboardCheck, '11', '/school/my-requests');
const MY_ATT = (): NavItem => item('My attendance', Fingerprint, '13', '/school/my-attendance');
const LEAVE = (): NavItem => item('Leave', CalendarDays, '13', '/school/leave');
const NOTICES = (): NavItem => item('Notices', Megaphone, '14', '/school/notices');
/** Flow 14a-3: the school calendar. Every school role reads it; the Principal, Vice Principal and Administrative Officer also change it. */
const SCHOOL_CALENDAR = (): NavItem => item('School calendar', CalendarDays, '14', '/school/calendar');
/** Leave for people who may read the policy and the balances (HR Executive, Principal, Vice Principal, Administrative Officer). */
const LEAVE_GROUP: NavGroup = {
  label: 'Leave and attendance',
  items: [MY_ATT(), LEAVE(), item('Leave policy', FileText, '13', '/school/leave-policy'), item('Leave balances', ListChecks, '13', '/school/leave-balances')],
};

/* ---------- shared groups ---------- */

const SCHOOL_SETUP: NavGroup = {
  label: 'School setup',
  items: [
    { ...item('Setup checklist', ListChecks, '8', '/school/setup'), isChecklist: true },
    stepItem('School profile', School, '4', '/school/profile', 'profile'),
    stepItem('Leadership', BadgeCheck, '4', '/school/leadership', 'principal'),
    stepItem('Departments', Building2, '5', '/school/departments', 'departments'),
    stepItem('Staff', Users, '5', '/school/staff', 'staff'),
    stepItem('Academic years', CalendarDays, '6', '/school/years', 'year'),
    stepItem('Classes and divisions', Layers, '6', '/school/classes', 'classes'),
    stepItem('Subjects and periods', BookOpen, '6', '/school/subjects', 'subjects'),
    item('Rooms', DoorOpen, '6', '/school/rooms'),
    stepItem('Teacher allocation', UserRound, '7', '/school/allocation', 'allocation'),
    stepItem('Bell schedules', Clock, '7', '/school/bell-schedules', 'bells'),
    stepItem('Timetable', CalendarDays, '7', '/school/timetable', 'timetables'),
  ],
};

const STUDENTS: NavGroup = {
  label: 'Students',
  items: [
    item('Students', GraduationCap, '9', '/school/students'),
    item('Families', Users, '9', '/school/families'),
    item('Divisions and roll numbers', Layers, '9', '/school/divisions'),
    item('Record corrections', ClipboardCheck, '9', '/school/corrections'),
  ],
};

const ADMISSIONS: NavGroup = {
  label: 'Admissions',
  items: [
    item('Enquiries', Megaphone, '10', '/school/enquiries'),
    item('Follow-ups', ListChecks, '10', '/school/follow-ups'),
    item('Applications', FileText, '10', '/school/applications'),
    item('Waitlist', Users, '10', '/school/waitlist'),
    item('Registration fees', Receipt, '10', '/school/registration-fees'),
    item('Admission settings', Settings, '10', '/school/admission-settings'),
  ],
};

const FEES: NavGroup = {
  label: 'Fees',
  items: [
    item('Collection', IndianRupee, '12', '/school/collection'),
    item('Defaulters', Users, '12', '/school/defaulters'),
    item('Receipts', Receipt, '12', '/school/receipts'),
    item('Cheques', Landmark, '12', '/school/cheques'),
    item('Day close', Lock, '12', '/school/day-close'),
    item('Reminders', Bell, '12', '/school/reminders'),
    item('Fine and reminders', Settings, '12', '/school/fine-reminders'),
    item('Fee structures', FileText, '11', '/school/fee-structures'),
    item('Fee heads', Tags, '11', '/school/fee-heads'),
    item('Concessions', BadgeCheck, '11', '/school/concessions'),
    item('Opening dues', Wallet, '11', '/school/opening-dues'),
    item('Services', Bus, '11', '/school/services'),
    item('Online payments', Wallet, '12', '/school/online-payments'),
  ],
};

/** The Trust view of Fees: structures and heads are read across all schools. The fee dashboard has one card per school with links to its receipts, cheques, defaulters and day close; concessions and opening dues are reached from a school. */
const TRUST_FEES: NavGroup = {
  label: 'Fees',
  items: [
    item('Fee dashboard', IndianRupee, '12', '/trust/fees/collection'),
    item('Fee structures', FileText, '11', '/trust/fees'),
    item('Fee heads', Tags, '11', '/trust/fees/heads'),
    item('Online payments', Wallet, '12', '/school/online-payments'),
  ],
};

const DAILY: NavGroup = {
  label: 'Daily',
  items: [
    item('Student attendance', ListChecks, '13', '/school/attendance'),
    item('Period attendance', Layers, '13', '/school/my-periods'),
    item('Subject-wise attendance', BookOpen, '13', '/school/attendance/subjects'),
    item('Leave requests', FileText, '13', '/school/attendance/leave'),
    item('Follow-ups', Phone, '13', '/school/attendance/follow-ups'),
    item('Absent alerts', Bell, '13', '/school/attendance/alerts'),
    item('Low attendance', TrendingDown, '13', '/school/attendance/low'),
    item('Opening attendance', ClipboardCheck, '13', '/school/attendance/opening'),
    item('Staff attendance', Users, '13', '/school/staff-attendance'),
    item('Substitutions', UserRound, '13', '/school/substitutions'),
    item('Circulars and notices', Megaphone, '14', '/school/circulars'),
    SCHOOL_CALENDAR(),
    item('Communication rules', Settings, '14', '/school/communication-rules'),
    item('Could not deliver', Bell, '14', '/school/undelivered'),
    item('Homework and notes', BookOpen, '14', '/school/diary'),
    item('Syllabus and lesson plans', FileText, '14', '/school/syllabus/progress'),
  ],
};

/**
 * Flow 14a-4: the Daily group with "Chat oversight" after "Could not deliver". Only the roles that may read parent-teacher chats get it (Principal, Vice
 * Principal, Section Head, Coordinator); the Administrative Officer and the Trustees keep `DAILY` without it.
 */
const DAILY_WITH_CHAT: NavGroup = {
  ...DAILY,
  items: DAILY.items.flatMap((i) => (i.label === 'Could not deliver' ? [i, item('Chat oversight', ShieldCheck, '14', '/school/chat-oversight')] : [i])),
};

const EXAMS: NavGroup = {
  label: 'Exams',
  items: [
    item('Exams and date sheet', CalendarDays, '15', '/school/exams'),
    item('Seating plan', DoorOpen, '15', '/school/exam-seating'),
    item('Invigilation duties', ListChecks, '15', '/school/exam-duties'),
    item('Marks entry', ClipboardCheck, '15', '/school/marks'),
    item('Marks register', BookOpen, '15', '/school/marks-register'),
    item('Grace marks', Award, '15', '/school/marks-moderation'),
    item('Marks settings', Settings, '15', '/school/marks-settings'),
    item('Results to parents', Award, '15', '/school/results'),
    item('Report cards', FileText, '15'),
  ],
};

const YEAR_END: NavGroup = {
  label: 'Year-end',
  items: [item('Transfer certificates', FileText, '16'), item('Promotion and new year', GraduationCap, '16')],
};

const DEPARTMENTS: NavGroup = {
  label: 'Departments',
  items: [
    item('Front office and gate', DoorOpen, '17'),
    item('Library', Library, '17'),
    item('Transport', Bus, '17'),
    item('HR', Users, '17'),
    item('Helpdesk and PTM', Megaphone, '17'),
  ],
};

const RECORDS: NavGroup = { label: 'Records', items: [item('Activity log', ShieldCheck, '17')] };

const TODAY_HOME: NavGroup = { label: 'Today', items: [HOME(), APPROVALS()] };

/* ---------- menus per role ---------- */

function principalMenu(): NavGroup[] {
  return [
    { label: 'Today', items: [HOME(), APPROVALS(), item('Management app', Smartphone, '17', '/app/staff')] },
    LEAVE_GROUP,
    DAILY_WITH_CHAT,
    EXAMS,
    YEAR_END,
    DEPARTMENTS,
    FEES,
    STUDENTS,
    ADMISSIONS,
    SCHOOL_SETUP,
    RECORDS,
  ];
}

const MENUS: Partial<Record<RoleKey, () => NavGroup[]>> = {
  principal: principalMenu,
  vice_principal: () => [{ label: 'Today', items: [HOME(), APPROVALS()] }, LEAVE_GROUP, DAILY_WITH_CHAT, EXAMS, STUDENTS, SCHOOL_SETUP],
  section_head: () => [{ label: 'Today', items: [HOME(), APPROVALS(), MY_ATT(), LEAVE(), NOTICES()] }, DAILY_WITH_CHAT, EXAMS, STUDENTS, SCHOOL_SETUP],
  coordinator: () => [{ label: 'Today', items: [HOME(), APPROVALS(), MY_ATT(), LEAVE(), NOTICES()] }, DAILY_WITH_CHAT, EXAMS, STUDENTS, { label: 'Admissions', items: [item('Applications', FileText, '10', '/school/applications')] }, SCHOOL_SETUP],
  administrative_officer: () => [
    { label: 'Today', items: [HOME(), APPROVALS(), MY_REQUESTS()] },
    LEAVE_GROUP,
    DAILY,
    EXAMS,
    YEAR_END,
    DEPARTMENTS,
    STUDENTS,
    ADMISSIONS,
    FEES,
    SCHOOL_SETUP,
    RECORDS,
  ],
  counsellor: () => [{ label: 'Today', items: [HOME(), MY_REQUESTS(), MY_ATT(), LEAVE(), NOTICES(), SCHOOL_CALENDAR()] }, ADMISSIONS],
  receptionist: () => [
    { label: 'Today', items: [HOME(), MY_REQUESTS(), MY_ATT(), LEAVE(), NOTICES(), SCHOOL_CALENDAR()] },
    { label: 'Front desk', items: [item('Front office and gate', DoorOpen, '17')] },
    ADMISSIONS,
  ],
  accountant: () => [
    { label: 'Today', items: [HOME(), MY_REQUESTS(), MY_ATT(), LEAVE(), NOTICES(), SCHOOL_CALENDAR()] },
    { ...FEES, items: [item('Collect fees', IndianRupee, '12', '/school/collect'), ...FEES.items, item('Registration fees', Receipt, '10', '/school/registration-fees')] },
    { label: 'Admissions', items: [item('Applications', FileText, '10', '/school/applications')] },
    { label: 'Money out', items: [item('Expenses and budgets', Wallet, '17'), item('Payroll', IndianRupee, '17')] },
    { label: 'Reports and accounts', items: [item('Reports and exports', FileText, '17'), item('Tally sync', Settings, '17')] },
    RECORDS,
  ],
  cashier: () => [
    { label: 'Today', items: [HOME(), MY_REQUESTS(), MY_ATT(), LEAVE(), NOTICES(), SCHOOL_CALENDAR()] },
    {
      label: 'Counter',
      items: [
        item('Collect fees', IndianRupee, '12', '/school/collect'),
        item('Collection', Wallet, '12', '/school/collection'),
        item('Receipts', Receipt, '12', '/school/receipts'),
        item('Cheques', Landmark, '12', '/school/cheques'),
        item('Day close', Lock, '12', '/school/day-close'),
        item('Defaulters', Users, '12', '/school/defaulters'),
        item('Reminders', Bell, '12', '/school/reminders'),
      ],
    },
  ],
  hr_executive: () => [{ label: 'Today', items: [HOME(), APPROVALS(), NOTICES(), SCHOOL_CALENDAR()] }, LEAVE_GROUP, { label: 'People', items: [item('Staff', Users, '5', '/school/staff'), item('Staff attendance', Users, '13', '/school/staff-attendance'), item('Proxy log', ListChecks, '13', '/school/substitutions/log'), item('Departments', Building2, '5', '/school/departments')] }],
  teacher: () => [
    { label: 'My work', items: [HOME(), item('My timetable', CalendarDays, '7'), item('My classes', Layers, '7'), item('My class', GraduationCap, '9', '/school/my-class'), item('Attendance', ListChecks, '13', '/school/attendance'), item('My periods', Layers, '13', '/school/my-periods'), item('Subject-wise attendance', BookOpen, '13', '/school/attendance/subjects'), item('Leave requests', FileText, '13', '/school/attendance/leave'), item('My proxies', UserRound, '13', '/school/my-proxies'), item('Class circulars', Megaphone, '14', '/school/my-circulars'), { ...item('Chat with parents', MessageCircle, '14', '/school/chats'), isChat: true }, item('Homework', BookOpen, '14', '/school/homework'), item('Notes to parents', BookOpen, '14', '/school/notes'),item('Syllabus and lesson plans', FileText, '14', '/school/syllabus/mine'),item('Exams', Award, '15', '/school/exams'), item('My exam duties', Clock, '15', '/school/my-exam-duties'), item('Marks entry', ClipboardCheck, '15', '/school/marks'), item('Marks register', BookOpen, '15', '/school/marks-register'), item('Results', Award, '15', '/school/results'), MY_ATT(), LEAVE(), NOTICES(), SCHOOL_CALENDAR(), item('My profile', UserRound, '5', '/school/my-profile')] },
  ],
  department_staff: () => [{ label: 'My department', items: [HOME(), item('Services', Bus, '11', '/school/services'), item('Library', Library, '17'), item('Transport', Bus, '17'), MY_ATT(), LEAVE(), NOTICES(), SCHOOL_CALENDAR(), item('My exam duties', Clock, '15', '/school/my-exam-duties'), item('My profile', UserRound, '5', '/school/my-profile')] }],
  staff: () => [{ label: 'My work', items: [HOME(), MY_ATT(), LEAVE(), NOTICES(), SCHOOL_CALENDAR(), item('My exam duties', Clock, '15', '/school/my-exam-duties'), item('My profile', UserRound, '5', '/school/my-profile')] }],
  driver: () => [{ label: 'My work', items: [HOME(), item('Trips', Bus, '17'), MY_ATT(), LEAVE(), NOTICES(), SCHOOL_CALENDAR(), item('My profile', UserRound, '5', '/school/my-profile')] }],
  parent: () => [{ label: 'Family', items: [HOME(), item('Fees', IndianRupee, '12', '/parent/fees'), item('Receipts', Receipt, '12', '/parent/receipts'), item('Attendance', ListChecks, '13', '/parent/attendance'), item('Leave', CalendarDays, '13', '/parent/leave'), item('Diary', BookOpen, '14', '/parent/diary'), item('Messages', Megaphone, '14', '/parent/circulars'), { ...item('Chat', MessageCircle, '14', '/parent/chat'), isChat: true }, item('Calendar', CalendarDays, '14', '/parent/calendar'), item('Exams', Award, '15', '/parent/exams')] }],
  student: () => [{ label: 'Student', items: [HOME(), item('Homework', BookOpen, '14'), item('Exams', Award, '15', '/student/exams'), item('Notices', Megaphone, '14', '/student/notices')] }],
};

/** A trustee has no school workspace, so the school attendance link stays planned in their Daily group (they read it from a school's page). */
const TRUSTEE_ONLY_PLANNED = new Set(['Communication rules', 'School calendar', 'Could not deliver', 'Leave requests', 'Follow-ups', 'Absent alerts', 'Low attendance', 'Period attendance', 'Subject-wise attendance', 'Opening attendance']);
const TRUSTEE_PLANNED_KEPT = new Set(['Substitutions', 'Circulars and notices', 'Homework and notes']);
const TRUSTEE_DAILY: NavGroup = { ...DAILY, items: DAILY.items.filter((i) => !TRUSTEE_ONLY_PLANNED.has(i.label)).map((i) => (i.label === 'Student attendance' ? item('Student attendance', ListChecks, '13') : i.label === 'Syllabus and lesson plans' ? item('Syllabus', FileText, '14', '/trust/syllabus') : TRUSTEE_PLANNED_KEPT.has(i.label) ? item(i.label, UserRound, i.flow ?? '13') : i)) };

/** Trustees see Trust-level items, then the school menus (with the school name once schools exist). */
function trusteeMenu(workspace: WorkspaceDto): NavGroup[] {
  const readOnly = workspace.level === 'View only';
  const trust: NavGroup = {
    label: 'Trust',
    items: [
      item('Setup checklist', ListChecks, '3', '/trust/setup'),
      item('Trust profile', Building2, '3', '/trust/profile'),
      item('Governance members', Users, '3', '/trust/members'),
      item('Schools', School, '4', '/schools'),
      item('Trust documents', FileText, '3', '/trust/documents'),
      item('Data processing agreement', ShieldCheck, '3', '/trust/agreement'),
      ...(readOnly ? [] : [item('Approval rules', ShieldCheck, '11', '/trust/approval-rules')]),
      item('Subscription and billing', Wallet, '4', '/trust/billing'),
    ],
  };
  // A trustee has no school of their own: Students opens the Schools list, and each school has a Students card.
  const students: NavGroup = { label: 'Students', items: [item('Students', GraduationCap, '9', '/schools')] };
  // Flow 15a-1: a trustee reads the exams of a school from the school's page (a button there opens `/schools/:schoolId/exams`), like Students.
  const exams: NavGroup = { label: 'Exams', items: [item('Exams', Award, '15', '/schools')] };
  return [{ label: 'Today', items: [HOME(), ...(readOnly ? [] : [APPROVALS('/trust/approvals')])] }, trust, students, exams, TRUST_FEES, TRUSTEE_DAILY];
}

const CONSOLE_MENU: NavGroup[] = [
  {
    label: 'Platform',
    items: [
      { label: 'Organizations', icon: Building2, to: '/console' },
      item('Subscriptions', Wallet, '2', '/console/planned/subscriptions'),
      item('Plans', Layers, '2', '/console/planned/plans'),
      item('Activity', ShieldCheck, '17', '/console/planned/activity'),
    ],
  },
];

const STAFF_ATT_READERS = new Set<RoleKey>(['hr_executive', 'principal', 'vice_principal', 'administrative_officer']);
/** The opening attendance import (Flow 13f) is for the Principal and the Administrative Officer only. */
const OPENING_ATT_ROLES = new Set<RoleKey>(['principal', 'administrative_officer']);

/** Sidebar groups for the active workspace. */
export function navFor(workspace: WorkspaceDto | null): NavGroup[] {
  if (!workspace) return [];
  if (workspace.kind === 'platform') return CONSOLE_MENU;
  if (workspace.roleKey === 'trustee') return trusteeMenu(workspace);
  const build = MENUS[workspace.roleKey];
  if (!build) return [TODAY_HOME];
  // Staff attendance (the whole school) is read by HR, the Principal, the Vice Principal and the Administrative Officer only (Flow 13d).
  const hide = new Set<string>([...(STAFF_ATT_READERS.has(workspace.roleKey) ? [] : ['Staff attendance']), ...(OPENING_ATT_ROLES.has(workspace.roleKey) ? [] : ['Opening attendance'])]);
  return hide.size === 0 ? build() : build().map((g) => ({ ...g, items: g.items.filter((i) => !hide.has(i.label)) }));
}

/** Find an item (any menu) by planned slug, for the "planned" page. */
export function findPlanned(slugValue: string, workspace: WorkspaceDto | null): NavItem | undefined {
  for (const g of navFor(workspace)) for (const i of g.items) if (slug(i.label) === slugValue) return i;
  return undefined;
}
