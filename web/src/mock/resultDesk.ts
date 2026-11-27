import type {
  GuardianResultsLimitDto,
  ResultInformedInputDto,
  ResultInformedResultDto,
  ResultRemarkRowDto,
  ResultRemarkSetDto,
  ResultRemarksDto,
  ResultRemarksSaveInputDto,
  ResultRemarksSaveResultDto,
  ResultRemindInputDto,
  ResultRemindResultDto,
  ResultSettingsDto,
  ResultSettingsInputDto,
  ResultSettingsSaveResultDto,
  ResultTrackerRowDto,
  ResultsExportInputDto,
  ResultsHomeDto,
  ResultsLimitInputDto,
  ResultsLimitResultDto,
  ResultsTrackerDto,
} from '@/api/dto/results';
import { requestNo } from '@/domain/approvals';
import { shortDate } from '@/domain/calendar';
import { classIndex, CLASS_LABELS, type ClassKey } from '@/domain/school';
import { fullName } from '@/domain/students';
import {
  ACK_METHODS,
  RESULT_LIMIT_LETTER_MAX,
  RESULT_LIMIT_REASON_MAX,
  RESULT_LIMIT_REASON_MIN,
  RESULT_REMARK_CORRECTION_REASON_MAX,
  RESULT_REMARK_CORRECTION_REASON_MIN,
  RESULT_REMARK_MAX,
  RESULT_REMARK_MIN,
  RESULT_SETTINGS_DEFAULTS,
  RESULT_SETTINGS_FIELDS,
  RESULT_STATUS_LABELS,
  RESULTS_EXPORT_KINDS,
  RESULTS_TEXTS,
  TRACKER_STATE_LABELS,
  resultSettingsPreview,
  resultSettingsProblems,
  resultsCsv,
  type InformedMethod,
  type ResultsExportKind,
  type TrackerState,
} from '@/domain/results';
import { markText } from '@/domain/examGrading';
import { chatCsv } from '@/domain/chat';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { openRequestOf, raiseRequest, registerAction } from './approvalService';
import type { ApprovalRequestRecord, ExamRecord, GuardianRecord, MockDb, ResultPublicationRecord, StudentRecord } from './db';
import { forbidden } from './http';
import { principalsOf } from './leaveService';
import { cellCovers } from './marksAccess';
import {
  addDays,
  classIsLocked,
  classLabelById,
  dayOf,
  divisionLabel,
  marksClassIds,
  nameOfPerson,
  ownerOf,
  priorAnswer,
  rememberAnswer,
  requestKey,
  sheetsOfExam,
  subjectNameOf,
  tellPerson,
  validRequestId,
  yearIsEditable,
  type MarksX,
} from './marksCore';
import { logEvent } from './services';
import { allocationsOn } from './syllabusCore';
import {
  boardClassRows,
  classDivInfos,
  currentYearOf,
  divInfo,
  examChoiceDto,
  isPrincipalX,
  readsBoard,
  visibleResultExams,
} from './resultBoard';
import {
  averagePercentOf,
  classResults,
  divisionResults,
  divisionStudents,
  divisionsOf,
  firstNameOf,
  idxOf,
  newCache,
  plural,
  pubById,
  pubOf,
  pubsOfExam,
  receivingGuardians,
  resDenied,
  resErr,
  resultSettingsOf,
  seeingGuardians,
  type ResCache,
} from './resultCore';
import { notifyStudents } from './resultNotify';
import { overdueOf, recheckNo, visibleRechecks, isOverdue } from './resultRecheck';
import { tickResultJobs } from './resultPublish';
import { ackOf } from './resultView';

/**
 * The desk side of Flow 15c-1 that is not the board: what parents see (c3), subject remarks (c5), the acknowledgement tracker (c6), Home (c12), exports and the
 * guardian result limit (c11). Rules RS11 to RS14, RS20, RS21, RS24, RS28.
 */

/* ---------- c3: what parents see ---------- */

const classChoicesOf = (db: MockDb, schoolId: string): { key: ClassKey; label: string }[] => {
  const y = currentYearOf(db, schoolId);
  const keys = [...new Set(db.classes.filter((c) => c.schoolId === schoolId && c.yearId === y?.id).map((c) => c.key))].sort((a, b) => classIndex(a) - classIndex(b));
  return keys.map((key) => ({ key, label: CLASS_LABELS[key] }));
};

export function settingsDto(x: MarksX): ResultSettingsDto {
  const { db } = x;
  if (!x.acc.cell) throw resDenied();
  const values = resultSettingsOf(db, x.school.id);
  const rec = db.resultSettings.find((r) => r.schoolId === x.school.id);
  const principal = isPrincipalX(x);
  const year = currentYearOf(db, x.school.id);
  const readOnly = x.lock ? x.lock.message : !year ? RESULTS_TEXTS.yearClosed : null;
  return {
    values,
    defaults: { ...RESULT_SETTINGS_DEFAULTS },
    preview: resultSettingsPreview(values),
    classChoices: classChoicesOf(db, x.school.id),
    updatedByName: rec?.updatedBy ? nameOfPerson(db, rec.updatedBy) || null : null,
    updatedAt: rec?.updatedAt ?? null,
    can: { edit: principal && !readOnly, reason: principal ? readOnly : RESULTS_TEXTS.principalOnlySettings },
    readOnlyReason: principal ? readOnly : RESULTS_TEXTS.principalOnlySettings,
  };
}

