import type {
  MarkImportInputDto,
  MarkImportRejectedRowDto,
  MarkImportResultDto,
  MarkImportTemplateDto,
  MarkOtherSaveDto,
  MarkOverwrittenCellDto,
  MarkKeptCellDto,
  MarkRoundedCellDto,
  MarkSendBackInputDto,
  MarkSendBackResultDto,
  MarkSheetSaveInputDto,
  MarkSheetSaveResultDto,
} from '@/api/dto/marks';
import {
  MARKS_ERRORS,
  MARKS_TEXTS,
  MARK_HISTORY_CELLS_MAX,
  MARK_IMPORT_MAX_ROWS,
  MARK_IMPORT_REJECTED_SHOWN,
  MARK_ON_BEHALF_REASON_MAX,
  MARK_ON_BEHALF_REASON_MIN,
  MARK_SEND_BACK_NOTE_MAX,
  MARK_SEND_BACK_NOTE_MIN,
  markImportCsv,
  markTemplateCsv,
  matchImportHeaders,
  parseImportValue,
  parseMarkValue,
  type MarkHistoryAction,
  type MarkImportMatch,
  type MarkValue,
} from '@/domain/marks';
import type { ExamRecord, MarkCellStore, MarkSheetRecord } from './db';
import { fail } from './examCore';
import { forbidden } from './http';
import {
  addHistory,
  cellOf,
  divisionLabel,
  err,
  needWritable,
  priorAnswer,
  rememberAnswer,
  requestKey,
  rosterIndex,
  roleOnSheet,
  sheetLabel,
  sheetState,
  subjectNameOf,
  tellPerson,
  validRequestId,
  marksSettingsOf,
  studentName,
  type MarksX,
  type SheetRole,
} from './marksCore';
import { sheetDto } from './marksViews';
import { logEvent } from './services';

/**
 * Writes on one sheet (Flow 15b-1): save a draft, submit, correct after submit (MC7 to MC11), enter on behalf (MC13), send back (MC12) and import from a
 * file (MC16, MC17). One function, `applyChanges`, writes the cells for a save and for an import, so the history, the revision and the owner line are
 * the same. A request is all or nothing for wrong cells (MD5); a refused submit still keeps the typed cells (MC9).
 */

/* ---------- gates ---------- */

/** Who may write on this sheet (MC14): the owner or the exam cell in its scope. Throws the refusal the table of 19.8 names. */
function needWrite(x: MarksX, e: ExamRecord, s: MarkSheetRecord): SheetRole {
  if (x.acc.kind === 'trustee') throw forbidden('READ_ONLY', MARKS_TEXTS.trusteeRead);
  if (x.acc.kind === 'office') throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  const role = roleOnSheet(x, e, s);
  if (!role.writes) {
    if (x.acc.cell) throw forbidden('OUT_OF_SCOPE', MARKS_ERRORS.OUT_OF_SCOPE.message);
    throw forbidden('NOT_ALLOTTED', MARKS_TEXTS.notAllotted(divisionLabel(x.db, s.divisionId), subjectNameOf(x.db, s.subjectId)));
  }
  needWritable(x, e, s.classId);
  return role;
}

const reasonOf = (raw: unknown): string => (typeof raw === 'string' ? raw.trim() : '');

/** The first write of the exam cell on a sheet it does not own needs a reason, kept once on the sheet (MC13). */
function behalfReason(role: SheetRole, s: MarkSheetRecord, raw: unknown): string | null {
  if (role.isOwner || !role.cell || s.behalf) return null;
  const reason = reasonOf(raw);
  if (reason.length < MARK_ON_BEHALF_REASON_MIN || reason.length > MARK_ON_BEHALF_REASON_MAX) {
    const m = `Say why you are entering these marks (${MARK_ON_BEHALF_REASON_MIN} to ${MARK_ON_BEHALF_REASON_MAX} characters).`;
    throw err('ON_BEHALF_REASON_REQUIRED', { message: m, fields: { onBehalfReason: m } });
  }
  return reason;
}

/* ---------- the cells ---------- */

interface Change {
  studentId: string;
  componentId: string;
  oldValue: MarkValue;
  newValue: MarkValue;
}

interface Wanted {
  studentId: string;
  componentId: string;
  value: MarkValue;
}

const WRITE_ACTIONS: readonly MarkHistoryAction[] = ['saved_draft', 'submitted', 'edited_after_submit', 'entered_on_behalf', 'imported'];

