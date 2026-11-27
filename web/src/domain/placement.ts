import type { RollRule, StudentGender } from './students';

/**
 * Flow 9 (divisions, roll numbers, balance, photo names): pure rules shared by the screens and the mock server.
 * Brief: docs/flows/9-student-records-import/0-requirements.md sections 4, 5 and 13.
 */

/* ---------- roll numbers (FR-13-11) ---------- */

export interface RollCandidate {
  id: string;
  firstName: string;
  middleName?: string | undefined;
  lastName: string;
  gender: StudentGender;
  admissionNo: string;
}

const text = (a: string, b: string): number => a.localeCompare(b, 'en', { sensitivity: 'base' });
const natural = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
const byFirst = (a: RollCandidate, b: RollCandidate): number => text(a.firstName, b.firstName) || text(a.lastName, b.lastName) || natural(a.admissionNo, b.admissionNo);

const GENDER_BOYS_FIRST: Record<StudentGender, number> = { male: 0, female: 1, other: 2 };
const GENDER_GIRLS_FIRST: Record<StudentGender, number> = { female: 0, male: 1, other: 2 };

/** Sort order of one roll number rule. Ties go to the surname and then to the admission number, so the order never jumps about. */
export function compareForRoll(rule: RollRule, a: RollCandidate, b: RollCandidate): number {
  switch (rule) {
    case 'first_name':
      return byFirst(a, b);
    case 'surname':
      return text(a.lastName, b.lastName) || text(a.firstName, b.firstName) || natural(a.admissionNo, b.admissionNo);
    case 'boys_first':
      return GENDER_BOYS_FIRST[a.gender] - GENDER_BOYS_FIRST[b.gender] || byFirst(a, b);
    case 'girls_first':
      return GENDER_GIRLS_FIRST[a.gender] - GENDER_GIRLS_FIRST[b.gender] || byFirst(a, b);
    case 'admission_no':
      return natural(a.admissionNo, b.admissionNo) || byFirst(a, b);
  }
}

/** The students in the order of the rule: the first one gets roll number 1. */
export const orderForRoll = <T extends RollCandidate>(rule: RollRule, list: readonly T[]): T[] => [...list].sort((a, b) => compareForRoll(rule, a, b));

/* ---------- placing and balancing (BR-13-04, 05) ---------- */

export interface GenderCount {
  total: number;
  boys: number;
  girls: number;
  other: number;
}

const emptyCount = (): GenderCount => ({ total: 0, boys: 0, girls: 0, other: 0 });
const addTo = (c: GenderCount, g: StudentGender): void => {
  c.total += 1;
  if (g === 'male') c.boys += 1;
  else if (g === 'female') c.girls += 1;
  else c.other += 1;
};
const genderCount = (g: StudentGender, c: GenderCount): number => (g === 'male' ? c.boys : g === 'female' ? c.girls : c.other);

export const countByGender = (genders: readonly StudentGender[]): GenderCount => {
  const c = emptyCount();
  for (const g of genders) addTo(c, g);
  return c;
};

export interface PlanDivision {
  id: string;
  capacity: number;
}

export interface PlanStudent {
  id: string;
  gender: StudentGender;
  /** Where the student is now; null for a student who has no division yet. */
  divisionId: string | null;
  /** Kept in this division by a person: never moved by automatic placing or balancing. */
  pinned?: boolean;
}

export interface PlanMove {
  id: string;
  from: string | null;
  to: string;
}

export interface PlanResult {
  moves: PlanMove[];
  before: Record<string, GenderCount>;
  after: Record<string, GenderCount>;
  /** Students who could not be given a seat because every division is full. */
  leftOut: string[];
}

/**
 * Spreads students over the divisions of one class so that every division has (nearly) the same number and the
 * same share of boys and girls, moving as few students as possible. Pinned students stay where they are. A division
 * never goes over its capacity. The balance is by gender only: this school has no results of a last year to balance
 * by (brief 4). With students that are not in a division yet the same function places them in the least-full
 * divisions (give everyone already placed `pinned: true`).
 */