export function saveSettings(x: MarksX, input: Partial<ResultSettingsInputDto>): ResultSettingsSaveResultDto {
  const { db } = x;
  if (!x.acc.cell) throw resDenied();
  if (!isPrincipalX(x)) throw resDenied(RESULTS_TEXTS.principalOnlySettings);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const values = (input.values ?? {}) as Partial<typeof RESULT_SETTINGS_DEFAULTS>;
  const classKeys = classChoicesOf(db, x.school.id).map((c) => c.key as string);
  const problems = resultSettingsProblems(values, classKeys);
  if (Object.keys(problems).length > 0) throw resErr('VALIDATION_ERROR', { fields: problems });
  const before = resultSettingsOf(db, x.school.id);
  const after = { ...before };
  const changed: string[] = [];
  for (const f of RESULT_SETTINGS_FIELDS) {
    const v = values[f];
    if (v === undefined || v === before[f]) continue;
    (after as Record<string, unknown>)[f] = v;
    changed.push(f);
  }
  if (changed.length === 0) return { settings: settingsDto(x), changed, message: RESULTS_TEXTS.settingsNothing };
  const rec = db.resultSettings.find((r) => r.schoolId === x.school.id);
  if (rec) {
    rec.values = after;
    rec.updatedBy = x.person.id;
    rec.updatedAt = x.now;
  } else db.resultSettings.push({ schoolId: x.school.id, values: after, updatedBy: x.person.id, updatedAt: x.now });
  const others = changed.filter((f) => f !== 'rank');
  if (others.length > 0) logEvent('result_settings_changed', others.join(', '), x.person.id);
  if (changed.includes('rank')) logEvent('result_rank_changed', after.rank ? 'Rank switched on' : 'Rank switched off', x.person.id);
  return { settings: settingsDto(x), changed, message: RESULTS_TEXTS.settingsSaved };
}

/* ---------- c5: subject remarks ---------- */

const teachesSubject = (x: MarksX, e: ExamRecord, divisionId: string, subjectId: string): boolean => {
  const staffId = x.acc.staffId;
  if (!staffId) return false;
  return sheetsOfExam(x.db, e.id).some((s) => s.divisionId === divisionId && s.subjectId === subjectId && ownerOf(x.db, s, x.today).staffId === staffId);
};

function remarkSets(x: MarksX, e: ExamRecord, cache: ResCache): ResultRemarkSetDto[] {
  const { db } = x;
  const out: ResultRemarkSetDto[] = [];
  const cell = x.acc.cell && cellCovers(x.acc, e.groupId);
  const principal = isPrincipalX(x);
  for (const classId of marksClassIds(db, e)) {
    if (!classIsLocked(db, e, classId)) continue;
    for (const info of classDivInfos(db, e, classId, x.today, cache)) {
      const own = x.acc.ownDivisions.has(info.divisionId);
      const res = divisionResults(db, e, info.divisionId, x.today, cache);
      for (const subjectId of res.subjectIds) {
        const teaches = teachesSubject(x, e, info.divisionId, subjectId);
        if (!cell && !own && !teaches) continue;
        const written = info.students.filter((s) => db.resultRemarks.some((r) => r.examId === e.id && r.studentId === s.st.id && r.subjectId === subjectId)).length;
        const allotted = allocationsOn(db, info.divisionId, subjectId, x.today)[0];
        const staff = allotted ? db.staff.find((s) => s.id === allotted.staffId) : undefined;
        const published = info.status === 'published';
        out.push({
          divisionId: info.divisionId,
          divisionLabel: info.label,
          subjectId,
          subjectName: subjectNameOf(db, subjectId),
          teacher: staff ? { id: staff.personId, name: nameOfPerson(db, staff.personId) } : null,
          students: info.students.length,
          written,
          status: info.status,
          statusLabel: RESULT_STATUS_LABELS[info.status],
          mine: published ? principal : teaches && !x.lock,
        });
      }
    }
  }
  return out.sort((a, b) => a.divisionLabel.localeCompare(b.divisionLabel) || a.subjectName.localeCompare(b.subjectName));
}

export function remarksDto(x: MarksX, q: { examId?: string | undefined; divisionId?: string | undefined; subjectId?: string | undefined }): ResultRemarksDto {
  const { db } = x;
  if (x.acc.kind === 'office' || x.acc.kind === 'trustee') throw resDenied();
  const year = currentYearOf(db, x.school.id);
  const cache = newCache();
  const exams = visibleResultExams(x, year?.id).filter((e) => marksClassIds(db, e).some((c) => classIsLocked(db, e, c)));
  const withSets = exams.filter((e) => remarkSets(x, e, cache).length > 0);
  const chosen = exams.find((e) => e.id === q.examId) ?? withSets[0] ?? exams[0] ?? null;
  const choices = exams.map((e) => examChoiceDto(db, e, x.today, cache));
  const sets = chosen ? remarkSets(x, chosen, cache) : [];
  const set = sets.find((s) => s.divisionId === q.divisionId && s.subjectId === q.subjectId) ?? sets[0] ?? null;
  let rows: ResultRemarkRowDto[] = [];
  if (chosen && set) {
    const res = divisionResults(db, chosen, set.divisionId, x.today, cache);
    rows = res.students.map((s) => {
      const r = db.resultRemarks.find((v) => v.examId === chosen.id && v.studentId === s.st.id && v.subjectId === set.subjectId);
      const fig = s.figures.subjects.find((f) => f.subjectId === set.subjectId);
      return {
        studentId: s.st.id,
        roll: s.roll,
        name: fullName(s.st),
        remark: r?.text ?? null,
        corrected: !!r?.corrected,
        writtenByName: r?.by ?? null,
        writtenAt: r?.at ?? null,
        codeText: fig?.code === 'AB' ? RESULTS_TEXTS.absent : fig?.code === 'ML' ? RESULTS_TEXTS.medicalLeave : fig?.code === 'EX' ? RESULTS_TEXTS.exempt : null,
      };
    });
  }
  const published = set?.status === 'published';
  let writeReason: string | null = null;
  if (set && !set.mine) writeReason = published ? RESULTS_TEXTS.remarksPublished : 'You can read the remarks of this subject. The subject teacher writes them.';
  if (!set) writeReason = RESULTS_TEXTS.remarksNotLocked;
  return {
    exams: choices,
    exam: chosen ? (choices.find((c) => c.id === chosen.id) ?? null) : null,
    sets,
    set,
    rows,
    maxChars: RESULT_REMARK_MAX,
    correction: !!published && isPrincipalX(x),
    can: { write: !!set?.mine, writeReason: set?.mine ? null : writeReason },
    readOnlyReason: x.lock ? x.lock.message : null,
  };
}

