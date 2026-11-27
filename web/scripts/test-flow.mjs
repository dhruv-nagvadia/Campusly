// Runs the tests one flow at a time, each flow in its own vitest process (so memory is freed between flows).
//   npm run test:flow -- 13        tests of flow 13 only (use this while building a flow)
//   npm run test:flow -- 10-decide one part of a big flow (flow 10 has 10-enquiries, 10-applications, 10-decide, 10-waitlist)
//   npm run test:flow -- 12 13     several flows
//   npm run test:flow -- list      show the flows and their test files
//   npm test                       every flow in turn, then the shared and unlisted files (once a flow is finished)
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const FLOWS = {
  1: ['src/mock/auth.test.ts', 'src/features/auth/nextStep.test.ts'],
  '2-3': ['src/mock/onboarding.test.ts', 'src/mock/schools.test.ts', 'src/mock/trust.test.ts', 'src/mock/billing.test.ts', 'src/domain/trust.test.ts', 'src/domain/billing.test.ts', 'src/domain/school.test.ts'],
  '4-5': ['src/mock/staff.test.ts', 'src/mock/services.test.ts', 'src/domain/staff.test.ts', 'src/domain/services.test.ts', 'src/features/staff/importFile.test.ts'],
  '6-8': ['src/mock/academic.test.ts', 'src/mock/timetable.test.ts', 'src/mock/placement.test.ts', 'src/mock/setup.test.ts', 'src/domain/academic.test.ts'],
  9: ['src/mock/students.test.ts', 'src/mock/studentImport.test.ts', 'src/features/studentImport/zip.test.ts'],
  '10-enquiries': ['src/mock/enquiries.test.ts', 'src/features/enquiries/enquiries.ui.test.tsx'],
  '10-applications': ['src/mock/applications.test.ts'],
  '10-decide': ['src/mock/applicationsDecide.test.ts'],
  '10-waitlist': ['src/mock/applicationsWaitlist.test.ts', 'src/features/admissions/admissions.ui.test.tsx'],
  11: ['src/mock/fees.test.ts', 'src/mock/feeSeed.test.ts', 'src/domain/fees.test.ts', 'src/domain/approvals.test.ts'],
  12: ['src/mock/collection.test.ts', 'src/mock/dues.test.ts', 'src/mock/online.test.ts', 'src/domain/collection.test.ts', 'src/domain/dues.test.ts', 'src/features/fees/parts/parent/ticks.test.ts'],
  13: [
    'src/mock/attendance.test.ts', 'src/mock/attendanceLeave.test.ts', 'src/mock/attendancePeriod.test.ts', 'src/mock/leave.test.ts',
    'src/mock/staffAttendance.test.ts', 'src/mock/substitutions.test.ts', 'src/domain/attendance.test.ts', 'src/domain/attendanceLeave.test.ts',
    'src/domain/attendancePeriod.test.ts', 'src/domain/leave.test.ts', 'src/domain/staffAttendance.test.ts', 'src/domain/substitution.test.ts',
  ],
  '14a': ['src/domain/communication.test.ts', 'src/domain/communicationForms.test.ts', 'src/mock/circulars.test.ts', 'src/mock/forms.test.ts'],
  '14a-3': ['src/domain/calendar.test.ts', 'src/mock/calendar.test.ts'],
  '14a-4': ['src/domain/chat.test.ts', 'src/mock/chat.test.ts'],
  '14a-4-ui': ['src/features/communication/parts/chatThreadText.test.ts', 'src/features/communication/chatStaff.ui.test.tsx', 'src/features/communication/chatHome.ui.test.tsx'],
  '14b-I': ['src/domain/diary.test.ts', 'src/mock/diaryHomework.test.ts'],
  '14b-II': ['src/domain/diaryNotes.test.ts', 'src/mock/diaryNotes.test.ts'],
  '14b-II-ui': ['src/features/diary/notes.ui.test.tsx'],
  '14b-III': ['src/domain/behaviour.test.ts', 'src/mock/diaryBehaviour.test.ts'],
  '14b-III-ui': ['src/features/diary/behaviour.ui.test.tsx'],
  '14c': ['src/domain/syllabus.test.ts', 'src/mock/syllabus.test.ts', 'src/mock/syllabusPlan.test.ts', 'src/domain/syllabusProgress.test.ts', 'src/mock/syllabusProgress.test.ts', 'src/features/syllabus/parts/planDraft.test.ts', 'src/features/syllabus/tree.test.ts'],
  '14c-3': ['src/domain/lessonPlan.test.ts', 'src/mock/lessonPlan.test.ts'],
  '14c-3-ui': ['src/features/syllabus/parts/lessonPlanDraft.test.ts'],
  '15a-1': ['src/domain/exams.test.ts', 'src/mock/exams.test.ts'],
  '15a-1-ui': ['src/features/exams/examSetup.ui.test.tsx'],
  '15b-1': ['src/domain/marks.test.ts', 'src/mock/marks.test.ts'],
  '15b-1-ui': ['src/features/exams/marks/marks.ui.test.tsx'],
  '15b-2': ['src/domain/marksModeration.test.ts', 'src/mock/marksLock.test.ts'],
  '15b-2-ui': ['src/features/exams/marks/marksLock.ui.test.tsx'],
  '15a-2': ['src/domain/examSchedule.test.ts', 'src/mock/examSheet.test.ts'],
  '15a-2-ui': ['src/features/exams/sheet/sheet.ui.test.tsx'],
  '15a-3': ['src/domain/examSeating.test.ts', 'src/mock/examSeating.test.ts'],
  '15a-3-ui': ['src/features/exams/seating/seating.ui.test.tsx'],
  '15c-1': ['src/domain/results.test.ts', 'src/mock/results.test.ts'],
  '15c-1-ui': ['src/features/exams/results/resultsFamily.ui.test.tsx', 'src/features/exams/results/results.ui.test.tsx'],
};

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.test\.tsx?$/.test(n) ? [relative('.', p).replaceAll('\\', '/')] : [];
  });
const all = walk('src');
const claimed = new Set(Object.values(FLOWS).flat());
const missing = [...claimed].filter((f) => !all.includes(f));
if (missing.length) {
  console.error(`scripts/test-flow.mjs lists files that do not exist: ${missing.join(', ')}`);
  process.exit(2);
}
const groups = { ...FLOWS, shared: all.filter((f) => !claimed.has(f)) };

const args = process.argv.slice(2);
if (args[0] === 'list') {
  for (const [k, files] of Object.entries(groups)) console.log(`Flow ${k}:\n  ${files.join('\n  ')}`);
  process.exit(0);
}
// "10" picks every part of flow 10 ("10-enquiries", "10-applications", ...); a full name picks that part only.
const expand = (k) => Object.keys(groups).filter((g) => g === k || g.startsWith(`${k}-`));
const picked = args.length ? [...new Set(args.flatMap((k) => expand(k)))] : Object.keys(groups);
const unknown = args.filter((k) => !expand(k).length);
if (unknown.length) {
  console.error(`Unknown flow ${unknown.join(', ')}. Use: ${Object.keys(groups).join(', ')} (or "list").`);
  process.exit(2);
}

let failed = false;
for (const key of picked) {
  const files = groups[key];
  if (!files.length) continue;
  console.log(`\n=== Flow ${key}: ${files.length} test files ===`);
  const r = spawnSync('npx', ['vitest', 'run', ...files], { stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    failed = true;
    console.error(`\nFlow ${key} FAILED`);
  }
}
process.exit(failed ? 1 : 0);
