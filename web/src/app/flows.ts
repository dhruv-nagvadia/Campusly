/**
 * Flow roadmap names (single source for the UI). Status of each flow lives in PROJECT_STATE.md;
 * the flow descriptions live in docs/flows/README.md.
 */
export const FLOW_NAMES: Record<string, string> = {
  '1': 'Login and access',
  '2': 'Organization onboarding',
  '3': 'Owner first run',
  '4': 'School setup',
  '5': 'Departments and staff',
  '6': 'Academic year, classes and subjects',
  '7': 'Teacher allocation, bell schedule and timetable',
  '8': 'Setup checklist and readiness',
  '9': 'Student records and import',
  '10': 'Enquiry, registration and admission',
  '10b': 'ID cards and certificates',
  '11': 'Fee structure, concessions and approvals',
  '12': 'Fee collection, receipts and dues',
  '13': 'Attendance, leave and proxy',
  '14': 'Circulars, homework and lesson plans',
  '15': 'Exams, marks and results',
  '16': 'Transfer certificates, promotion and year rollover',
  '17': 'Apps and department modules',
};

export function flowLabel(flow: string): string {
  return `Flow ${flow}: ${FLOW_NAMES[flow] ?? 'Planned'}`;
}