export function saveRemarks(x: MarksX, input: Partial<ResultRemarksSaveInputDto>): ResultRemarksSaveResultDto {
  const { db } = x;
  if (x.acc.kind === 'office' || x.acc.kind === 'trustee') throw resDenied();
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const e = db.exams.find((v) => v.id === input.examId && v.schoolId === x.school.id);
  if (!e) throw resErr('NOT_FOUND');
  const divisionId = typeof input.divisionId === 'string' ? input.divisionId : '';
  const subjectId = typeof input.subjectId === 'string' ? input.subjectId : '';
  const division = db.divisions.find((d) => d.id === divisionId && e.classIds.includes(d.classId));
  if (!division) throw resErr('NOT_FOUND');
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rremarks', `${e.id}:${divisionId}:${subjectId}`, requestId);
  const prior = priorAnswer<ResultRemarksSaveResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  const cache = newCache();
  const res = divisionResults(db, e, divisionId, x.today, cache);
  if (!res.subjectIds.includes(subjectId)) throw resErr('NOT_FOUND');
  if (!classIsLocked(db, e, division.classId)) throw resErr('NO_REMARKS_YET');
  const pub = pubOf(db, e.id, divisionId);
  const published = pub?.status === 'published';
  const principal = isPrincipalX(x);
  const teaches = teachesSubject(x, e, divisionId, subjectId);
  const cell = x.acc.cell && cellCovers(x.acc, e.groupId);
  if (published) {
    if (!principal) throw resErr('PUBLISHED');
  } else if (!teaches) {
    if (cell || x.acc.ownDivisions.has(divisionId)) throw resErr('READ_ONLY');
    throw resErr('NOT_ALLOTTED');
  }
  const reason = typeof input.correctionReason === 'string' ? input.correctionReason.trim() : '';
  if (published && (reason.length < RESULT_REMARK_CORRECTION_REASON_MIN || reason.length > RESULT_REMARK_CORRECTION_REASON_MAX)) throw resErr('REASON_REQUIRED', { fields: { correctionReason: 'Say why you are correcting it (5 to 200 characters).' } });
  const list = Array.isArray(input.remarks) ? input.remarks : [];
  const errors: Record<string, string> = {};
  const wanted: { studentId: string; text: string }[] = [];
  for (const r of list) {
    const studentId = typeof r?.studentId === 'string' ? r.studentId : '';
    const text = typeof r?.text === 'string' ? r.text.trim() : '';
    if (!res.byId.has(studentId)) throw resErr('NOT_FOUND');
    if (text.length > RESULT_REMARK_MAX) errors[`remarks.${studentId}`] = RESULTS_TEXTS_REMARK_LENGTH;
    else wanted.push({ studentId, text });
  }
  if (Object.keys(errors).length > 0) throw resErr('REMARK_LENGTH', { fields: errors });
  let saved = 0;
  let cleared = 0;
  for (const w of wanted) {
    const have = db.resultRemarks.find((r) => r.examId === e.id && r.studentId === w.studentId && r.subjectId === subjectId);
    if (w.text.length < RESULT_REMARK_MIN) {
      if (!have) continue;
      db.resultRemarks.splice(db.resultRemarks.indexOf(have), 1);
      cleared += 1;
      if (published && pub) db.resultCorrections.push({ id: `rcr_${db.resultCorrections.length + 1}_${x.now}`, schoolId: x.school.id, publicationId: pub.id, kind: 'remark', studentId: w.studentId, subjectId, oldText: have.text, newText: '', reason, requestId: null, by: x.person.name, at: x.now });
      continue;
    }
    if (have?.text === w.text) continue;
    if (have) {
      if (published && pub) db.resultCorrections.push({ id: `rcr_${db.resultCorrections.length + 1}_${x.now}`, schoolId: x.school.id, publicationId: pub.id, kind: 'remark', studentId: w.studentId, subjectId, oldText: have.text, newText: w.text, reason, requestId: null, by: x.person.name, at: x.now });
      have.text = w.text;
      have.by = x.person.name;
      have.byId = x.person.id;
      have.at = x.now;
      if (published) have.corrected = true;
    } else {
      db.resultRemarks.push({ schoolId: x.school.id, examId: e.id, studentId: w.studentId, subjectId, text: w.text, by: x.person.name, byId: x.person.id, at: x.now, ...(published ? { corrected: true } : {}) });
      if (published && pub) db.resultCorrections.push({ id: `rcr_${db.resultCorrections.length + 1}_${x.now}`, schoolId: x.school.id, publicationId: pub.id, kind: 'remark', studentId: w.studentId, subjectId, oldText: '', newText: w.text, reason, requestId: null, by: x.person.name, at: x.now });
    }
    saved += 1;
  }
  if (saved + cleared > 0) logEvent(published ? 'result_remark_corrected' : 'result_remarks_saved', `${e.name} ${divisionLabel(db, divisionId)} ${subjectNameOf(db, subjectId)}: ${saved} saved, ${cleared} cleared`, x.person.id);
  const sets = remarkSets(x, e, newCache());
  const set = sets.find((s) => s.divisionId === divisionId && s.subjectId === subjectId) ?? (sets[0] as ResultRemarkSetDto);
  const answer: ResultRemarksSaveResultDto = { saved, cleared, message: saved + cleared > 0 ? RESULTS_TEXTS.remarksSaved(saved + cleared) : RESULTS_TEXTS.remarksNothing, duplicate: false, set };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}
const RESULTS_TEXTS_REMARK_LENGTH = 'A remark is 1 to 200 characters.';

/* ---------- c6: the acknowledgement tracker ---------- */

const mayOpenDivision = (x: MarksX, e: ExamRecord, divisionId: string): boolean => {
  if (x.acc.cell && cellCovers(x.acc, e.groupId)) return true;
  if (x.acc.ownDivisions.has(divisionId)) return true;
  return x.acc.kind === 'trustee' && resultSettingsOf(x.db, x.school.id).trusteeSeesStudents;
};