function setCell(s: MarkSheetRecord, c: Change, revision: number, at: number, by: string): void {
  if (c.newValue === null) {
    const cols = s.values[c.studentId];
    if (cols) {
      delete cols[c.componentId];
      if (Object.keys(cols).length === 0) delete s.values[c.studentId];
    }
    return;
  }
  const cell: MarkCellStore = [c.newValue, at, revision, by];
  (s.values[c.studentId] ??= {})[c.componentId] = cell;
}

interface Applied {
  changed: Change[];
  unchanged: number;
  overwritten: MarkOverwrittenCellDto[];
  keptNewer: MarkKeptCellDto[];
  otherSaves: MarkOtherSaveDto[];
  correction: boolean;
}

/**
 * Writes the wanted cells into the sheet: later write wins cell by cell (MC10), a cell newer than the request's `clientSavedAt` is kept, a changed cell
 * moves the revision and writes one history line. On a Submitted sheet it is a correction and a new version at once (MC11).
 */
function applyChanges(
  x: MarksX,
  s: MarkSheetRecord,
  role: SheetRole,
  wanted: readonly Wanted[],
  o: { baseRevision: number; clientSavedAt: number; action: MarkHistoryAction; note: string | null; reason: string | null; names: { student: Map<string, string>; comp: Map<string, string> }; forSubmit: boolean },
): Applied {
  const res: Applied = { changed: [], unchanged: 0, overwritten: [], keptNewer: [], otherSaves: [], correction: false };
  const mine = x.person.id;
  for (const w of wanted) {
    const stored = s.values[w.studentId]?.[w.componentId];
    const old = stored?.[0] ?? null;
    if (old === w.value) {
      res.unchanged += 1;
      continue;
    }
    const sn = o.names.student.get(w.studentId) ?? '';
    const cn = o.names.comp.get(w.componentId) ?? '';
    if (stored && o.clientSavedAt < stored[1]) {
      res.keptNewer.push({ studentId: w.studentId, componentId: w.componentId, studentName: sn, componentName: cn, keptValue: old, keptAt: stored[1] });
      continue;
    }
    if (stored && stored[2] > o.baseRevision && stored[3] !== mine) {
      res.overwritten.push({ studentId: w.studentId, componentId: w.componentId, studentName: sn, componentName: cn, theirValue: old, yourValue: w.value, theirName: x.db.people.find((p) => p.id === stored[3])?.name ?? '', theirAt: stored[1] });
    }
    res.changed.push({ studentId: w.studentId, componentId: w.componentId, oldValue: old, newValue: w.value });
  }
  for (const h of x.db.markHistory) {
    if (h.sheetId === s.id && h.revision > o.baseRevision && h.byPersonId !== mine && WRITE_ACTIONS.includes(h.action) && h.changed > 0) res.otherSaves.push({ byName: h.byName, at: h.at, cells: h.changed });
  }
  if (res.changed.length === 0) return res;
  // the owner moved since the last write (M31): one line, nothing else changes
  if (role.owner.staffId !== s.lastOwnerId && s.firstSavedAt !== null) {
    const was = s.lastOwnerId ? x.db.staff.find((v) => v.id === s.lastOwnerId) : undefined;
    const wasName = was ? (x.db.people.find((p) => p.id === was.personId)?.name ?? '') : 'nobody';
    addHistory(x, s, { action: 'owner_changed', summary: `Teacher changed from ${wasName} to ${role.owner.name ?? 'nobody'}` });
  }
  s.lastOwnerId = role.owner.staffId;
  s.revision += 1;
  for (const c of res.changed) setCell(s, c, s.revision, x.now, mine);
  s.firstSavedAt ??= x.now;
  s.lastSavedAt = x.now;
  s.lastSavedBy = mine;
  if (s.version === 0) s.version = 1;
  const behalfNow = role.cell && !role.isOwner;
  if (behalfNow && !s.behalf && o.reason) {
    s.behalf = { reason: o.reason, byPersonId: mine, forStaffId: role.owner.staffId, at: x.now };
    if (role.owner.personId) tellPerson(x.db, role.owner.personId, MARKS_TEXTS.notifyOnBehalf(x.person.name, sheetLabel(x.db, s), o.reason));
  }
  const listed = res.changed.slice(0, MARK_HISTORY_CELLS_MAX);
  const base = { cells: listed, changed: res.changed.length, onBehalfOf: behalfNow ? role.owner.name : null };
  if (s.submitted) {
    res.correction = true;
    s.version += 1;
    s.submittedBy = mine;
    s.submittedAt = x.now;
    addHistory(x, s, { ...base, action: o.action === 'imported' ? 'imported' : 'edited_after_submit', summary: `${res.changed.length} ${res.changed.length === 1 ? 'mark' : 'marks'} changed after submit`, note: o.note });
  } else {
    addHistory(x, s, { ...base, action: o.action === 'imported' ? 'imported' : behalfNow ? 'entered_on_behalf' : 'saved_draft', summary: `${res.changed.length} ${res.changed.length === 1 ? 'mark' : 'marks'} ${o.action === 'imported' ? 'imported' : 'saved'}`, note: o.note });
  }
  return res;
}

