import { addDaysIso } from '@/domain/academic';
import { admissionNumber, classIndex } from '@/domain/school';
import { CONSENT_WORDING_VERSION, requiredDocs, type ConsentPurpose, type StudentDocType, type StudentGender } from '@/domain/students';
import { id } from '@/lib/ids';
import type {
  AddressRecord,
  ClassRecord,
  DivisionRecord,
  EnrolmentRecord,
  FamilyRecord,
  GuardianRecord,
  MockDb,
  StudentConsentRecord,
  StudentDocumentRecord,
  StudentRecord,
} from './db';

/**
 * Demo students (flow 9). Every division of a school's Current year gets the number of students its `enrolled` field
 * already says (the numbers on the Classes page and the billing slab stay true). A few extra rows show the other states:
 * students without a division, Left, Detained, siblings, missing documents, missing consent, pending corrections.
 * Data is generated from a fixed seed, so every run gives the same students.
 */

const MALE = ['Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Krish', 'Dev', 'Hriday', 'Ishaan', 'Kabir', 'Manav', 'Nirav', 'Om', 'Parth', 'Rudra', 'Sahil', 'Tanay', 'Utkarsh', 'Yash', 'Jay', 'Harsh', 'Dhruv', 'Meet', 'Smit', 'Raj', 'Kunal', 'Mihir', 'Neel', 'Rohit', 'Vedant', 'Zaid'];
const FEMALE = ['Aanya', 'Diya', 'Isha', 'Kavya', 'Myra', 'Navya', 'Pari', 'Riya', 'Saanvi', 'Tara', 'Anika', 'Bhavya', 'Charvi', 'Disha', 'Eesha', 'Fatima', 'Gauri', 'Heer', 'Jiya', 'Khushi', 'Mahi', 'Nidhi', 'Prisha', 'Roshni', 'Sara', 'Trisha', 'Urvi', 'Vaidehi', 'Yashvi', 'Zoya'];
const SURNAMES = ['Patel', 'Shah', 'Desai', 'Mehta', 'Joshi', 'Trivedi', 'Parmar', 'Solanki', 'Vyas', 'Pandya', 'Thakkar', 'Modi', 'Chauhan', 'Rathod', 'Bhatt', 'Dave', 'Raval', 'Gandhi', 'Kapadia', 'Amin', 'Sharma', 'Singh', 'Chaudhary', 'Nair', 'Menon', 'Khan', 'Sheikh', 'Vaghela', 'Zala', 'Brahmbhatt'];
const FATHERS = ['Rajesh', 'Mahesh', 'Suresh', 'Dinesh', 'Hitesh', 'Jignesh', 'Kamlesh', 'Nilesh', 'Paresh', 'Ritesh', 'Sanjay', 'Vijay', 'Amit', 'Ketan', 'Bhavesh', 'Mukesh'];
const MOTHERS = ['Kavita', 'Sunita', 'Anita', 'Rekha', 'Hetal', 'Jyoti', 'Nisha', 'Pooja', 'Rupal', 'Sejal', 'Taruna', 'Usha', 'Vaishali', 'Dipti', 'Mansi', 'Falguni'];
const OCCUPATIONS = ['Shopkeeper', 'Engineer', 'Teacher', 'Accountant', 'Doctor', 'Driver', 'Business', 'Clerk', 'Homemaker', 'Electrician'];
const AREAS = ['Bopal', 'Satellite', 'Thaltej', 'Ghuma', 'Shilaj', 'Vastrapur', 'Prahlad Nagar', 'Bodakdev', 'Gota', 'Naranpura'];
const PREVIOUS = ['Little Flower School', 'St. Xavier Primary School', 'Navrachana School', 'Zydus School for Excellence', 'Government Primary School, Bopal'];
const CATEGORIES = ['General', 'General', 'General', 'General', 'General', 'OBC', 'OBC', 'SC', 'ST', 'EWS'];
const RELIGIONS = ['Hindu', 'Hindu', 'Hindu', 'Hindu', 'Hindu', 'Hindu', 'Hindu', 'Muslim', 'Jain', 'Christian', 'Sikh'];
const CWSN = ['Low vision', 'Hearing impairment', 'Speech and language', 'Locomotor disability'];
const ALERTS = ['Peanut allergy', 'Asthma, carries an inhaler', 'Type 1 diabetes', 'Wears hearing aid', 'Epilepsy, medicine at 1 pm'];
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'O+', 'O+', 'O-', 'AB+'];