const informedOf = (db: MockDb, pubId: string, version: number, studentId: string) =>
  db.resultInformed.filter((i) => i.publicationId === pubId && i.version === version && i.studentId === studentId).sort((a, b) => b.at - a.at)[0];

function trackerRow(x: MarksX, pub: ResultPublicationRecord, ds: { st: StudentRecord; roll: number | null; row: { movedNote: string | null } }, canInformed: boolean): ResultTrackerRowDto {
  const { db } = x;
  const ack = ackOf(db, pub.id, pub.version, ds.st.id);
  const informed = informedOf(db, pub.id, pub.version, ds.st.id);
  const views = db.resultViews.filter((v) => v.publicationId === pub.id && v.version === pub.version && v.studentId === ds.st.id);
  const guardianViews = views.filter((v) => v.viewer === 'guardian');
  const first = views.length > 0 ? Math.min(...views.map((v) => v.firstAt)) : null;
  let state: TrackerState = 'not_opened';
  if (ack) state = 'acknowledged';
  else if (informed) state = informed.method === 'printed' ? 'printed' : 'informed';
  else if (guardianViews.length > 0) state = 'seen';
  const g = ack ? db.guardians.find((v) => v.id === ack.guardianId) : undefined;
  return {
    studentId: ds.st.id,
    roll: ds.roll,
    name: fullName(ds.st),
    state,
    stateLabel: TRACKER_STATE_LABELS[state],
    firstSeenOn: first === null ? null : dayOf(first),
    acknowledgedByName: g?.name ?? null,
    acknowledgedOn: ack ? dayOf(ack.at) : null,
    method: ack ? ack.method : informed ? informed.method : null,
    informedOn: informed ? informed.on : null,
    informedByName: informed ? nameOfPerson(db, informed.by) || null : null,
    note: ds.row.movedNote,
    noReceiver: receivingGuardians(db, ds.st).length === 0,
    can: { informed: canInformed },
  };
}

export function trackerDto(x: MarksX, q: { examId?: string | undefined; divisionId?: string | undefined }): ResultsTrackerDto {
  const { db } = x;
  if (x.acc.kind === 'office') throw resDenied();
  if (x.acc.kind === 'trustee' && !resultSettingsOf(db, x.school.id).trusteeSeesStudents) throw resDenied(RESULTS_TEXTS.trusteeRead);
  tickResultJobs(db, x.school, x.now, x.today);
  const year = currentYearOf(db, x.school.id);
  const cache = newCache();
  const exams = visibleResultExams(x, year?.id);
  const empty: ResultsTrackerDto = {
    exams: exams.map((e) => examChoiceDto(db, e, x.today, cache)),
    exam: null,
    divisions: [],
    divisionId: null,
    divisionLabel: null,
    publication: null,
    state: 'no_exam',
    stateText: RESULTS_TEXTS.trackerEmpty,
    rows: [],
    counts: { students: 0, notOpened: 0, seen: 0, acknowledged: 0, informed: 0, printed: 0 },
    reminder: { families: 0, startsOn: null, lastOn: null },
    can: { remind: false, remindReason: null, informed: false, export: false },
    readOnlyReason: x.acc.kind === 'trustee' ? RESULTS_TEXTS.trusteeRead : x.lock ? x.lock.message : null,
  };
  const divisionsOfExam = (e: ExamRecord) =>
    marksClassIds(db, e)
      .flatMap((c) => classDivInfos(db, e, c, x.today, cache))
      .filter((d) => mayOpenDivision(x, e, d.divisionId));
  const withPub = exams.filter((e) => divisionsOfExam(e).some((d) => d.status === 'published'));
  const chosen = exams.find((e) => e.id === q.examId) ?? withPub[0] ?? exams.find((e) => divisionsOfExam(e).length > 0) ?? null;
  if (!chosen) return empty;
  const infos = divisionsOfExam(chosen);
  const info = infos.find((d) => d.divisionId === q.divisionId) ?? infos.find((d) => d.status === 'published') ?? infos[0];
  const base: ResultsTrackerDto = {
    ...empty,
    exam: examChoiceDto(db, chosen, x.today, cache),
    divisions: infos.map((d) => ({ id: d.divisionId, label: d.label, classId: d.classId })),
    divisionId: info?.divisionId ?? null,
    divisionLabel: info?.label ?? null,
  };
  if (!info) return { ...base, state: 'no_exam', stateText: RESULTS_TEXTS.trackerEmpty };
  const pub = info.pub;
  if (!pub || pub.status !== 'published') return { ...base, state: 'not_published', stateText: RESULTS_TEXTS.trackerNotPublished, can: { ...empty.can, export: false } };
  const canInformed = !x.lock && x.acc.kind !== 'trustee' && yearIsEditable(db, chosen);
  const rows = info.students.map((s) => trackerRow(x, pub, s, canInformed));
  const settings = resultSettingsOf(db, x.school.id);
  const publishedOn = dayOf(pub.publishedAt ?? x.now);
  const startsOn = addDays(publishedOn, settings.ackReminderAfterDays);
  const targets = rows.filter((r) => (r.state === 'not_opened' || r.state === 'seen') && !r.noReceiver);
  const last = db.resultReminders.filter((r) => r.publicationId === pub.id && r.version === pub.version).map((r) => r.on).sort().pop() ?? null;
  const counts = {
    students: rows.length,
    notOpened: rows.filter((r) => r.state === 'not_opened').length,
    seen: rows.filter((r) => r.state === 'seen').length,
    acknowledged: rows.filter((r) => r.state === 'acknowledged').length,
    informed: rows.filter((r) => r.state === 'informed').length,
    printed: rows.filter((r) => r.state === 'printed').length,
  };
  const mayRemind = x.acc.kind !== 'trustee';
  let remindReason: string | null = null;
  if (!mayRemind) remindReason = RESULTS_TEXTS.trusteeRead;
  else if (x.lock) remindReason = x.lock.message;
  else if (x.today < startsOn) remindReason = RESULTS_TEXTS.remindTooEarly(settings.ackReminderAfterDays);
  else if (targets.length === 0) remindReason = RESULTS_TEXTS.remindNothing;
  return {
    ...base,
    publication: {
      id: pub.id,
      status: pub.status,
      statusLabel: RESULT_STATUS_LABELS[pub.status],
      version: pub.version,
      publishedAt: pub.publishedAt ?? null,
      text: `${chosen.name}, version ${pub.version}, published ${shortDate(publishedOn)}.`,
    },
    state: 'ok',
    stateText: null,
    rows,
    counts,
    reminder: { families: new Set(targets.map((t) => db.students.find((s) => s.id === t.studentId)?.familyId)).size, startsOn: x.today < startsOn ? startsOn : null, lastOn: last },
    can: { remind: mayRemind && remindReason === null, remindReason, informed: canInformed, export: true },
  };
}

