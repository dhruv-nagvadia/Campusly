import { copyClasses } from './academicService';
import type { MockDb } from './db';
import { applicationSeed } from './applicationSeed';
import { enquirySeed } from './enquirySeed';
import { defaultSettings } from './admissionService';

/**
 * Demo data of flow 10. Demo School Bopal admits for its Upcoming year 2027-28: the classes and divisions of 2026-27 are
 * copied into it (capacity kept, nobody placed yet) so seats can be counted, the season rules are saved, then the enquiries
 * (enquirySeed.ts) and applications (applicationSeed.ts) are added. Other schools have no admission data yet: their
 * settings are made with the defaults on first use.
 */
export function seedAdmissions(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  const cur = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  const up = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'upcoming');
  if (!school || !cur || !up) return;
  if (!db.classes.some((c) => c.yearId === up.id)) copyClasses(db, cur, up);

  const settings = defaultSettings(db, school);
  settings.yearId = up.id;
  settings.open = true;
  settings.cutoffDate = `${up.start.slice(0, 4)}-03-31`;
  settings.registrationFee = 500;
  settings.offerDays = 7;
  settings.interactionFromClass = '1';
  settings.rteClass = 'nursery';
  settings.rtePercent = 25;
  settings.managementLimit = { nursery: 4, '1': 4, '5': 2 };
  settings.extras = ['category', 'motherTongue', 'medicalAlert'];
  settings.updatedBy = 'Kiran Desai';
  settings.updatedAt = now - 20 * 86_400_000;
  db.admissionSettings.push(settings);

  enquirySeed(db, now);
  applicationSeed(db, now);
}
