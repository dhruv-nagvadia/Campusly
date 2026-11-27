import type { NotesHomeDto } from '@/api/dto/diaryBehaviour';
import { isNotSeenLong } from '@/domain/diaryNotes';
import { currentYear } from './attendanceService';
import type { NoteRecord } from './db';
import { isTeacher } from './diaryAccess';
import { diaryRulesOf, type DiaryX } from './diaryHomeworkService';
import { canOpenCheck, canOpenNotes, isPrincipal, readsDivision } from './diaryNotesAccess';
import { Calendar, currentDivisionOf, daysSinceSent, divisionById, seenOf } from './diaryNotesCore';
import { overviewDto } from './diaryNotesReports';
import { staffReplies } from './diaryNotesService';
import { checkDto } from './diaryNotesViews';

/**
 * Flow 14b-III, screen b21: the figures of the Home cards of notes to parents. One call for every staff role; a field is null where the role has
 * no such card, and a role without a notes page (a Trustee, a Receptionist, ...) gets every field null. Nothing here writes: the one reminder of
 * a note not seen is released only when the class teacher opens the Not seen list (14b-II B4), never from Home.
 */

const EMPTY: Omit<NotesHomeDto, 'notSeenDays'> = { needsReply: null, returned: null, notSeenInClass: null, toCheck: null, waitingForApproval: null, notSeenInSchool: null, month: null };

export function notesHomeDto(x: DiaryX): NotesHomeDto {
  const { db, school, acc, person } = x;
  const rules = diaryRulesOf(db, school.id);
  const base: NotesHomeDto = { ...EMPTY, notSeenDays: rules.notSeenDays };
  if (!canOpenNotes(acc)) return base;
  const year = currentYear(db, school.id);
  if (!year) return { ...base, needsReply: isTeacher(acc) ? 0 : null, returned: isTeacher(acc) ? 0 : null, notSeenInClass: isTeacher(acc) && acc.ownDivisions.size > 0 ? 0 : null };
  const cal = new Calendar(db, year, x.today);
  const notes: NoteRecord[] = db.notes.filter((n) => n.schoolId === school.id && n.yearId === year.id);
  const notSeen = (n: NoteRecord): boolean => isNotSeenLong(seenOf(n), daysSinceSent(n, cal), rules.notSeenDays);
  const out: NotesHomeDto = { ...base };

  if (isTeacher(acc)) {
    const mine = notes.filter((n) => n.writerPersonId === person.id);
    out.needsReply = mine.filter((n) => {
      if (n.status !== 'sent') return false;
      const v = staffReplies(db, n, x.now);
      return v.length > 0 && v[v.length - 1]?.side === 'parent';
    }).length;
    out.returned = mine.filter((n) => n.status === 'returned').length;
    if (acc.ownDivisions.size > 0) {
      out.notSeenInClass = notes.filter((n) => {
        if (!notSeen(n)) return false;
        const current = currentDivisionOf(db, n);
        return acc.ownDivisions.has(n.divisionId) || (!!current && acc.ownDivisions.has(current.id));
      }).length;
    }
  }

  if (canOpenCheck(acc)) out.toCheck = checkDto(x).decidable;

  if (isPrincipal(acc)) {
    const own = (n: NoteRecord): boolean => readsDivision(db, acc, divisionById(db, n.divisionId));
    out.waitingForApproval = notes.filter((n) => n.status === 'awaiting' && own(n)).length;
    out.notSeenInSchool = notes.filter((n) => notSeen(n) && own(n)).length;
    const o = overviewDto(x, {});
    out.month = { label: o.monthLabel, notes: o.tiles.notesThisMonth, appreciation: o.tiles.appreciation, behaviour: o.tiles.behaviour, acknowledgedPercent: o.tiles.acknowledgedPercent };
  }
  return out;
}