function ownPublication(x: MarksX, pid: string | undefined): { pub: ResultPublicationRecord; e: ExamRecord } {
  const { db } = x;
  const pub = pubById(db, x.school.id, pid);
  const e = pub ? db.exams.find((v) => v.id === pub.examId) : undefined;
  if (!pub || !e) throw resErr('NOT_FOUND');
  if (x.acc.kind === 'office' || x.acc.kind === 'trustee') throw resDenied();
  const cell = x.acc.cell && cellCovers(x.acc, e.groupId);
  if (!cell && !x.acc.ownDivisions.has(pub.divisionId)) {
    if (x.acc.kind === 'teacher') throw resErr('NOT_ALLOTTED');
    throw resErr('NOT_FOUND');
  }
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  return { pub, e };
}

export function remindPublication(x: MarksX, pid: string | undefined, input: Partial<ResultRemindInputDto>): ResultRemindResultDto {
  const { db } = x;
  const { pub, e } = ownPublication(x, pid);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rremind', pub.id, requestId);
  const prior = priorAnswer<ResultRemindResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  if (pub.status !== 'published') throw resErr('NOT_PUBLISHED');
  const settings = resultSettingsOf(db, x.school.id);
  const startsOn = addDays(dayOf(pub.publishedAt ?? x.now), settings.ackReminderAfterDays);
  if (x.today < startsOn) throw resErr('REMINDER_TOO_EARLY', { message: RESULTS_TEXTS.remindTooEarly(settings.ackReminderAfterDays) });
  const cache = newCache();
  const students = divisionStudents(db, e, pub.divisionId, idxOf(db, e.yearId, cache), x.today).map((s) => s.st);
  const targets = students.filter((st) => !ackOf(db, pub.id, pub.version, st.id) && !informedOf(db, pub.id, pub.version, st.id) && receivingGuardians(db, st).length > 0);
  if (targets.length === 0) throw resErr('NOTHING_TO_REMIND', { message: RESULTS_TEXTS.remindNothing });
  const sent = targets.filter((st) => !db.resultReminders.some((r) => r.familyId === st.familyId && r.on === x.today && r.publicationId === pub.id && r.version === pub.version));
  if (sent.length === 0) throw resErr('REMINDER_LIMIT', { message: RESULTS_TEXTS.remindToday });
  notifyStudents(db, x.school, e, pub, 'reminder', sent, x.now);
  for (const st of sent) db.resultReminders.push({ publicationId: pub.id, version: pub.version, studentId: st.id, familyId: st.familyId, on: x.today, at: x.now });
  const families = new Set(sent.map((s) => s.familyId)).size;
  logEvent('result_reminder', `${e.name} ${divisionLabel(db, pub.divisionId)}: ${families} families`, x.person.id);
  const answer: ResultRemindResultDto = { reminded: families, skipped: targets.length - sent.length, duplicate: false, message: RESULTS_TEXTS.remindSent(families) };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

export function markInformed(x: MarksX, pid: string | undefined, input: Partial<ResultInformedInputDto>): ResultInformedResultDto {
  const { db } = x;
  const { pub, e } = ownPublication(x, pid);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rinformed', pub.id, `${input.studentId ?? ''}:${requestId}`);
  const prior = priorAnswer<ResultInformedResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, e)) throw resErr('YEAR_CLOSED');
  if (pub.status !== 'published') throw resErr('NOT_PUBLISHED');
  const cache = newCache();
  const ds = divisionStudents(db, e, pub.divisionId, idxOf(db, e.yearId, cache), x.today).find((s) => s.st.id === input.studentId);
  if (!ds) throw resErr('NOT_FOUND');
  const method = input.method as InformedMethod | undefined;
  if (method !== 'in_person' && method !== 'printed') throw resErr('VALIDATION_ERROR', { fields: { method: 'Choose how the family was told.' } });
  const date = typeof input.date === 'string' && input.date ? input.date : x.today;
  const from = dayOf(pub.publishedAt ?? x.now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < from || date > x.today) throw resErr('INFORMED_DATE', { fields: { date: RESULTS_TEXTS_INFORMED_DATE } });
  const have = db.resultInformed.find((i) => i.publicationId === pub.id && i.version === pub.version && i.studentId === ds.st.id && i.method === method);
  if (have) {
    have.on = date;
    have.by = x.person.id;
    have.at = x.now;
  } else db.resultInformed.push({ publicationId: pub.id, version: pub.version, studentId: ds.st.id, method, on: date, by: x.person.id, at: x.now });
  logEvent('result_informed', `${e.name} ${fullName(ds.st)} ${method}`, x.person.id);
  const row = trackerRow(x, pub, ds, true);
  const answer: ResultInformedResultDto = { row, duplicate: false, message: RESULTS_TEXTS.informedSaved(ds.st.firstName, TRACKER_STATE_LABELS[row.state]) };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}
const RESULTS_TEXTS_INFORMED_DATE = 'Choose a date from the day the result was published up to today.';