/** Students (counted) who still have an empty cell: the ones Submit asks for (MC9). */
function missingStudents(x: MarksX, e: ExamRecord, s: MarkSheetRecord): { studentId: string; name: string }[] {
  const st = sheetState(x.db, e, s, rosterIndex(x.db, e.yearId), x.today);
  return st.counted.filter((r) => st.comps.some((c) => cellOf(s, r.student.id, c.id) === null)).map((r) => ({ studentId: r.student.id, name: studentName(r.student) }));
}

const namesOf = (x: MarksX, e: ExamRecord, s: MarkSheetRecord): { student: Map<string, string>; comp: Map<string, string> } => {
  const st = sheetState(x.db, e, s, rosterIndex(x.db, e.yearId), x.today);
  return { student: new Map(st.rows.map((r) => [r.student.id, studentName(r.student)])), comp: new Map(st.comps.map((c) => [c.id, c.name])) };
};

/* ---------- save and submit ---------- */

type SaveAnswer = Omit<MarkSheetSaveResultDto, 'sheet'>;

export function saveMarkSheet(x: MarksX, e: ExamRecord, s: MarkSheetRecord, input: MarkSheetSaveInputDto): MarkSheetSaveResultDto {
  const role = needWrite(x, e, s);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('save', s.id, requestId);
  const prior = priorAnswer<SaveAnswer>(x.db, x.school.id, key);
  if (prior) return { ...prior, sheet: sheetDto(x, e, s), duplicate: true };
  const body = input as Partial<MarkSheetSaveInputDto>;
  if (!Array.isArray(body.cells)) throw err('VALIDATION_ERROR', { fields: { cells: 'Send the cells you changed.' } });
  const baseRevision = typeof body.baseRevision === 'number' && Number.isFinite(body.baseRevision) ? body.baseRevision : s.revision;
  const clientSavedAt = typeof body.clientSavedAt === 'number' && Number.isFinite(body.clientSavedAt) ? body.clientSavedAt : x.now;
  const settings = marksSettingsOf(x.db, x.school.id);
  const st = sheetState(x.db, e, s, rosterIndex(x.db, e.yearId), x.today);
  const compById = new Map(st.comps.map((c) => [c.id, c]));
  const rowById = new Map(st.rows.map((r) => [r.student.id, r]));
  const problems: { index: number; studentId: string; componentId: string; message: string }[] = [];
  const wanted = new Map<string, Wanted & { typed: string; rounded?: number; index: number }>();
  body.cells.forEach((c, index) => {
    const studentId = String((c as { studentId?: unknown })?.studentId ?? '');
    const componentId = String((c as { componentId?: unknown })?.componentId ?? '');
    const typed = String((c as { value?: unknown })?.value ?? '');
    const row = rowById.get(studentId);
    const comp = compById.get(componentId);
    if (!row || !comp) return void problems.push({ index, studentId, componentId, message: 'This cell is not on this sheet.' });
    if (row.kind === 'leaver') return void problems.push({ index, studentId, componentId, message: `${studentName(row.student)} has left this division.` });
    const p = parseMarkValue(typed, comp.max, { halfMarks: settings.halfMarks, short: comp.short });
    if (!p.ok) return void problems.push({ index, studentId, componentId, message: p.message });
    wanted.set(`${studentId}|${componentId}`, { studentId, componentId, value: p.value, typed, index, ...(p.rounded !== undefined ? { rounded: p.rounded } : {}) });
  });
  if (problems.length > 0) {
    throw err('INVALID_VALUE', { fields: Object.fromEntries(problems.map((p) => [`cells.${p.index}.value`, p.message])), details: { cells: problems } });
  }
  const list = [...wanted.values()];
  if (s.submitted) {
    const clear = list.find((w) => w.value === null && cellOf(s, w.studentId, w.componentId) !== null);
    if (clear) throw err('CANNOT_CLEAR_SUBMITTED', { fields: { [`cells.${clear.index}.value`]: MARKS_ERRORS.CANNOT_CLEAR_SUBMITTED.message } });
  }
  const wantsSubmit = body.submit === true && !s.submitted;
  const diffs = list.some((w) => cellOf(s, w.studentId, w.componentId) !== w.value);
  const reason = diffs || wantsSubmit ? behalfReason(role, s, body.onBehalfReason) : null;
  const applied = applyChanges(x, s, role, list, { baseRevision, clientSavedAt, action: 'saved_draft', note: null, reason, names: namesOf(x, e, s), forSubmit: wantsSubmit });
  const rounded: MarkRoundedCellDto[] = list
    .filter((w) => w.rounded !== undefined && applied.changed.some((c) => c.studentId === w.studentId && c.componentId === w.componentId))
    .map((w) => ({ studentId: w.studentId, componentId: w.componentId, typed: w.typed, stored: w.rounded as number }));
  if (applied.changed.length > 0) logEvent(applied.correction ? 'marks_corrected' : 'marks_saved', `${sheetLabel(x.db, s)} ${e.name}: ${applied.changed.length} marks by ${x.person.name}`, x.person.id);
  let submitted = applied.correction;
  if (wantsSubmit) {
    if (st.students === 0) throw err('NO_STUDENTS');
    const missing = missingStudents(x, e, s);
    if (missing.length > 0) {
      throw err('STUDENTS_WITHOUT_MARKS', { message: MARKS_TEXTS.studentsWithoutMarks(missing.length), details: { count: missing.length, students: missing.slice(0, 20) } });
    }
    s.submitted = true;
    delete s.sentBackAt;
    s.version += 1;
    s.submittedBy = x.person.id;
    s.submittedAt = x.now;
    s.lastSavedAt = x.now;
    s.lastSavedBy = x.person.id;
    s.firstSavedAt ??= x.now;
    const behalfNow = role.cell && !role.isOwner;
    addHistory(x, s, { action: 'submitted', summary: `Submitted: ${st.students} ${st.students === 1 ? 'student' : 'students'}`, onBehalfOf: behalfNow ? role.owner.name : null });
    logEvent('marks_submitted', `${sheetLabel(x.db, s)} ${e.name} by ${x.person.name}`, x.person.id);
    submitted = true;
  }
  const message = submitted && !applied.correction ? MARKS_TEXTS.submitted : applied.correction ? MARKS_TEXTS.correctionSaved : applied.changed.length > 0 ? MARKS_TEXTS.draftSaved : MARKS_TEXTS.nothingChanged;
  const answer: SaveAnswer = {
    changed: applied.changed.length,
    unchanged: applied.unchanged,
    rounded,
    overwritten: applied.overwritten,
    keptNewer: applied.keptNewer,
    otherSaves: applied.otherSaves,
    submitted,
    correction: applied.correction,
    duplicate: false,
    message,
  };
  rememberAnswer(x.db, x.school.id, key, answer, x.now);
  return { ...answer, sheet: sheetDto(x, e, s) };
}

