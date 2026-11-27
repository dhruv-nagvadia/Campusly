import { CAL_TEXTS, calAddDays, dateRangeText, seriesDates } from '@/domain/calendar';
import { id } from '@/lib/ids';
import { audienceOf, dayOf, linkEntry, resolveEntry, uncoveredGroups } from './calendarCore';
import type { CalendarEntryRecord, CalendarNoticeRecord, MockDb } from './db';

/**
 * Demo of Flow 14a-3 on Demo School Bopal (relative to the build day, Current year): exams, PTMs and events shown to parents (some for one class
 * only), a staff-only meeting, a weekly Assembly series, the next Flow 6 holiday shown as a copy, an entry moved 3 days ago and an Activity
 * cancelled 2 days ago (both with their notices and the 14-day tag), an Annual Day entry linked to the open consent form and a PTM entry linked
 * to the open poll. The closing dates of the two open forms are derived, not stored. Messages are written as counts only: the seed takes no credits.
 */

const DAY = 86_400_000;
const SCHOOL = 'sch_bop';
const KIRAN = 'Kiran Desai';

export function seedCalendarDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === SCHOOL && y.status === 'current');
  if (!school || !year) return;
  const today = dayOf(now);
  const clamp = (date: string): string => (date < year.start ? year.start : date > year.end ? year.end : date);
  const d = (n: number): string => clamp(calAddDays(today, n));
  const classId = (key: string): string[] => {
    const c = db.classes.find((v) => v.schoolId === SCHOOL && v.yearId === year.id && v.key === key);
    return c ? [c.id] : [];
  };
  const entry = (p: Partial<CalendarEntryRecord> & Pick<CalendarEntryRecord, 'title' | 'type' | 'from'>): CalendarEntryRecord => {
    const shown = p.showToParents ?? true;
    const e: CalendarEntryRecord = {
      id: id('cal'),
      schoolId: SCHOOL,
      yearId: year.id,
      source: 'own',
      sourceIds: [],
      to: p.from,
      classIds: [],
      showToParents: shown,
      everShown: shown,
      status: 'active',
      note: '',
      remind: false,
      version: 1,
      createdBy: KIRAN,
      createdAt: now - 20 * DAY,
      history: [{ at: now - 20 * DAY, by: KIRAN, text: 'Created.', kind: 'created' }],
      ...p,
    };
    if (shown && e.history.length === 1) e.history.push({ at: now - 20 * DAY, by: KIRAN, text: 'Shown to parents.', kind: 'shown' });
    db.calendarEntries.push(e);
    return e;
  };
  const notice = (e: CalendarEntryRecord, kind: CalendarNoticeRecord['kind'], text: string, at: number, extra: Partial<CalendarNoticeRecord> = {}): CalendarNoticeRecord => {
    const aud = audienceOf(db, school, year.id, e.classIds);
    const n: CalendarNoticeRecord = {
      id: id('cnt'),
      entryId: e.id,
      schoolId: SCHOOL,
      kind,
      at,
      text,
      classIds: [...e.classIds],
      families: aud.familyIds.length,
      guardians: aud.guardians.length,
      whatsApp: Math.floor(aud.guardians.length * 0.8),
      sms: Math.floor(aud.guardians.length * 0.12),
      short: 0,
      released: true,
      ...extra,
    };
    db.calendarNotices.push(n);
    return n;
  };
  const circularByTitle = (t: string) => db.circulars.find((c) => c.schoolId === SCHOOL && c.yearId === year.id && c.title === t && c.status === 'sent');

  entry({ title: 'Unit test 2', type: 'exam', from: d(6), to: d(10), classIds: classId('5'), remind: true, note: 'English, Maths and EVS. Morning session, 9:00 to 11:00.' });
  entry({ title: 'Half-yearly exam', type: 'exam', from: d(35), to: d(44), remind: true, note: 'The date sheet is shared one week before.' });
  const ptm = entry({ title: 'Parent-teacher meeting, Classes 2 and 3', type: 'ptm', from: d(12), classIds: [...classId('2'), ...classId('3')], remind: true, note: 'Choose a slot in the poll.' });
  entry({ title: 'Parent-teacher meeting, Class 5', type: 'ptm', from: d(14), classIds: classId('5'), note: '10:00 to 13:00 in the classrooms.' });
  entry({ title: 'Science exhibition', type: 'event', from: d(9), classIds: classId('7'), note: 'Models and a one-page note. Parents are welcome from 11:00.' });
  const annual = entry({ title: 'Annual Day', type: 'event', from: d(20), remind: true, note: 'Rehearsals start after school.' });
  entry({ title: 'Staff meeting', type: 'event', from: d(3), showToParents: false, note: 'Library, 15:15. Agenda: Annual Day duties.' });

  // a weekly Assembly series on the next Monday
  let monday = calAddDays(today, 1);
  while (new Date(`${monday}T00:00:00Z`).getUTCDay() !== 1) monday = calAddDays(monday, 1);
  const seriesId = id('cser');
  seriesDates(monday, 'weekly', calAddDays(monday, 49))
    .filter((date) => date <= year.end)
    .slice(0, 8)
    .forEach((date) => entry({ title: 'Morning assembly: house presentation', type: 'activity', from: date, seriesId, note: 'In the ground at 8:00.' }));

  // a date moved 3 days ago, parents told
  const moved = entry({ title: 'Sports day', type: 'event', from: d(8), previousFrom: d(5), previousTo: d(5), note: 'Whole school at the ground.', version: 2 });
  const movedAt = now - 3 * DAY;
  moved.tag = { kind: 'moved', text: CAL_TEXTS.movedTag(d(5), d(5), moved.from, moved.to), at: movedAt, oldFrom: d(5), oldTo: d(5) };
  const mn = notice(moved, 'moved', CAL_TEXTS.moved(moved.title, dateRangeText(d(5), d(5)), dateRangeText(moved.from, moved.to)), movedAt, { oldFrom: d(5), oldTo: d(5) });
  moved.history.push({ at: movedAt, by: KIRAN, text: `Moved from ${dateRangeText(d(5), d(5))} to ${dateRangeText(moved.from, moved.to)}. ${mn.families} families told.`, kind: 'moved' });
  moved.updatedBy = KIRAN;
  moved.updatedAt = movedAt;

  // an Activity cancelled 2 days ago, parents told
  const cancelledAt = now - 2 * DAY;
  const quiz = entry({ title: 'Inter-house quiz', type: 'activity', from: d(7), classIds: classId('7'), note: 'In the hall.', version: 2 });
  quiz.status = 'cancelled';
  quiz.cancelReason = 'The hall is not available that day.';
  quiz.cancelledAt = cancelledAt;
  quiz.cancelledBy = KIRAN;
  quiz.tag = { kind: 'cancelled', text: CAL_TEXTS.cancelTag(quiz.cancelReason), at: cancelledAt };
  const qn = notice(quiz, 'cancelled', CAL_TEXTS.cancelled(quiz.title, dateRangeText(quiz.from, quiz.to)), cancelledAt);
  quiz.history.push({ at: cancelledAt, by: KIRAN, text: `${CAL_TEXTS.cancelTag(quiz.cancelReason)} ${qn.families} families told.`, kind: 'cancelled' });
  quiz.updatedBy = KIRAN;
  quiz.updatedAt = cancelledAt;

  // the next Flow 6 holiday, shown as a copy
  const next = uncoveredGroups(db, year, db.calendarEntries.filter((e) => e.schoolId === SCHOOL && e.yearId === year.id)).find((g) => g.source === 'holiday' && g.from > today);
  if (next) {
    const copy = entry({ title: next.title, type: 'holiday', from: next.from, to: next.to, source: 'holiday', sourceIds: next.ids });
    const r = resolveEntry(db, copy);
    copy.title = r.title;
    copy.from = r.from;
    copy.to = r.to;
  }

  // links to the two open forms of 14a-2
  const poll = circularByTitle('PTM slot preference');
  if (poll) linkEntry(db, ptm, poll);
  const consent = circularByTitle('Annual Day participation');
  if (consent) linkEntry(db, annual, consent);
}