/* ---------- c12: Home ---------- */

export function homeDto(x: MarksX): ResultsHomeDto {
  const { db } = x;
  const none: ResultsHomeDto = { principal: null, cell: null, classTeachers: [], subjectTeacher: null };
  if (x.acc.kind === 'office' || x.acc.kind === 'trustee') return none;
  tickResultJobs(db, x.school, x.now, x.today);
  const year = currentYearOf(db, x.school.id);
  const cache = newCache();
  const exams = visibleResultExams(x, year?.id);
  const out: ResultsHomeDto = { ...none };
  const pubsOfSchool = db.resultPublications.filter((p) => p.schoolId === x.school.id && p.yearId === year?.id);
  const overdue = (): number => overdueOf(db, x.school.id, x.today).length;
  if (isPrincipalX(x)) {
    const scheduled = pubsOfSchool.filter((p) => p.status === 'scheduled');
    out.principal = {
      awaiting: new Set(pubsOfSchool.filter((p) => p.status === 'awaiting').map((p) => p.requestId)).size,
      scheduled: scheduled.length,
      held: scheduled.filter((p) => {
        const e = db.exams.find((v) => v.id === p.examId);
        return !!e && divInfo(db, e, p.classId, p.divisionId, x.today, cache).pending.length > 0;
      }).length,
      overdueRechecks: overdue(),
    };
  }
  if (x.acc.cell && !isPrincipalX(x)) {
    const e = exams.find((v) => marksClassIds(db, v).some((c) => classIsLocked(db, v, c)));
    if (e) {
      const rows = boardClassRows(x, e, cache);
      const published = rows.filter((r) => r.status === 'published' || r.status === 'partly');
      const families = published.reduce((n, r) => n + r.divisions.reduce((m, d) => m + d.families, 0), 0);
      const seen = published.reduce((n, r) => n + r.divisions.reduce((m, d) => m + d.seen, 0), 0);
      out.cell = {
        examId: e.id,
        examName: e.name,
        toPublish: rows.filter((r) => r.locked && r.divisions.some((d) => d.status === 'not_published' || d.status === 'withdrawn')).length,
        awaiting: rows.filter((r) => r.divisions.some((d) => d.status === 'awaiting')).length,
        scheduled: rows.filter((r) => r.divisions.some((d) => d.status === 'scheduled')).length,
        overdueRechecks: visibleRechecks(x, null, cache).filter((r) => isOverdue(db, r, x.today)).length,
        seenPercent: published.length > 0 && families > 0 ? Math.round((seen / families) * 100) : null,
      };
    }
  }
  for (const [divisionId] of x.acc.ownDivisions) {
    const d = db.divisions.find((v) => v.id === divisionId);
    if (!d) continue;
    const pubs = pubsOfSchool.filter((p) => p.divisionId === divisionId && p.status === 'published').sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
    const pub = pubs[0];
    const e = pub ? db.exams.find((v) => v.id === pub.examId) : undefined;
    if (!pub || !e) continue;
    const students = divisionStudents(db, e, divisionId, idxOf(db, e.yearId, cache), x.today);
    const waiting = students.filter((s) => !ackOf(db, pub.id, pub.version, s.st.id) && !informedOf(db, pub.id, pub.version, s.st.id)).length;
    out.classTeachers.push({ examId: e.id, examName: e.name, divisionId, divisionLabel: divisionLabel(db, divisionId), notAcknowledged: waiting });
  }
  if (x.acc.kind === 'teacher') {
    const mine = visibleRechecks(x, null, cache);
    let remarks = 0;
    for (const e of exams) for (const s of remarkSets(x, e, cache)) if (s.mine && s.written === 0 && s.status !== 'published') remarks += 1;
    out.subjectTeacher = { rechecksOpen: mine.filter((r) => r.status === 'open').length, overdue: mine.filter((r) => isOverdue(db, r, x.today)).length, remarksToWrite: remarks };
  }
  return out;
}

/* ---------- exports ---------- */

const csvFile = (parts: string[]): string => `${parts.map((p) => p.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')).filter(Boolean).join('-')}.csv`;