/* ---------- send back ---------- */

type SendBackAnswer = Omit<MarkSendBackResultDto, 'sheet'>;

export function sendBackMarkSheet(x: MarksX, e: ExamRecord, s: MarkSheetRecord, input: MarkSendBackInputDto): MarkSendBackResultDto {
  if (x.acc.kind === 'trustee') throw forbidden('READ_ONLY', MARKS_TEXTS.trusteeRead);
  const role = roleOnSheet(x, e, s);
  if (!role.cell) throw x.acc.cell ? forbidden('OUT_OF_SCOPE', MARKS_ERRORS.OUT_OF_SCOPE.message) : forbidden('NOT_ALLOWED', 'Only the exam cell sends a sheet back.');
  needWritable(x, e, s.classId);
  const requestId = validRequestId(input.clientRequestId);
  const note = reasonOf((input as Partial<MarkSendBackInputDto>).note);
  if (note.length < MARK_SEND_BACK_NOTE_MIN || note.length > MARK_SEND_BACK_NOTE_MAX) {
    const m = `Write ${MARK_SEND_BACK_NOTE_MIN} to ${MARK_SEND_BACK_NOTE_MAX} characters.`;
    throw err('VALIDATION_ERROR', { fields: { note: m } });
  }
  const key = requestKey('send-back', s.id, requestId);
  const prior = priorAnswer<SendBackAnswer>(x.db, x.school.id, key);
  if (prior) return { ...prior, sheet: sheetDto(x, e, s), duplicate: true };
  if (!s.submitted) throw err('NOT_SUBMITTED');
  s.submitted = false;
  s.sentBackAt = x.now;
  s.version += 1;
  addHistory(x, s, { action: 'sent_back', summary: 'Sent back', note, onBehalfOf: null });
  const told = !!role.owner.personId && tellPerson(x.db, role.owner.personId, MARKS_TEXTS.notifySentBack(sheetLabel(x.db, s), note.replace(/[.\s]+$/, '')));
  logEvent('marks_sent_back', `${sheetLabel(x.db, s)} ${e.name} sent back by ${x.person.name}: ${note}`, x.person.id);
  const answer: SendBackAnswer = { teacherTold: told, duplicate: false, message: MARKS_TEXTS.sentBack };
  rememberAnswer(x.db, x.school.id, key, answer, x.now);
  return { ...answer, sheet: sheetDto(x, e, s) };
}

