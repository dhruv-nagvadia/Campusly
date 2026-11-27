/**
 * The menu's short paths ("/school/students") and the page of the active school each one opens ("/students" under
 * "/schools/<id>"). One table for the redirects and for the sidebar, so the item of the page you are on is the one
 * marked. A function when the page depends on the role (a Teacher's "Attendance" opens the register to mark).
 */
type Target = string | ((roleKey: string | undefined) => string);

const SCHOOL_PATHS: Record<string, Target> = {
  '/school/setup': '/setup',
  '/school/profile': '',
  '/school/leadership': '/leadership',
  '/school/departments': '/departments',
  '/school/staff': '/staff',
  '/school/years': '/years',
  '/school/classes': '/classes',
  '/school/subjects': '/subjects',
  '/school/rooms': '/rooms',
  '/school/allocation': '/allocation',
  '/school/bell-schedules': '/bell-schedules',
  '/school/timetable': '/timetable',
  '/school/students': '/students',
  '/school/families': '/families',
  '/school/divisions': '/divisions',
  '/school/my-class': '/my-class',
  '/school/corrections': '/students/corrections',
  '/school/enquiries': '/admissions/enquiries',
  '/school/follow-ups': '/admissions/follow-ups',
  '/school/applications': '/admissions/applications',
  '/school/waitlist': '/admissions/waitlist',
  '/school/registration-fees': '/admissions/fees',
  '/school/admission-settings': '/admissions/settings',
  '/school/my-profile': '/staff/me',
  '/school/my-periods': '/attendance/periods',
  '/school/attendance/subjects': '/attendance/subjects',
  '/school/attendance/opening': '/attendance/opening',
  '/school/attendance': (role) => (role === 'teacher' ? '/attendance/mark' : '/attendance'),
  '/school/attendance/leave': '/attendance/leave',
  '/school/attendance/follow-ups': '/attendance/follow-ups',
  '/school/attendance/alerts': '/attendance/alerts',
  '/school/attendance/low': '/attendance/low',
  '/school/circulars': '/circulars',
  '/school/communication-rules': '/communication/rules',
  '/school/undelivered': '/communication/undelivered',
  '/school/calendar': '/communication/calendar',
  '/school/chats': '/chats',
  '/school/chat-oversight': '/communication/chats',
  '/school/my-circulars': '/my-circulars',
  '/school/notices': '/notices',
  '/school/exams': '/exams',
  '/school/exam-seating': '/exams/seating',
  '/school/exam-duties': '/exams/duties',
  '/school/my-exam-duties': '/exams/duties/mine',
  '/school/marks': (role) => (role === 'teacher' ? '/exams/marks/mine' : '/exams/marks'),
  '/school/marks-register': '/exams/marks/register',
  '/school/marks-moderation': '/exams/marks/moderation',
  '/school/marks-settings': '/exams/marks/settings',
  '/school/results': (role) => (role === 'teacher' ? '/exams/results/tracker' : '/exams/results'),
  '/school/syllabus/planner': '/syllabus/planner',
  '/school/syllabus/dates': '/syllabus/dates',
  '/school/syllabus': (role) => (role === 'teacher' ? '/syllabus/mine' : '/syllabus/progress'),
  '/school/syllabus/mine': '/syllabus/mine',
  '/school/syllabus/progress': '/syllabus/progress',
  '/school/syllabus/lesson-plan': '/syllabus/lesson-plan',
  '/school/syllabus/lesson-plans': '/syllabus/lesson-plans',
  '/school/syllabus/settings': '/syllabus/settings',
  '/school/notes': '/diary/notes',
  '/school/diary': (role) => (role === 'teacher' ? '/diary/homework' : '/diary'),
  '/school/homework': '/diary/homework',
  '/school/my-attendance': '/staff-attendance/me',
  '/school/staff-attendance': '/staff-attendance',
  '/school/substitutions': '/substitutions',
  '/school/my-proxies': '/substitutions/mine',
  '/school/substitutions/log': '/substitutions/log',
  '/school/leave': '/leave',
  '/school/leave-calendar': '/leave/calendar',
  '/school/leave-policy': '/leave/policy',
  '/school/leave-balances': '/leave/balances',
  '/school/online-payments': '/fees/online-payments',
  '/school/defaulters': '/fees/defaulters',
  '/school/reminders': '/fees/reminders',
  '/school/fine-reminders': '/fees/fine-reminders',
  '/school/collection': '/fees/collection',
  '/school/collect': '/fees/collect',
  '/school/receipts': '/fees/receipts',
  '/school/cheques': '/fees/cheques',
  '/school/day-close': '/fees/day-close',
  '/school/approvals': '/approvals',
  '/school/my-requests': '/approvals/mine',
  '/school/fee-structures': '/fees/structures',
  '/school/fee-heads': '/fees/heads',
  '/school/concessions': '/fees/concessions',
  '/school/opening-dues': '/fees/opening-dues',
  '/school/services': '/fees/services',
};

/** The real path behind a short menu path, or null when the path is not one of them. */
export function schoolPath(shortPath: string, schoolId: string, roleKey: string | undefined): string | null {
  const key = shortPath.length > 1 ? shortPath.replace(/\/+$/, '') : shortPath;
  const target = SCHOOL_PATHS[key];
  if (target === undefined) return null;
  return `/schools/${schoolId}${typeof target === 'function' ? target(roleKey) : target}`;
}

/** Where a menu item really goes for this workspace: the school's page for a "/school/..." path, the path itself otherwise (query kept). */
export function menuHref(to: string, school: { id: string } | undefined, roleKey: string | undefined): string {
  const [bare = to, query] = to.split('?');
  const real = school ? schoolPath(bare, school.id, roleKey) : null;
  return real ? `${real}${query ? `?${query}` : ''}` : to;
}