export function exportResults(x: MarksX, input: Partial<ResultsExportInputDto>): ExportResultDto {
  const { db } = x;
  validRequestId(input.clientRequestId);
  const kind = input.kind as ResultsExportKind | undefined;
  if (!kind || !(RESULTS_EXPORT_KINDS as readonly string[]).includes(kind)) throw resErr('VALIDATION_ERROR', { fields: { kind: 'Choose what to export.' } });
  if (input.format !== 'csv' && input.format !== 'print') throw resErr('VALIDATION_ERROR', { fields: { format: 'Choose csv or print.' } });
  const print = input.format === 'print';
  const done = (name: string, csv: string, rows: number, what: string): ExportResultDto => {
    logEvent(print ? 'results_printed' : 'results_exported', `${what}${print ? '' : `: ${rows} rows`}`, x.person.id);
    return { fileName: name, csv: print ? null : csv, message: print ? `Print recorded. ${rows} rows.` : `Report exported. ${rows} rows.` };
  };
  const cache = newCache();
  if (kind === 'rechecks') {
    if (x.acc.kind === 'office' || x.acc.kind === 'trustee') throw resDenied();
    const list = visibleRechecks(x, input.examId ?? null, cache);
    const rows = list.map((r) => {
      const e = db.exams.find((v) => v.id === r.examId);
      const pub = pubById(db, x.school.id, r.publicationId);
      const st = db.students.find((s) => s.id === r.studentId);
      const g = db.guardians.find((v) => v.id === r.guardianId);
      const change = r.changeRequestId ? db.approvalRequests.find((v) => v.id === r.changeRequestId) : undefined;
      return [
        recheckNo(r.seq),
        e?.name ?? '',
        pub ? classLabelById(db, pub.classId) : '',
        st ? fullName(st) : '',
        subjectNameOf(db, r.subjectId),
        g?.name ?? '',
        dayOf(r.raisedAt),
        r.reason,
        r.status === 'open' ? 'Open' : 'Answered',
        r.reply ?? '',
        r.answeredBy ? nameOfPerson(db, r.answeredBy) : '',
        r.answeredAt ? dayOf(r.answeredAt) : '',
        r.answeredAt ? String(Math.max(0, Math.round((r.answeredAt - r.raisedAt) / 86_400_000))) : '',
        change ? requestNo(change.seq) : '',
      ];
    });
    return done(csvFile(['rechecks', x.school.name]), resultsCsv('rechecks', rows), rows.length, 'Re-check log');
  }
  if (kind === 'corrections') {
    if (!x.acc.cell) throw resDenied();
    const pub = pubById(db, x.school.id, input.publicationId);
    if (!pub) throw resErr('NOT_FOUND');
    const rows = db.resultCorrections
      .filter((c) => c.publicationId === pub.id)
      .sort((a, b) => a.at - b.at)
      .map((c) => {
        const st = db.students.find((s) => s.id === c.studentId);
        const req = c.requestId ? db.approvalRequests.find((v) => v.id === c.requestId) : undefined;
        return [dayOf(c.at), c.kind === 'mark' ? 'Mark' : 'Remark', st ? fullName(st) : '', subjectNameOf(db, c.subjectId), c.oldText, c.newText, c.reason ?? '', req ? requestNo(req.seq) : '', c.by];
      });
    return done(csvFile(['corrections', divisionLabel(db, pub.divisionId)]), resultsCsv('corrections', rows), rows.length, 'Corrections log');
  }
  const e = db.exams.find((v) => v.id === input.examId && v.schoolId === x.school.id);
  if (!e || (x.acc.cell && !cellCovers(x.acc, e.groupId))) throw resErr('NOT_FOUND');
  if (kind === 'summary') {
    if (!readsBoard(x)) throw resDenied();
    const rows: (string | number | null)[][] = [];
    for (const c of boardClassRows(x, e, cache)) {
      if (input.classId && c.classId !== input.classId) continue;
      for (const d of c.divisions) rows.push([c.label, d.label, d.students, d.statusLabel, d.averagePercent, d.belowPass, d.seenPercent, d.acknowledged]);
    }
    return done(csvFile(['results-summary', e.name]), resultsCsv('summary', rows), rows.length, `Results summary of ${e.name}`);
  }
  if (kind === 'class_sheet') {
    if (!x.acc.cell) throw resDenied();
    const info = marksClassIds(db, e).flatMap((c) => classDivInfos(db, e, c, x.today, cache)).find((d) => d.divisionId === input.divisionId);
    if (!info) throw resErr('NOT_FOUND');
    if (!info.locked) throw resErr('NOT_LOCKED');
    const res = divisionResults(db, e, info.divisionId, x.today, cache);
    const rows = res.students.map((s) => [
      s.roll,
      fullName(s.st),
      ...res.subjectIds.map((sid) => {
        const f = s.figures.subjects.find((v) => v.subjectId === sid);
        if (!f) return '';
        if (f.code) return f.code;
        return f.total === null ? '' : `${markText(f.total)}${f.grade ? ` (${f.grade})` : ''}`;
      }),
      s.figures.overallPercent,
      s.figures.overallGrade,
      s.figures.belowPass,
    ]);
    return done(csvFile(['class-sheet', e.name, info.label]), resultsCsv('class_sheet', rows, res.subjectIds.map((sid) => subjectNameOf(db, sid))), rows.length, `Class sheet of ${info.label}`);
  }
  // tracker
  if (x.acc.kind === 'office') throw resDenied();
  const infoT = marksClassIds(db, e).flatMap((c) => classDivInfos(db, e, c, x.today, cache)).find((d) => d.divisionId === input.divisionId);
  if (!infoT || !mayOpenDivision(x, e, infoT.divisionId)) throw resErr('NOT_FOUND');
  if (!infoT.pub || infoT.pub.status !== 'published') throw resErr('NOT_PUBLISHED');
  const trows = infoT.students.map((s) => trackerRow(x, infoT.pub as ResultPublicationRecord, s, false)).map((r) => [r.roll, r.name, r.stateLabel, r.firstSeenOn, r.acknowledgedByName, r.acknowledgedOn, r.method, r.informedOn, r.informedByName]);
  return done(csvFile(['tracker', e.name, infoT.label]), resultsCsv('tracker', trows), trows.length, `Tracker of ${infoT.label}`);
}

/* ---------- c11: guardian result limit ---------- */

interface LimitPayload {
  studentId: string;
  guardianId: string;
  blocked: boolean;
  reason: string;
  letterRef: string | null;
}
export const limitPayloadOf = (r: ApprovalRequestRecord): LimitPayload | null => {
  const p = r.payload as unknown as LimitPayload | undefined;
  return p && typeof p.guardianId === 'string' && typeof p.studentId === 'string' ? p : null;
};

/** The state on a guardian row of the Family tab: null when nothing is set or proposed. */
export function guardianLimitDto(db: MockDb, g: GuardianRecord): GuardianResultsLimitDto | null {
  const open = openRequestOf(db, 'guardian_result_limit', g.id);
  const p = open ? limitPayloadOf(open) : null;
  if (open && p) {
    return { state: p.blocked ? 'proposed_limit' : 'proposed_restore', reason: p.reason, letterRef: p.letterRef, by: open.makerName, at: open.createdAt, requestId: open.id, requestNo: requestNo(open.seq) };
  }
  if (g.resultsBlocked) return { state: 'limited', reason: g.resultsBlocked.reason, letterRef: g.resultsBlocked.letterRef ?? null, by: g.resultsBlocked.by, at: g.resultsBlocked.at, requestId: null, requestNo: null };
  return null;
}