/* ---------- import ---------- */

export function importTemplate(x: MarksX, e: ExamRecord, s: MarkSheetRecord): MarkImportTemplateDto {
  const role = roleOnSheet(x, e, s);
  if (x.acc.kind === 'trustee' || x.acc.kind === 'office') throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  if (!role.writes) throw x.acc.cell ? forbidden('OUT_OF_SCOPE', MARKS_ERRORS.OUT_OF_SCOPE.message) : forbidden('NOT_ALLOTTED', MARKS_TEXTS.notAllotted(divisionLabel(x.db, s.divisionId), subjectNameOf(x.db, s.subjectId)));
  const st = sheetState(x.db, e, s, rosterIndex(x.db, e.yearId), x.today);
  const csv = markTemplateCsv(
    st.comps,
    st.counted.map((r) => ({ roll: r.roll, admissionNo: r.student.admissionNo, name: studentName(r.student), values: st.comps.map((c) => cellOf(s, r.student.id, c.id)) })),
  );
  const safe = (v: string): string => v.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return { fileName: `marks-${safe(divisionLabel(x.db, s.divisionId))}-${safe(subjectNameOf(x.db, s.subjectId))}${s.part === 'whole' ? '' : `-${s.part}`}-${safe(e.name)}.csv`, csv };
}

type ImportAnswer = Omit<MarkImportResultDto, 'sheet'>;

