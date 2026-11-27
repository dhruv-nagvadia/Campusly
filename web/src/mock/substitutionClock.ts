import { addDaysIso } from '@/domain/academic';
import { slotLabelText } from '@/domain/substitution';
import { rangeText } from '@/domain/timetable';
import { istMinutes, calendarKind, tell } from './staffAttendanceService';
import { deriveNeeds, divisionLabelOf, liveRowFor, managerPeople, proxyRulesRec, type SubX } from './substitutionCore';
import { ttDayOf } from './timetableService';
import type { SubstitutionRecord } from './db';
import { staffName } from './leaveService';

/**
 * Clock jobs of flow 13e (R48, R53, section 7 of the staff brief). There is no real scheduler in the simulated backend, so these run
 * when any proxy screen is read and are remembered on the rules record, so each message goes out once:
 * - evening before: at the school's evening notice time, every substitute is told about their periods on the next school day;
 * - morning: from 07:00 on a school day, substitutes are reminded, and the chart managers hear "N teachers away today, M periods to cover";
 * - period still open: when an uncovered period is about to start (alert minutes), the chart managers are told once.
 * A person who was told about a period after the notice time (a proxy given that evening or morning) is not told twice.
 */

const MORNING_MIN = 7 * 60;
const MIN_MS = 60_000;

const toMin = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

const isSchoolDay = (x: SubX, date: string): boolean => calendarKind(x.db, x.school.id, date).kind === 'working' && !!ttDayOf(date);

/** Tells each substitute (and a fallback supervisor) of the date about their periods, unless already told since `since`. Returns how many were told. */
function remind(x: SubX, date: string, since: number, lead: string): number {
  const rows = x.db.substitutions.filter((r) => r.schoolId === x.school.id && r.date === date && r.status === 'Assigned' && r.substituteId && (r.notifiedAt === null || r.notifiedAt < since));
  const people = new Map<string, SubstitutionRecord[]>();
  for (const r of rows) {
    const who = r.substituteId ?? '';
    const list = people.get(who);
    if (list) list.push(r);
    else people.set(who, [r]);
  }
  for (const [staffId, list] of people) {
    const st = x.db.staff.find((s) => s.id === staffId);
    if (!st) continue;
    const lines = list.sort((p, q) => p.start.localeCompare(q.start)).map((r) => `${divisionLabelOf(x.db, r.divisionId)} ${slotLabelText(r.slot)} ${rangeText(r.start, r.end)}`);
    tell(x.db, st.personId, `${lead}: ${lines.join('; ')}.`);
    for (const r of list) r.notifiedAt = x.now;
  }
  return people.size;
}

export function runProxyClock(x: SubX): void {
  const rec = proxyRulesRec(x.db, x.school);
  const nowMin = istMinutes(x.now);
  const startOfMinute = (min: number): number => x.now - (nowMin - min) * MIN_MS;

  // Evening before.
  const eveningMin = toMin(rec.rules.eveningNotice);
  if (nowMin >= eveningMin) {
    let target = addDaysIso(x.today, 1);
    for (let i = 0; i < 10 && !isSchoolDay(x, target); i++) target = addDaysIso(target, 1);
    if (isSchoolDay(x, target) && rec.eveningSentFor !== target) {
      rec.eveningSentFor = target;
      remind(x, target, startOfMinute(eveningMin), 'Planned proxy tomorrow');
    }
  }

  if (!isSchoolDay(x, x.today)) return;

  // Morning reminder and the absence list.
  if (nowMin >= MORNING_MIN && rec.morningSentFor !== x.today) {
    rec.morningSentFor = x.today;
    remind(x, x.today, startOfMinute(MORNING_MIN), 'Proxy today');
    const derived = deriveNeeds(x, x.today);
    const away = new Set(derived.needs.map((n) => n.absent.id));
    if (derived.needs.length > 0) {
      const text = `${away.size} ${away.size === 1 ? 'teacher' : 'teachers'} away today, ${derived.needs.length} ${derived.needs.length === 1 ? 'period' : 'periods'} to cover. Open Substitutions to assign.`;
      for (const p of managerPeople(x.db, x.school, x.today)) tell(x.db, p, text);
    }
  }

  // A period that is about to start and has nobody.
  const derived = deriveNeeds(x, x.today);
  const kept = (rec.openAlerted ?? []).filter((k) => k.startsWith(`${x.today}|`));
  for (const n of derived.needs) {
    if (n.wholeDay || liveRowFor(x.db, x.school.id, n.key) || kept.includes(n.key)) continue;
    if (nowMin < n.startMin - rec.rules.alertMinutes || nowMin >= n.endMin) continue;
    kept.push(n.key);
    for (const p of managerPeople(x.db, x.school, x.today, n.division.cls.key)) tell(x.db, p, `${n.division.label}, ${slotLabelText(n.slot)} has no teacher (${staffName(x.db, n.absent)} is away). It starts at ${n.start}.`);
  }
  rec.openAlerted = kept;
}