/** A small fixed-seed generator (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const AGE_OF: Record<string, number> = { nursery: 3, jr_kg: 4, sr_kg: 5 };

export function seedStudents(db: MockDb, now: number): void {
  const today = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
  let mobileCounter = 0;
  for (const school of db.schools) {
    const year = db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
    if (!year) continue;
    const divisions = db.divisions.filter((d) => d.yearId === year.id && d.enrolled > 0);
    if (divisions.length === 0) continue;
    const classes = new Map(db.classes.filter((c) => c.yearId === year.id).map((c) => [c.id, c]));
    const rand = rng(school.id.split('').reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7));
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)] as T;
    const chance = (p: number): boolean => rand() < p;
    const startYear = Number(year.start.slice(0, 4));
    const ao = db.assignments.find((a) => a.schoolId === school.id && a.roleKey === 'administrative_officer');
    const aoName = (ao && db.people.find((p) => p.id === ao.personId)?.name) ?? 'Office';
    const admissionBase = 100;
    let admissionCounter = 0;
    const familyPool: { familyId: string; surname: string; classIdx: number; address: AddressRecord }[] = [];
    const created: { student: StudentRecord; division: DivisionRecord | null; cls: ClassRecord }[] = [];

    // the slots to fill: one per placed student; Bopal keeps six of them for students without a division
    const slots: { division: DivisionRecord; cls: ClassRecord }[] = [];
    const order = (d: DivisionRecord) => `${String(classIndex(classes.get(d.classId)?.key ?? 'nursery')).padStart(3, '0')}${d.name}`;
    for (const d of divisions.sort((a, b) => order(a).localeCompare(order(b)))) {
      const cls = classes.get(d.classId);
      if (!cls) continue;
      for (let i = 0; i < d.enrolled; i++) slots.push({ division: d, cls });
    }
    const unplacedFrom = new Set<number>();
    if (school.id === 'sch_bop') {
      const wanted = slots.map((s, i) => ({ s, i })).filter(({ s }) => s.cls.key === '3' || s.cls.key === '6');
      for (const { i } of wanted.filter((_, n) => n % 5 === 0).slice(0, 6)) unplacedFrom.add(i);
    }
    const detainedAt = new Set<number>();
    if (school.id === 'sch_bop') {
      let n = 0;
      slots.forEach((s, i) => {
        if (s.cls.key === '8' && !unplacedFrom.has(i) && n < 2 && i % 7 === 0) {
          detainedAt.add(i);
          n++;
        }
      });
    }

    const makeStudent = (cls: ClassRecord, division: DivisionRecord | null, opts: { status?: 'active' | 'left' | 'detained'; slot?: number }): StudentRecord => {
      const gender: StudentGender = chance(0.5) ? 'male' : 'female';
      const classIdx = classIndex(cls.key);
      const age = AGE_OF[cls.key] ?? Number(cls.key) + 5;
      const dob = addDaysIso(`${startYear - age}-04-01`, Math.floor(rand() * 330));
      const firstName = pick(gender === 'male' ? MALE : FEMALE);
      // siblings: share a family with an earlier student of another class
      let sibling = chance(0.14) ? familyPool.filter((f) => Math.abs(f.classIdx - classIdx) >= 1).at(Math.floor(rand() * 5)) : undefined;
      if (sibling && familyPool.indexOf(sibling) < 0) sibling = undefined;
      const surname = sibling ? sibling.surname : pick(SURNAMES);
      const familyId = sibling ? sibling.familyId : id('fam');
      const area = pick(AREAS);
      const address: AddressRecord = sibling ? sibling.address : { line1: `${Math.floor(rand() * 90) + 1} ${pick(['Shivranjani', 'Sarjan', 'Anand', 'Krishna', 'Ganesh'])} Society`, area, city: school.city || 'Ahmedabad', district: 'Ahmedabad', state: school.state || 'Gujarat', pin: `3800${String(50 + Math.floor(rand() * 10)).padStart(2, '0')}` };
      if (!sibling) {
        const father = `${pick(FATHERS)} ${surname}`;
        const family: FamilyRecord = { id: familyId, orgId: school.orgId, schoolId: school.id, name: `${surname} family` };
        db.families.push(family);
        const mobile = () => `97${String(10_000_000 + ++mobileCounter * 7).slice(-8)}`;
        const gs: GuardianRecord[] = [{ id: id('grd'), familyId, name: father, relation: 'Father', mobile: mobile(), primary: true, emergency: true, canPickUp: true, receivesMessages: true, occupation: pick(OCCUPATIONS) }];
        if (chance(0.55)) gs.push({ id: id('grd'), familyId, name: `${pick(MOTHERS)} ${surname}`, relation: 'Mother', mobile: mobile(), primary: false, emergency: false, canPickUp: true, receivesMessages: true, occupation: pick(OCCUPATIONS) });
        if (chance(0.1)) gs[0]!.email = `${father.split(' ')[0]!.toLowerCase()}.${surname.toLowerCase()}@example.in`;
        db.guardians.push(...gs);
        familyPool.push({ familyId, surname, classIdx, address });
        if (chance(0.06)) db.pickupPersons.push({ id: id('pku'), familyId, name: `${pick(FATHERS)} ${pick(SURNAMES)}`, relation: 'Uncle / aunt', mobile: mobile(), idProof: 'Driving licence', validTill: addDaysIso(today, 200 + Math.floor(rand() * 150)) });
      }
      admissionCounter++;
      const joinedYear = Math.max(startYear - Math.min(classIdx, 4) * (chance(0.7) ? 1 : 0), startYear - 6);
      const joinedOn = joinedYear === startYear ? addDaysIso(`${startYear}-06-01`, Math.floor(rand() * 20)) : `${joinedYear}-06-${String(10 + Math.floor(rand() * 10))}`;
      const consentCat = chance(0.55);
      const consentAadhaar = chance(0.35);
      const consentApaar = classIdx >= 3 && chance(0.6);
      const rte = classIdx >= 3 && chance(0.06);
      const cwsn = chance(0.02) ? pick(CWSN) : undefined;
      const s: StudentRecord = {
        id: id('stu'),
        orgId: school.orgId,
        schoolId: school.id,
        familyId,
        admissionNo: admissionNumber(school.admissionFormat || 'ADM/{YYYY}/0001', joinedYear, admissionBase + admissionCounter),
        firstName,
        lastName: surname,
        gender,
        dob,
        nationality: 'Indian',
        medium: cls.medium,
        bpl: chance(0.03),
        rte,
        apaarStatus: consentApaar ? 'generated' : classIdx >= 3 ? (chance(0.5) ? 'consent_pending' : 'not_started') : 'not_started',
        joinedOn,
        status: opts.status ?? 'active',
        currentAddress: address,
        permanentAddress: null,
        createdBy: aoName,
        createdAt: now - 100 * 86_400_000,
      };
      if (chance(0.4)) s.middleName = pick(FATHERS);
      if (chance(0.7)) s.bloodGroup = pick(BLOOD);
      s.motherTongue = pick(['Gujarati', 'Gujarati', 'Gujarati', 'Hindi', 'English']);
      if (cwsn) s.cwsn = cwsn;
      if (chance(0.04)) s.medicalAlert = pick(ALERTS);
      if (chance(0.12) && classIdx >= 3) s.previousSchool = pick(PREVIOUS);
      if (chance(0.7)) s.pen = String(10_000_000_000 + Math.floor(rand() * 8_000_000_000));
      if (consentCat) {
        s.category = pick(CATEGORIES);
        s.religion = pick(RELIGIONS);
      }
      if (consentAadhaar) s.aadhaarLast4 = String(1000 + Math.floor(rand() * 8999));
      if (consentApaar) s.apaarId = String(100_000_000_000 + Math.floor(rand() * 800_000_000_000));
      db.students.push(s);

      // consent records for what is stored
      const guardian = db.guardians.find((g) => g.familyId === familyId && g.primary);
      const purposes: ConsentPurpose[] = [];
      if (consentCat) purposes.push('category', 'religion');
      if (consentAadhaar) purposes.push('aadhaar');
      if (consentApaar) purposes.push('apaar');
      for (const purpose of purposes) {
        const rec: StudentConsentRecord = { id: id('csn'), studentId: s.id, guardianId: guardian?.id ?? '', purpose, method: 'signed_form', date: joinedOn, wordingVersion: CONSENT_WORDING_VERSION, scanName: `consent-${s.admissionNo.replace(/\W/g, '-')}.pdf`, recordedBy: aoName, recordedAt: now - 90 * 86_400_000 };
        db.studentConsents.push(rec);
      }

      // documents: the ones the student needs, some missing, some verified
      for (const type of requiredDocs({ category: s.category, rte, cwsn, previousSchool: s.previousSchool, aadhaarConsent: consentAadhaar })) {
        const upload = type === 'birth_certificate' ? 0.9 : type === 'passport_photo' ? 0.85 : 0.55;
        if (!chance(upload)) continue;
        const verified = chance(0.65);
        const doc: StudentDocumentRecord = { id: id('sdc'), studentId: s.id, type: type as StudentDocType, fileName: `${type.replace(/_/g, '-')}-${s.admissionNo.replace(/\W/g, '')}.pdf`, size: 180_000 + Math.floor(rand() * 600_000), version: 1, status: verified ? 'verified' : 'uploaded', uploadedBy: aoName, uploadedAt: now - 80 * 86_400_000, previous: [] };
        if (verified) {
          doc.verifiedBy = aoName;
          doc.verifiedAt = now - 70 * 86_400_000;
        }
        db.studentDocuments.push(doc);
      }
      if (chance(0.5)) s.photoName = `${s.admissionNo.replace(/\W/g, '')}.jpg`;

      const en: EnrolmentRecord = {
        id: id('enr'),
        schoolId: school.id,
        studentId: s.id,
        yearId: year.id,
        classId: cls.id,
        status: s.status,
        from: joinedYear === startYear ? joinedOn : year.start,
        divisions: division ? [{ divisionId: division.id, from: year.start }] : [{ divisionId: null, from: year.start }],
      };
      if (division) en.divisionId = division.id;
      if (s.status === 'left') {
        s.statusDate = addDaysIso(today, -20 - Math.floor(rand() * 30));
        s.statusReason = pick(['Family moved to another city', 'Shifted to another school', 'Parents’ transfer']);
        en.to = s.statusDate;
        en.reason = s.statusReason;
      }
      if (s.status === 'detained') {
        s.statusDate = addDaysIso(today, -60);
        s.statusReason = 'Attendance below the required level';
        en.reason = s.statusReason;
      }
      db.enrolments.push(en);
      created.push({ student: s, division, cls });
      return s;
    };

    slots.forEach((slot, i) => {
      if (unplacedFrom.has(i)) makeStudent(slot.cls, null, {});
      else makeStudent(slot.cls, slot.division, { status: detainedAt.has(i) ? 'detained' : 'active' });
    });
    // unplaced students were taken out of the division numbers (the school total stays the same)
    for (const i of unplacedFrom) {
      const d = slots[i]?.division;
      if (d) d.enrolled -= 1;
    }
    if (school.id === 'sch_bop') {
      // eight who left, spread over the school
      const spread = divisions.filter((_, n) => n % 3 === 0).slice(0, 8);
      for (const d of spread) {
        const cls = classes.get(d.classId);
        if (cls) makeStudent(cls, d, { status: 'left' });
      }
    }

    // roll numbers: alphabetical by first name inside each division, active students only; Classes 9 to 12 are locked
    const byDivision = new Map<string, StudentRecord[]>();
    for (const { student, division } of created) {
      if (!division || student.status === 'left') continue;
      byDivision.set(division.id, [...(byDivision.get(division.id) ?? []), student]);
    }
    db.rollSettings.push({ schoolId: school.id, rule: 'first_name' });
    for (const d of divisions) {
      const list = (byDivision.get(d.id) ?? []).sort((a, b) => a.firstName.localeCompare(b.firstName) || a.admissionNo.localeCompare(b.admissionNo));
      list.forEach((st, n) => {
        const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
        if (en) en.roll = n + 1;
      });
      const cls = classes.get(d.classId);
      const locked = school.id === 'sch_bop' && !!cls && ['9', '10', '11', '12'].includes(cls.key);
      const record: MockDb['divisionRolls'][number] = { divisionId: d.id, locked };
      if (locked) {
        record.lockedBy = 'Anjali Mehta';
        record.lockedAt = now - 40 * 86_400_000;
      }
      db.divisionRolls.push(record);
    }

    // electives: a student takes the group's subjects, as many as it says
    for (const { student, division, cls } of created) {
      if (!division || student.status === 'left') continue;
      for (const g of db.electiveGroups.filter((x) => x.yearId === year.id && x.classId === cls.id && x.stream === (division.stream ?? ''))) {
        if (g.subjectIds.length === 0 || chance(0.08)) continue;
        const shuffled = [...g.subjectIds].sort(() => rand() - 0.5);
        db.subjectChoices.push({ id: id('sch'), studentId: student.id, yearId: year.id, groupId: g.id, subjectIds: shuffled.slice(0, g.chooseN) });
      }
    }

    // school total
    school.counts.students = db.enrolments.filter((e) => e.schoolId === school.id && e.yearId === year.id && (e.status === 'active' || e.status === 'detained')).length;

    // corrections (Bopal only): two waiting for the Principal, one decided
    if (school.id === 'sch_bop') {
      const some = created.filter((c) => c.student.status === 'active').slice(40, 60);
      const rohan = ao?.personId ?? 'per_rohan';
      const [a, b, c] = [some[0]?.student, some[1]?.student, some[2]?.student];
      if (a)
        db.studentCorrections.push({ id: id('crq'), schoolId: school.id, studentId: a.id, field: 'dob', oldValue: a.dob, newValue: addDaysIso(a.dob, 12), reason: 'The birth certificate shows a different date', documentName: 'birth-certificate-scan.pdf', status: 'pending', raisedByPersonId: rohan, raisedBy: aoName, raisedAt: now - 2 * 86_400_000 });
      if (b)
        db.studentCorrections.push({ id: id('crq'), schoolId: school.id, studentId: b.id, field: 'lastName', oldValue: b.lastName, newValue: `${b.lastName}-Shah`, reason: 'Surname changed after the parents’ affidavit', documentName: 'affidavit.pdf', status: 'pending', raisedByPersonId: rohan, raisedBy: aoName, raisedAt: now - 86_400_000 });
      if (c)
        db.studentCorrections.push({ id: id('crq'), schoolId: school.id, studentId: c.id, field: 'firstName', oldValue: 'Aryan', newValue: c.firstName, reason: 'Spelling on the school record was wrong', documentName: 'birth-certificate-scan.pdf', status: 'approved', raisedByPersonId: rohan, raisedBy: aoName, raisedAt: now - 20 * 86_400_000, decidedBy: 'Kiran Desai', decidedAt: now - 19 * 86_400_000 });
    }
  }
}