export function importMarkSheet(x: MarksX, e: ExamRecord, s: MarkSheetRecord, input: MarkImportInputDto): MarkImportResultDto {
  const role = needWrite(x, e, s);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('import', s.id, requestId);
  const prior = priorAnswer<ImportAnswer>(x.db, x.school.id, key);
  if (prior) return { ...prior, sheet: sheetDto(x, e, s), duplicate: true };
  const body = input as Partial<MarkImportInputDto>;
  const fileName = typeof body.fileName === 'string' && body.fileName.trim() !== '' ? body.fileName.trim().slice(0, 120) : 'marks.csv';
  if (!Array.isArray(body.headers) || !Array.isArray(body.rows) || body.rows.some((r) => !Array.isArray(r))) throw err('FILE_UNREADABLE', { fields: { file: MARKS_TEXTS.importFileUnreadable } });
  if (body.rows.length > MARK_IMPORT_MAX_ROWS) throw err('TOO_MANY_ROWS', { fields: { file: MARKS_TEXTS.importTooMany } });
  const settings = marksSettingsOf(x.db, x.school.id);
  const st = sheetState(x.db, e, s, rosterIndex(x.db, e.yearId), x.today);
  const match = matchImportHeaders(body.headers.map((h) => String(h ?? '')), st.comps);
  if (!match.ok) throw err('FILE_UNREADABLE', { fields: { file: MARKS_TEXTS.importFileUnreadable } });
  const matchedBy: MarkImportMatch = match.admissionCol !== null ? 'admission_no' : 'roll';
  const cell = (row: string[], col: number | null): string => (col === null ? '' : String(row[col] ?? '').trim());
  const byAdmission = new Map(st.rows.map((r) => [r.student.admissionNo.toLowerCase(), r]));
  const byRoll = new Map(st.rows.filter((r) => r.roll !== null).map((r) => [String(r.roll), r]));
  const seen = new Set<string>();
  const rejected: MarkImportRejectedRowDto[] = [];
  const wanted: Wanted[] = [];
  let rowsRead = 0;
  let rowsImported = 0;
  const rounded = new Map<string, number>();
  body.rows.forEach((row, i) => {
    if (row.every((c) => String(c ?? '').trim() === '')) return;
    rowsRead += 1;
    const rowNumber = i + 2;
    const adm = cell(row, match.admissionCol);
    const roll = cell(row, match.rollCol);
    const name = cell(row, match.nameCol);
    const reject = (problem: string): void => void rejected.push({ rowNumber, admissionNo: adm || roll, name, problem });
    let r;
    if (matchedBy === 'admission_no') {
      r = byAdmission.get(adm.toLowerCase());
      if (!r) return reject(x.db.students.some((v) => v.schoolId === x.school.id && v.admissionNo.toLowerCase() === adm.toLowerCase()) ? MARKS_TEXTS.importAdmissionNotInDivision : MARKS_TEXTS.importAdmissionUnknown);
    } else {
      r = byRoll.get(roll);
      if (!r) return reject(MARKS_TEXTS.importRollUnknown);
    }
    if (r.kind === 'leaver') return reject(MARKS_TEXTS.importLeftStudent);
    if (seen.has(r.student.id)) return reject(MARKS_TEXTS.importDuplicate);
    const cells: Wanted[] = [];
    let bad: string | null = null;
    for (const c of st.comps) {
      const col = match.componentCols[c.id];
      const raw = col === undefined ? '' : String(row[col] ?? '').trim();
      if (raw === '') continue;
      const p = parseImportValue(raw, c.max, settings.halfMarks);
      if (!p.ok) {
        bad = p.problem;
        break;
      }
      cells.push({ studentId: r.student.id, componentId: c.id, value: p.value });
      if (p.rounded !== undefined) rounded.set(`${r.student.id}|${c.id}`, p.rounded);
    }
    if (bad) return reject(bad);
    seen.add(r.student.id);
    rowsImported += 1;
    wanted.push(...cells.filter((c) => c.value !== null));
  });
  const diff = wanted.filter((w) => cellOf(s, w.studentId, w.componentId) !== w.value);
  const reason = diff.length > 0 ? behalfReason(role, s, body.onBehalfReason) : null;
  if (s.submitted && diff.length > 0 && body.confirm !== true) throw err('CONFIRM_REQUIRED', { message: MARKS_TEXTS.importConfirm(diff.length), details: { changes: diff.length } });
  const applied = applyChanges(x, s, role, wanted, { baseRevision: s.revision, clientSavedAt: x.now, action: 'imported', note: fileName, reason, names: namesOf(x, e, s), forSubmit: false });
  const errorCsv = rejected.length > 0 ? markImportCsv(rejected) : null;
  const base = fileName.replace(/\.[A-Za-z0-9]+$/, '');
  const marksImported = applied.changed.length;
  x.db.markImports.push({
    id: `mki_${s.id}_${x.db.markImports.length + 1}_${x.now}`,
    schoolId: x.school.id,
    sheetId: s.id,
    fileName,
    rowsRead,
    rowsImported,
    rejected: rejected.slice(0, 200),
    rejectedCount: rejected.length,
    byPersonId: x.person.id,
    at: x.now,
  });
  logEvent('marks_imported', `${sheetLabel(x.db, s)} ${e.name}: ${marksImported} marks from ${fileName}, ${rejected.length} rows rejected, by ${x.person.name}`, x.person.id);
  const rejectedText = rejected.length > 0 ? ` ${MARKS_TEXTS.importRejected(rejected.length)}` : '';
  const message = rowsImported === 0 ? `${MARKS_TEXTS.importNothing}${rejectedText}` : marksImported === 0 ? `${MARKS_TEXTS.nothingChanged}${rejectedText}` : `${MARKS_TEXTS.importRead(marksImported, fileName)}${rejectedText}`;
  const answer: ImportAnswer = {
    fileName,
    rowsRead,
    rowsImported,
    marksImported,
    matchedBy,
    rejected: rejected.slice(0, MARK_IMPORT_REJECTED_SHOWN),
    rejectedCount: rejected.length,
    errorCsv,
    errorFileName: errorCsv ? `${base}-errors.csv` : null,
    changedSubmitted: applied.correction ? applied.changed.length : 0,
    message,
    note: matchedBy === 'roll' ? MARKS_TEXTS.importRollFallback : null,
    duplicate: false,
  };
  rememberAnswer(x.db, x.school.id, key, answer, x.now);
  void fail;
  return { ...answer, sheet: sheetDto(x, e, s) };
}