export function planBalance(divisions: readonly PlanDivision[], students: readonly PlanStudent[]): PlanResult {
  const ids = divisions.map((d) => d.id);
  const known = new Set(ids);
  const before: Record<string, GenderCount> = {};
  const after: Record<string, GenderCount> = {};
  for (const id of ids) {
    before[id] = emptyCount();
    after[id] = emptyCount();
  }
  const keep = (s: PlanStudent): boolean => !!s.pinned && s.divisionId !== null && known.has(s.divisionId);
  const movable = students.filter((s) => !keep(s));
  for (const s of students) if (s.divisionId && before[s.divisionId]) addTo(before[s.divisionId]!, s.gender);
  for (const s of students.filter(keep)) addTo(after[s.divisionId!]!, s.gender);
  const GENDERS: StudentGender[] = ['male', 'female', 'other'];

  // 1. how many students each division ends up with: fill the emptiest division first, never past its capacity
  const size = new Map(ids.map((id) => [id, after[id]!.total]));
  const cap = new Map(divisions.map((d) => [d.id, d.capacity]));
  const here = (id: string): number => movable.filter((s) => s.divisionId === id).length;
  let toSeat = movable.length;
  while (toSeat > 0) {
    let pick: string | null = null;
    for (const id of ids) {
      if ((size.get(id) ?? 0) >= (cap.get(id) ?? 0)) continue;
      if (pick === null) pick = id;
      else {
        const a = size.get(id) ?? 0;
        const b = size.get(pick) ?? 0;
        if (a < b || (a === b && here(id) > here(pick))) pick = id;
      }
    }
    if (pick === null) break;
    size.set(pick, (size.get(pick) ?? 0) + 1);
    toSeat -= 1;
  }
  const room = new Map(ids.map((id) => [id, (size.get(id) ?? 0) - after[id]!.total]));

  // 2. how many boys, girls and others each division gets (by number, not by person): the division with the fewest
  //    of that gender and some room goes first; on a tie the one that already holds more of them keeps them
  const quota: Record<string, GenderCount> = {};
  for (const id of ids) quota[id] = emptyCount();
  const holds = (id: string, g: StudentGender): number => movable.filter((s) => s.divisionId === id && s.gender === g).length;
  for (const g of GENDERS) {
    const n = movable.filter((s) => s.gender === g).length;
    for (let k = 0; k < n; k++) {
      let best: string | null = null;
      for (const id of ids) {
        if ((room.get(id) ?? 0) <= 0) continue;
        if (best === null) {
          best = id;
          continue;
        }
        const a = genderCount(g, after[id]!) + genderCount(g, quota[id]!);
        const b = genderCount(g, after[best]!) + genderCount(g, quota[best]!);
        const surplusA = holds(id, g) - genderCount(g, quota[id]!);
        const surplusB = holds(best, g) - genderCount(g, quota[best]!);
        if (a < b || (a === b && surplusA > surplusB) || (a === b && surplusA === surplusB && (room.get(id) ?? 0) > (room.get(best) ?? 0))) best = id;
      }
      if (best === null) break;
      room.set(best, (room.get(best) ?? 0) - 1);
      addTo(quota[best]!, g);
    }
  }

  // 3. who stays and who goes: each division keeps its own students up to the number it is to have, the rest move to
  //    a division that still needs that gender
  const moves: PlanMove[] = [];
  const leftOut: string[] = [];
  const stay = new Set<string>();
  for (const g of GENDERS) {
    for (const id of ids) {
      const mine = movable.filter((s) => s.divisionId === id && s.gender === g);
      const allowed = genderCount(g, quota[id]!);
      for (const s of mine.slice(0, allowed)) stay.add(s.id);
    }
  }
  for (const s of movable) if (stay.has(s.id)) addTo(after[s.divisionId!]!, s.gender);
  for (const g of GENDERS) {
    for (const s of movable.filter((x) => x.gender === g && !stay.has(x.id))) {
      let best: string | null = null;
      let bestNeed = 0;
      for (const id of ids) {
        const have = genderCount(g, after[id]!);
        const want = genderCount(g, quota[id]!) + genderCount(g, countPinned(students, id, keep));
        const open = want - have;
        if (open > bestNeed) {
          best = id;
          bestNeed = open;
        }
      }
      if (best === null) {
        leftOut.push(s.id);
        continue;
      }
      addTo(after[best]!, g);
      moves.push({ id: s.id, from: s.divisionId, to: best });
    }
  }
  // a student who found no seat stays where he or she is
  for (const id of leftOut) {
    const s = students.find((x) => x.id === id);
    if (s?.divisionId && after[s.divisionId]) addTo(after[s.divisionId]!, s.gender);
  }
  return { moves, before, after, leftOut };
}

const countPinned = (students: readonly PlanStudent[], divisionId: string, keep: (s: PlanStudent) => boolean): GenderCount =>
  countByGender(students.filter((s) => keep(s) && s.divisionId === divisionId).map((s) => s.gender));

/* ---------- photo names (screen 17) ---------- */

/** "BOP/2026/0101", "BOP-2026-0101" and "bop20260101" are the same admission number once everything but letters and digits is dropped. */
export const admissionKey = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The part of a file name before the last dot, without any folder: "photos/BOP-2026-0101.jpg" gives "BOP-2026-0101". */
export function photoStem(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

/** Entries of a zip that are folders, hidden files or Mac resource files are not photos and are left out. */
export const isZipJunk = (name: string): boolean => name.endsWith('/') || name.startsWith('__MACOSX/') || (name.split('/').pop() ?? '').startsWith('.');
