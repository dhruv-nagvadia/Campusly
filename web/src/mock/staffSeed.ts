import { DESIGNATION_TEMPLATE, roleKeyFor, type EmploymentType, type Gender } from '@/domain/staff';
import type { AssignmentRecord, CorrectionRecord, DepartmentRecord, DesignationRecord, PersonRecord, SchoolRecord, StaffDocumentRecord, StaffRecord } from './db';
import { buildStructure } from './staffService';

/**
 * The demo staff directory (flow 5): the 14 departments and 67 designations of every school, the named
 * staff of docs/reference/demo-cast.md, and generated colleagues so the lists have real length.
 * Everything is deterministic: the same cast, codes and mobiles every time the seed is built.
 */

const DAY = 86_400_000;

const FEMALE = ['Aarti', 'Bhumi', 'Charmi', 'Dipti', 'Esha', 'Falguni', 'Gauri', 'Hema', 'Ishita', 'Jigna', 'Kajal', 'Lata', 'Mansi', 'Nidhi', 'Omkari', 'Pooja', 'Quincy', 'Riddhi', 'Sejal', 'Tanvi', 'Urvi', 'Vaishali', 'Zalak', 'Bina', 'Chhaya', 'Dhara', 'Foram', 'Heena', 'Kinjal', 'Madhuri'];
const MALE = ['Alpesh', 'Bhavin', 'Chirag', 'Dhaval', 'Ernest', 'Farhan', 'Gaurav', 'Harsh', 'Ishan', 'Jatin', 'Kunal', 'Lalit', 'Manish', 'Nilesh', 'Om', 'Paresh', 'Rahul', 'Sandip', 'Tushar', 'Umang', 'Vipul', 'Yash', 'Zubin', 'Ajay', 'Bipin', 'Dinesh', 'Girish', 'Hitesh', 'Jayesh', 'Kalpesh'];
const SURNAMES = ['Bhatt', 'Chauhan', 'Dave', 'Gajjar', 'Iyer', 'Jani', 'Kapadia', 'Lakhani', 'Macwan', 'Naik', 'Oza', 'Parikh', 'Qureshi', 'Raval', 'Solanki', 'Thakkar', 'Upadhyay', 'Vaghela', 'Waghela', 'Yadav', 'Zaveri', 'Amin', 'Barot', 'Christian', 'Dalal', 'Goswami', 'Hingu', 'Kothari', 'Limbachiya', 'Mistry'];

/** Names of the demo cast, so a generated colleague never repeats one. */
const CAST = new Set(['Kiran Desai', 'Sunita Mehta', 'Rohan Patel', 'Neha Shah', 'Karan Trivedi', 'Rakesh Shah', 'Hiral Modi', 'Isha Menon', 'Meera Joshi', 'Suresh Rana', 'Mahesh Parmar', 'Rekha Joshi', 'Mitesh Pandya', 'Sunil Trivedi', 'Anjali Mehta', 'Pallavi Dave', 'Hetal Trivedi']);

interface Spec {
  code: string;
  designation: string;
  personId?: string;
  /** Extra state of a generated or named person. */
  status?: 'notice' | 'left' | 'invited';
  department?: string;
  joined?: string;
  type?: EmploymentType;
  shared?: boolean;
}

interface SchoolPlan {
  schoolId: string;
  prefix: string;
  digit: number;
  total: number;
  named: Spec[];
  fills: string[];
  /** Codes beyond the total: people who left. */
  left?: Spec[];
}

const pad = (n: number): string => String(n).padStart(4, '0');
const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const BOP_FILLS = [
  ...Array<string>(3).fill('PGT Teacher'),
  ...Array<string>(7).fill('TGT Teacher'),
  ...Array<string>(8).fill('PRT Teacher'),
  ...Array<string>(3).fill('Pre-primary Teacher'),
  ...Array<string>(2).fill('Physical Education Teacher'),
  'Art Teacher',
  'Music Teacher',
  'Dance Teacher',
  ...Array<string>(2).fill('Computer Teacher'),
  'Special Educator',
  'Counsellor and Wellness Teacher',
  'Examination Coordinator',
  ...Array<string>(2).fill('Teaching Assistant'),
  ...Array<string>(2).fill('Lab Assistant'),
  ...Array<string>(2).fill('Class Attendant'),
  'Office Clerk',
  'Data Entry Operator',
  ...Array<string>(2).fill('Peon'),
  'Accounts Clerk',
  'HR Executive',
  'Transport Supervisor',
  'Bus Attendant',
  'Driver',
  'Electrician',
  'Security Guard',
  'Housekeeping Supervisor',
  'Ayah',
];