export function setResultsLimit(x: MarksX, st: StudentRecord, g: GuardianRecord, input: Partial<ResultsLimitInputDto>): ResultsLimitResultDto {
  const { db } = x;
  const mayLimit = x.db.assignments.some((v) => v.personId === x.person.id && v.schoolId === x.school.id && v.kind === 'school' && (v.roleKey === 'principal' || v.roleKey === 'administrative_officer'));
  if (!mayLimit) throw resDenied('Only the Administrative Officer and the Principal can change this.');
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rlimit', g.id, requestId);
  const prior = priorAnswer<ResultsLimitResultDto>(db, x.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (typeof input.blocked !== 'boolean') throw resErr('VALIDATION_ERROR', { fields: { blocked: 'Choose limit or restore.' } });
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < RESULT_LIMIT_REASON_MIN || reason.length > RESULT_LIMIT_REASON_MAX) throw resErr('REASON_REQUIRED', { fields: { reason: 'Write the reason (10 to 200 characters).' } });
  const letterRef = typeof input.letterRef === 'string' ? input.letterRef.trim() : '';
  if (letterRef.length > RESULT_LIMIT_LETTER_MAX) throw resErr('VALIDATION_ERROR', { fields: { letterRef: `Use at most ${RESULT_LIMIT_LETTER_MAX} characters.` } });
  if (openRequestOf(db, 'guardian_result_limit', g.id)) throw resErr('REQUEST_PENDING');
  if (input.blocked && g.resultsBlocked) throw resErr('ALREADY_LIMITED');
  if (!input.blocked && !g.resultsBlocked) throw resErr('NOT_LIMITED');
  const name = fullName(st);
  const payload: LimitPayload = { studentId: st.id, guardianId: g.id, blocked: input.blocked, reason, letterRef: letterRef || null };
  const req = raiseRequest(
    db,
    {
      orgId: x.school.orgId,
      action: 'guardian_result_limit',
      schoolId: x.school.id,
      recordKind: 'guardian_result_limit',
      recordId: g.id,
      amount: 0,
      title: RESULTS_TEXTS.limitTitle(name, !input.blocked),
      detail: [`Student: ${name}`, `Guardian: ${g.name}`, `Reason: ${reason}`, ...(letterRef ? [`Letter: ${letterRef}`] : [])].join('\n'),
      maker: x.person,
      payload: payload as unknown as Record<string, unknown>,
    },
    x.now,
    x.today,
  );
  const to: 'Principal' | 'Trustee' = req.approverRole === 'trustee' ? 'Trustee' : 'Principal';
  for (const pid of principalsOf(db, x.school.id, x.today)) if (pid !== x.person.id) tellPerson(db, pid, RESULTS_TEXTS.notifyLimitProposed(name));
  logEvent('result_limit_proposed', `${requestNo(req.seq)} ${name}: ${input.blocked ? 'limit' : 'restore'}`, x.person.id);
  const others = db.guardians.filter((v) => v.familyId === st.familyId && v.id !== g.id && !v.resultsBlocked && v.receivesMessages && !!v.mobile);
  const warning = input.blocked && others.length === 0 ? RESULTS_TEXTS.limitLastReceiver(name) : null;
  const answer: ResultsLimitResultDto = {
    guardianId: g.id,
    limit: guardianLimitDto(db, g) as GuardianResultsLimitDto,
    to,
    message: RESULTS_TEXTS.limitProposed(requestNo(req.seq)),
    warning,
    duplicate: false,
  };
  rememberAnswer(db, x.school.id, key, answer, x.now);
  return answer;
}

registerAction('guardian_result_limit', {
  apply(db, req, now, actor) {
    const p = limitPayloadOf(req);
    const g = p ? db.guardians.find((v) => v.id === p.guardianId) : undefined;
    const st = p ? db.students.find((v) => v.id === p.studentId) : undefined;
    if (!p || !g || !st) throw new (class extends Error {})('This guardian no longer exists.');
    if (p.blocked) g.resultsBlocked = { reason: p.reason, ...(p.letterRef ? { letterRef: p.letterRef } : {}), by: actor.name, byPersonId: actor.id, at: now };
    else delete g.resultsBlocked;
    tellPerson(db, req.makerId, RESULTS_TEXTS.notifyLimitDecided(fullName(st)));
    logEvent('result_limit_decided', `${requestNo(req.seq)} ${fullName(st)}: ${p.blocked ? 'limited' : 'restored'}`, actor.id);
  },
  closed(db, req, kind) {
    const p = limitPayloadOf(req);
    const st = p ? db.students.find((v) => v.id === p.studentId) : undefined;
    if (st) tellPerson(db, req.makerId, RESULTS_TEXTS.notifyLimitDecided(fullName(st)));
    logEvent('result_limit_closed', `${requestNo(req.seq)} ${kind}`);
  },
});

export function limitRequestLines(db: MockDb, r: ApprovalRequestRecord): { label: string; text: string }[] {
  const p = limitPayloadOf(r);
  const st = p ? db.students.find((v) => v.id === p.studentId) : undefined;
  const g = p ? db.guardians.find((v) => v.id === p.guardianId) : undefined;
  if (!p || !st || !g) return [];
  return [
    { label: 'Student', text: fullName(st) },
    { label: 'Guardian', text: g.name },
    { label: 'Change', text: p.blocked ? 'No access to results' : 'Restore access to results' },
    { label: 'Reason', text: p.reason },
    ...(p.letterRef ? [{ label: 'Letter', text: p.letterRef }] : []),
    { label: 'Asked by', text: r.makerName },
  ];
}

export function limitRequestProblem(db: MockDb, r: ApprovalRequestRecord): string | null {
  const p = limitPayloadOf(r);
  const g = p ? db.guardians.find((v) => v.id === p.guardianId) : undefined;
  if (!p || !g) return 'This guardian no longer exists.';
  if (p.blocked && g.resultsBlocked) return 'This guardian already has no access to results. Reject this request.';
  if (!p.blocked && !g.resultsBlocked) return 'This guardian already has access to results. Reject this request.';
  return null;
}

export { averagePercentOf, classResults, firstNameOf, ACK_METHODS, chatCsv, plural, pubsOfExam, seeingGuardians, divisionsOf };