const SAT_FILLS = [...Array<string>(10).fill('PRT Teacher'), ...Array<string>(6).fill('TGT Teacher'), 'Physical Education Teacher', 'Art Teacher', 'Office Clerk', 'Accountant', 'Librarian', 'Peon', 'Peon', 'Administrative Officer', 'Class Attendant', 'Security Guard'];

const PLANS: SchoolPlan[] = [
  {
    schoolId: 'sch_bop',
    prefix: 'BOP',
    digit: 1,
    total: 62,
    named: [
      { code: 'BOP-0001', designation: 'Principal', personId: 'per_kiran', joined: '2024-04-01' },
      { code: 'BOP-0002', designation: 'Vice Principal', personId: 'per_sunita', joined: '2018-06-11' },
      { code: 'BOP-0003', designation: 'Administrative Officer', personId: 'per_rohan', joined: '2019-04-01' },
      { code: 'BOP-0004', designation: 'Admission Counsellor', personId: 'per_neha', joined: '2021-06-14' },
      { code: 'BOP-0005', designation: 'Receptionist', personId: 'per_karan', joined: '2026-10-05', type: 'probation' },
      { code: 'BOP-0006', designation: 'Accountant', personId: 'per_rakesh', joined: '2017-04-03' },
      { code: 'BOP-0007', designation: 'Cashier', personId: 'per_hiral', joined: '2022-04-04' },
      { code: 'BOP-0012', designation: 'PGT Teacher', personId: 'per_rekha', joined: '2016-06-13' },
      { code: 'BOP-0014', designation: 'PGT Teacher', personId: 'per_isha', joined: '2020-06-08' },
      { code: 'BOP-0015', designation: 'TGT Teacher', personId: 'per_mpandya', joined: '2019-06-10' },
      { code: 'BOP-0018', designation: 'PRT Teacher', personId: 'per_sunil', joined: '2015-06-15' },
      { code: 'BOP-0021', designation: 'TGT Teacher', personId: 'per_anjali', joined: '2017-06-12' },
      { code: 'BOP-0031', designation: 'Driver', personId: 'per_suresh', joined: '2019-07-01' },
      { code: 'BOP-0035', designation: 'Librarian', personId: 'per_meera', joined: '2018-06-11' },
      { code: 'BOP-0048', designation: 'Security Guard', personId: 'per_mahesh', joined: '2021-01-04', shared: true },
    ],
    fills: BOP_FILLS,
    left: [
      { code: 'BOP-0063', designation: 'PRT Teacher', status: 'left' },
      { code: 'BOP-0064', designation: 'Office Clerk', status: 'left' },
    ],
  },
  {
    schoolId: 'sch_sat',
    prefix: 'SAT',
    digit: 2,
    total: 28,
    named: [
      { code: 'SAT-0001', designation: 'Principal', personId: 'per_pallavi', joined: '2022-06-13' },
      { code: 'SAT-0007', designation: 'PRT Teacher', personId: 'per_hetal', joined: '2019-06-10' },
    ],
    fills: SAT_FILLS,
  },
  {
    schoolId: 'sch_dst',
    prefix: 'DST',
    digit: 3,
    total: 6,
    named: [],
    fills: ['Administrative Officer', 'Accountant', 'Receptionist', 'Peon', 'PRT Teacher', 'PRT Teacher'],
  },
  {
    schoolId: 'sch_svs',
    prefix: 'SVS',
    digit: 4,
    total: 2,
    named: [
      { code: 'SVS-0001', designation: 'Principal', personId: 'per_mitesh', joined: '2020-06-15' },
      { code: 'SVS-0002', designation: 'PRT Teacher', personId: 'per_hetal', joined: '2021-06-14' },
    ],
    fills: [],
  },
  {
    schoolId: 'sch_egs',
    prefix: 'EPS',
    digit: 5,
    total: 1,
    named: [{ code: 'EPS-0001', designation: 'Principal', personId: 'per_kavita', joined: '2025-06-16' }],
    fills: [],
  },
];

export interface StaffSeed {
  departments: DepartmentRecord[];
  designations: DesignationRecord[];
  staff: StaffRecord[];
  staffDocuments: StaffDocumentRecord[];
  corrections: CorrectionRecord[];
}

/** Builds the directory. `people` and `assignments` are the seed arrays: generated colleagues are added to them. */
export function seedStaffDirectory(now: number, schools: SchoolRecord[], people: PersonRecord[], assignments: AssignmentRecord[]): StaffSeed {
  const today = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const plus = (days: number): string => new Date(new Date(`${today}T00:00:00Z`).getTime() + days * DAY).toISOString().slice(0, 10);
  const departments: DepartmentRecord[] = [];
  const designations: DesignationRecord[] = [];
  const staff: StaffRecord[] = [];
  const documents: StaffDocumentRecord[] = [];
  const used = new Set<string>(CAST);
  let nameIndex = 0;

  for (const s of schools) {
    const built = buildStructure(s.orgId, s.id, s.campus);
    departments.push(...built.departments);
    designations.push(...built.designations);
  }

  // One Trust department as the example of Q1 (managed by Owner and Full access, read-only in schools)
  departments.push({ id: 'dep_trust_office', orgId: 'org_demo', schoolId: null, appliesTo: 'all', name: 'Trust Office', on: true, headStaffId: null });
  designations.push({ id: 'dsg_trust_accounts_officer', orgId: 'org_demo', schoolId: null, departmentId: 'dep_trust_office', name: 'Trust Accounts Officer', level: 3, reportsToId: null, role: 'accounts', teaching: false, police: false });

  const newName = (): { name: string; gender: Gender } => {
    for (;;) {
      const i = nameIndex++;
      const female = i % 2 === 0;
      const first = (female ? FEMALE : MALE)[Math.floor(i / 2) % 30] ?? 'Asha';
      const last = SURNAMES[(i * 7 + 3 + Math.floor(i / 60) * 11) % 30] ?? 'Shah';
      const name = `${first} ${last}`;
      if (!used.has(name)) {
        used.add(name);
        return { name, gender: female ? 'female' : 'male' };
      }
    }
  };

  const designationIn = (schoolId: string, name: string): DesignationRecord => {
    const d = designations.find((x) => x.schoolId === schoolId && x.name === name);
    if (!d) throw new Error(`Unknown designation ${name}`);
    return d;
  };

  let generatedInvites = 0;
  for (const plan of PLANS) {
    const school = schools.find((x) => x.id === plan.schoolId);
    if (!school) continue;
    const taken = new Set(plan.named.map((n) => n.code));
    const specs: Spec[] = [...plan.named];
    let fillIndex = 0;
    for (let n = 1; n <= plan.total; n++) {
      const code = `${plan.prefix}-${pad(n)}`;
      if (taken.has(code)) continue;
      specs.push({ code, designation: plan.fills[fillIndex++] ?? 'PRT Teacher' });
    }
    specs.push(...(plan.left ?? []));
    specs.sort((a, b) => a.code.localeCompare(b.code));

    specs.forEach((spec, idx) => {
      const d = designationIn(plan.schoolId, spec.designation);
      const number = Number(spec.code.slice(plan.prefix.length + 1));
      let personId = spec.personId;
      let gender: Gender | undefined;
      let person = personId ? people.find((p) => p.id === personId) : undefined;
      if (!person) {
        const generated = newName();
        gender = generated.gender;
        personId = `per_g_${plan.prefix.toLowerCase()}_${pad(number)}`;
        person = { id: personId, name: generated.name, mobile: `9826${plan.digit}${String(number).padStart(5, '0')}`, status: 'active', language: 'en', privacyAcceptedVersion: '1.0', parentConsentPurposes: null };
        people.push(person);
      }
      const role = d.role;
      const key = roleKeyFor(role, d.name);
      const status: StaffRecord['status'] = spec.status === 'left' ? 'left' : plan.schoolId === 'sch_bop' && spec.code === 'BOP-0033' ? 'notice' : 'active';
      const generatedPerson = !spec.personId;

      // App access: generated people with a login are Active, four invites are still waiting (Karan Trivedi is one)
      let assignmentId: string | undefined;
      const existing = assignments.find((a) => a.personId === person?.id && a.schoolId === plan.schoolId && a.kind === 'school');
      if (existing) assignmentId = existing.id;
      else if (key && !spec.shared && person.mobile) {
        const asg: AssignmentRecord = {
          id: `asg_${person.id.replace('per_', '')}_${key}_${plan.schoolId.replace('sch_', '')}`,
          personId: person.id,
          roleKey: key,
          kind: 'school',
          orgId: school.orgId,
          schoolId: plan.schoolId,
          startsOn: '2026-04-01',
          ...(status === 'left' ? { endsOn: spec.code === 'BOP-0063' ? plus(-3) : plus(-40) } : {}),
        };
        assignments.push(asg);
        assignmentId = asg.id;
        if (generatedPerson && status !== 'left' && plan.schoolId === 'sch_bop' && generatedInvites < 3 && idx % 9 === 4) {
          person.status = 'invited';
          generatedInvites += 1;
        }
      }
      if (spec.shared) {
        person.mobile = '';
        person.status = 'no_login';
      }
      if (status === 'left') assignmentId = undefined;

      const year = 1970 + ((number * 3) % 25);
      const dobMonth = String(1 + ((number * 5) % 12)).padStart(2, '0');
      const dobDay = String(1 + ((number * 7) % 28)).padStart(2, '0');
      const joinYear = 2015 + (number % 11);
      const joined = spec.joined ?? `${joinYear}-${String(1 + ((number * 3) % 12)).padStart(2, '0')}-${String(1 + ((number * 5) % 27)).padStart(2, '0')}`;
      const type: EmploymentType = spec.type ?? (number % 13 === 0 ? 'contract' : number % 17 === 0 ? 'part_time' : number % 23 === 0 ? 'visiting' : 'permanent');

      staff.push({
        id: spec.code,
        personId: person.id,
        orgId: school.orgId,
        schoolId: plan.schoolId,
        designationId: d.id,
        departmentId: d.departmentId,
        employmentType: type,
        joiningDate: joined,
        gender: gender ?? (['per_kiran', 'per_sunita', 'per_neha', 'per_hiral', 'per_isha', 'per_meera', 'per_rekha', 'per_anjali', 'per_pallavi', 'per_hetal', 'per_kavita'].includes(person.id) ? 'female' : 'male'),
        dob: `${year}-${dobMonth}-${dobDay}`,
        address: generatedPerson ? `${10 + number}, Demo Colony, ${school.city}` : undefined,
        qualifications: d.teaching ? (d.name.startsWith('PGT') ? 'M.Sc., B.Ed.' : 'B.A., B.Ed.') : undefined,
        weeklyPeriodLimit: d.teaching ? 30 : undefined,
        contactMobile: spec.shared ? '9826100099' : undefined,
        sharedNumber: !!spec.shared,
        identityConsent: false,
        status,
        ...(status === 'left' ? { leftOn: spec.code === 'BOP-0063' ? plus(-3) : plus(-40), leftReason: spec.code === 'BOP-0063' ? 'Moved to another city' : 'Resigned', leftBy: 'Kiran Desai' } : {}),
        ...(status === 'notice' ? { lastWorkingDay: plus(10) } : {}),
        assignmentId,
        createdAt: now - 200 * DAY,
      });
    });

    // The Principal heads Academic; a few other heads so the list shows both Set and Not set
    const academic = departments.find((x) => x.schoolId === plan.schoolId && x.templateKey === 'academic');
    const principal = staff.find((st) => st.schoolId === plan.schoolId && st.designationId === designationIn(plan.schoolId, 'Principal').id);
    if (academic && principal) academic.headStaffId = principal.id;
  }

  const head = (schoolId: string, key: string, code: string): void => {
    const dep = departments.find((x) => x.schoolId === schoolId && x.templateKey === key);
    if (dep) dep.headStaffId = code;
  };
  head('sch_bop', 'administration', 'BOP-0003');
  head('sch_bop', 'accounts', 'BOP-0006');
  head('sch_bop', 'library', 'BOP-0035');
  const officer = staff.find((st) => st.schoolId === 'sch_sat' && designations.find((d) => d.id === st.designationId)?.name === 'Administrative Officer');
  if (officer) head('sch_sat', 'administration', officer.id);

  // Documents: police verification for the people whose designation needs it, with the cases of screen 9
  const doc = (staffRecord: StaffRecord, type: StaffDocumentRecord['type'], extra: Partial<StaffDocumentRecord> = {}): void => {
    const slugName = `${type}-${staffRecord.id.toLowerCase()}`;
    documents.push({
      id: `sdoc_${staffRecord.id.toLowerCase()}_${type}`,
      staffId: staffRecord.id,
      orgId: staffRecord.orgId,
      schoolId: staffRecord.schoolId,
      type,
      fileName: `${slugName}.pdf`,
      size: 180_000 + (staffRecord.id.length * 13_000),
      uploadedBy: 'Rohan Patel',
      uploadedAt: now - 120 * DAY,
      ...extra,
    });
  };
  staff.forEach((st, i) => {
    const d = designations.find((x) => x.id === st.designationId);
    if (!d || st.status === 'left') return;
    if (st.id === 'BOP-0031') return; // the Driver with no police verification: shows "Missing"
    if (d.police) {
      const expiring = st.schoolId === 'sch_bop' && d.name === 'Bus Attendant';
      const expired = st.schoolId === 'sch_bop' && d.name === 'Electrician';
      doc(st, 'police', { issuedOn: plus(-340), validUntil: expiring ? plus(12) : expired ? plus(-6) : plus(365 - (i % 40)) });
    }
    if (i % 2 === 0) doc(st, 'id_proof', { remarks: 'Aadhaar copy, number masked' });
    if (d.teaching && i % 3 === 0) doc(st, 'qualification');
  });

  const corrections: CorrectionRecord[] = [];
  return { departments, designations, staff, staffDocuments: documents, corrections };
}

/** The designation template count, for tests. */
export const TEMPLATE_DESIGNATION_COUNT = DESIGNATION_TEMPLATE.length;
export { slug as designationSlug };
