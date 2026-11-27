/**
 * Flow 15a-3 contract: seating planner and invigilation. Screens a15 (seating plan with the dialogs generate, rooms, move, replace room and final),
 * a16 (invigilation duties with the dialogs generate, assign, publish and the roster), a17 (my exam duties, for a teacher or any staff member who was
 * given a duty) and a18 (printable room lists, door notices and the roster). Dates are yyyy-mm-dd, times `HH:MM`, `at` fields are epoch milliseconds.
 * Every read carries `can` flags and a reason line for a disabled control: the page never works them out. There is no mobile number anywhere.
 *
 * Names are prefixed `Seating`, `Sitting`, `Seat`, `Plan`, `Duty` and `ExamDuty` so they never meet the 15a-1 shapes in `exams.ts` or the 15a-2 shapes in
 * `examSheet.ts`. Cache tag: `ExamSeating` (sittings, plans, duties, my duties). A seating write also invalidates `HallTickets` and `ExamSchedule` (a
 * Final plan and a seat change put room and seat on the hall tickets and on the family Exams tab); a duty write also invalidates `Substitutions` (the On
 * duty entry of Flow 13e). Reads provide `ExamSchedule` too, so a change of the date sheet refreshes a sitting.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15a-exams-datesheets.md (3.9, 4 R30 to R33, 11 screens a15 to a18, section 22).
 */
import type {
  DutyConflictCode,
  DutyGenerateMode,
  DutyRoomSource,
  DutyRole,
  DutyStatus,
  PlanStatus,
  SeatingLogKind,
  SeatingPrintKind,
  SeatingRoomStatus,
  SeatingScope,
  SittingPlanState,
} from '@/domain/examSeating';
import type { ExamStatus, ExamType, MixMode, SeatMode } from '@/domain/exams';
import type { DateSheetStatus } from './examSheet';
import type { ExamProblemDto, ExamYearChoiceDto } from './exams';

export type { DutyConflictCode, DutyGenerateMode, DutyRoomSource, DutyRole, DutyStatus, MixMode, PlanStatus, SeatMode, SeatingLogKind, SeatingPrintKind, SeatingRoomStatus, SeatingScope, SittingPlanState };

/* ---------- shared pieces ---------- */

export interface SeatingExamDto {
  id: string;
  name: string;
  type: ExamType;
  termName: string;
  yearId: string;
  yearName: string;
  status: ExamStatus;
  from: string | null;
  to: string | null;
}

/** One exam in the picker of a15, a16 and a18. */
export interface SeatingExamChoiceDto {
  id: string;
  name: string;
  type: ExamType;
  termName: string;
  /** First and last dated paper, or null. */
  first: string | null;
  last: string | null;
  /** Number of sittings (dated papers with a start and an end). */
  sittings: number;
  /** "Class 7, Class 9" */
  classes: string[];
  status: ExamStatus;
}

/** GET `/exams/seating-choices?yearId=`: the exams a15 and a16 can open and the one to open first. */
export interface SeatingExamChoicesDto {
  yearId: string;
  yearName: string;
  years: ExamYearChoiceDto[];
  exams: SeatingExamChoiceDto[];
  /** The exam with the nearest sitting that is not over, else the last one with sittings; null when none. */
  defaultExamId: string | null;
  /** "No exam has dated papers yet." when `exams` is empty, else null. */
  emptyText: string | null;
  can: { seating: boolean; duties: boolean };
}

/** The classes of a sitting and what they sit. */
export interface SittingClassDto {
  classId: string;
  /** "Class 7" */
  label: string;
  /** "Maths" or "Maths, Science" (papers of the class in this sitting). */
  papers: string;
  paperIds: string[];
  /** Students of the class who take a paper of the sitting (an elective paper counts only the students who chose it, R8). */
  students: number;
  sheetStatus: DateSheetStatus;
}

export interface SittingPlanSummaryDto {
  state: SittingPlanState;
  rooms: number;
  seated: number;
  unseated: number;
  madeAt: number | null;
  finalAt: number | null;
}

export interface SittingDutySummaryDto {
  /** Duty slots the sitting needs: rooms times invigilators, plus the reserves. */
  needed: number;
  assigned: number;
  unfilled: number;
  published: number;
  /** Assigned duties not yet published (drafts). */
  unpublished: number;
}

/** A sitting as the board lists it (derived at every read from the date sheets, never stored). */
export interface SittingDto {
  /** `2026-11-02_0900` */
  key: string;
  date: string;
  /** "Mon" */
  day: string;
  start: string;
  end: string;
  /** "09:00 to 12:00" */
  timeText: string;
  /** The sitting has ended: its plan and duties are read only. */
  over: boolean;
  classes: SittingClassDto[];
  /** Seats needed: the students of every class of the sitting. */
  students: number;
  plan: SittingPlanSummaryDto;
  duties: SittingDutySummaryDto;
}

export interface SeatingSettingsDto {
  seatMode: SeatMode;
  mixMode: MixMode;
  invigilators: number;
  nonTeachingInvigilate: boolean;
  /** Seats to a row in the room layout. */
  seatsPerRow: number;
}

/* ---------- a15: the board and the plan of one sitting ---------- */

export interface SeatingBoardDto {
  exam: SeatingExamDto;
  /** Every sitting of the exam in date and time order. */
  sittings: SittingDto[];
  totals: { sittings: number; withoutPlan: number; draft: number; final: number; stale: number; students: number };
  settings: SeatingSettingsDto;
  /** The sentence when the exam has no sitting ("No paper has a date, a start time and an end time yet. Make the date sheet first."), else null. */
  noSittingsText: string | null;
  /** `own_division`: a class teacher sees the seats of the own division only. */
  scope: SeatingScope;
  /** "7-A, 7-B" for the class teacher view. */
  ownDivisions: string[];
  can: { generate: boolean; move: boolean; final: boolean; print: boolean; export: boolean; viewNames: boolean; duties: boolean };
  readOnlyReason: string | null;
}

/** One student at one seat. `name` is the student's name for the exam cell, the office and the class teacher of the division. */
export interface SeatDto {
  studentId: string;
  name: string;
  admissionNo: string;
  roll: number | null;
  classId: string;
  /** "Class 7" */
  classLabel: string;
  /** "7-A" */
  divisionLabel: string;
  /** Null in `room_only` mode and for an unseated student. */
  seatNo: number | null;
  /** 1-based row and column of the layout (seat number and the seats-per-row), null with no seat number. */
  row: number | null;
  col: number | null;
  /** The student left after the plan was made: the seat is free and the student is not printed. */
  left: boolean;
  /** The seat belongs to the caller's own division (class teacher view). */
  own: boolean;
}

export interface PlanRoomClassDto {
  classId: string;
  label: string;
  students: number;
  /** "Roll 1 to 12, 25 to 36" for the classes of the room (door notice). */
  rollRanges: string;
}

export interface PlanRoomDutyDto {
  dutyId: string;
  role: DutyRole;
  staffName: string | null;
  status: DutyStatus;
}

export interface PlanRoomDto {
  roomId: string;
  name: string;
  /** "Classroom", "Lab", "Hall" (the Flow 6 room type). */
  typeText: string;
  floor: string;
  capacity: number;
  used: number;
  free: number;
  status: SeatingRoomStatus;
  /** "Room not available" when closed, else null. */
  statusText: string | null;
  classes: PlanRoomClassDto[];
  /** In seat order; for the class teacher view only the own division's seats (`hiddenSeats` counts the rest). */
  seats: SeatDto[];
  hiddenSeats: number;
  /** The invigilators of this room from a16 (read only here). */
  invigilators: PlanRoomDutyDto[];
}

export interface SeatingLogDto {
  id: string;
  at: number;
  by: string;
  kind: SeatingLogKind;
  /** "Made a new plan: 3 rooms, 96 students (replaced version 1)" */
  text: string;
}

export interface SeatingPlanBodyDto {
  id: string;
  status: PlanStatus;
  /** 1 at the first plan, plus one for every regenerate. */
  version: number;
  mixMode: MixMode;
  seatMode: SeatMode;
  madeBy: string;
  madeAt: number;
  finalBy: string | null;
  finalAt: number | null;
  rooms: PlanRoomDto[];
  /** Students of the sitting with no seat (they joined after the plan was made): seat them by hand or make a new plan. */
  unseated: SeatDto[];
  seated: number;
  /** Why the plan no longer matches the sitting ("Class 7 has 2 students not in this plan."), empty when it matches. */
  stale: string[];
  /** Hall tickets that carry a seat of this plan. */
  ticketsWithSeat: number;
  /** Newest first, at most 30 lines. */
  log: SeatingLogDto[];
}

export interface SeatingPlanDto {
  exam: SeatingExamDto;
  sitting: SittingDto;
  /** Null until a plan is made. */
  plan: SeatingPlanBodyDto | null;
  /** Date sheet of a class is a draft, a room is closed, and so on. Never blocks. */
  warnings: ExamProblemDto[];
  /** "This plan is a draft. Families see a room and a seat only after it is Final.", or the final note, or null when there is no plan. */
  note: string | null;
  settings: SeatingSettingsDto;
  scope: SeatingScope;
  can: { generate: boolean; move: boolean; replaceRoom: boolean; final: boolean; print: boolean; viewNames: boolean };
  readOnlyReason: string | null;
  /** Why Final cannot be pressed ("2 students have no seat."), or null. */
  finalReason: string | null;
}

/** A room the exam cell may put into a plan (a15 dialog "Rooms"). */
export interface SeatingRoomChoiceDto {
  id: string;
  name: string;
  typeText: string;
  floor: string;
  capacity: number;
  /** The divisions whose own room this is ("7-A"). */
  homeOf: string[];
  /** In the plan of this sitting now. */
  inPlan: boolean;
  /** Used when no room list is sent: a classroom (SE4). Labs, the library and the hall are chosen by hand. */
  usedByDefault: boolean;
  /** "Used by Periodic Test 1 at the same time", or null. A busy room cannot be chosen (`ROOM_BUSY`). */
  busy: string | null;
}

export interface SeatingRoomChoicesDto {
  /** The default order: rooms of the divisions first, then larger rooms (SE4). The order the exam cell leaves them in is the order they fill. */
  rooms: SeatingRoomChoiceDto[];
  students: number;
  mixMode: MixMode;
  /** Seats of all free rooms together. */
  seatsAvailable: number;
}

export interface SeatingGenerateInputDto {
  /** The rooms in the order they fill. Omitted: the default order, as many rooms as needed. */
  roomIds?: string[];
  /** Omitted: the setting of Exam settings. "Allow three classes in a room" sends `three_classes`. */
  mixMode?: MixMode;
  /** Required when the sitting already has a plan (regenerate). */
  confirm?: boolean;
  clientRequestId?: string;
}

export interface SeatMoveDto {
  studentId: string;
  roomId: string;
  /** Omitted or null: the first free seat of the room (always null in `room_only` mode). */
  seatNo?: number | null;
}

export interface SeatingMoveInputDto {
  /** All moves are checked as a whole: a seat counts as free when its student moves in the same request, so two students can swap. */
  moves: SeatMoveDto[];
  /** Required for the `MIX_LIMIT` warning and when tickets already carry seats (families are told). */
  confirm?: boolean;
  clientRequestId?: string;
}

export interface SeatingReplaceRoomInputDto {
  fromRoomId: string;
  toRoomId: string;
  confirm?: boolean;
  clientRequestId?: string;
}

export interface SeatingFinalInputDto {
  clientRequestId?: string;
}

/** The answer of generate, move, replace room and final. */
export interface SeatingResultDto {
  message: string;
  status: PlanStatus;
  version: number;
  rooms: number;
  seated: number;
  unseated: number;
  /** Hall tickets replaced by a new version because a seat changed. */
  ticketsUpdated: number;
  /** Families told about a changed hall ticket (one message per family). */
  families: number;
  warnings: ExamProblemDto[];
  duplicate: boolean;
}

/** `details` of 409 `NOT_ENOUGH_SEATS`. */
export interface SeatingShortDetailsDto {
  short: number;
  seats: number;
  students: number;
  mixMode: MixMode;
  /** "Allow three classes in a room" can help (the rule is not three_classes already and the classes are more than one). */
  offerThree: boolean;
  /** Free rooms not in the choice, and their seats ("Add rooms"). */
  spareRooms: number;
  spareSeats: number;
}

/** `details` of 409 `SEAT_TAKEN`, `ROOM_FULL`, `MIX_LIMIT`, `ROOM_CLOSED` and `ROOM_BUSY`. */
export interface SeatingConflictDetailsDto {
  roomId?: string;
  seatNo?: number;
  studentId?: string;
  /** The person at the seat, or the sitting that uses the room. */
  byName?: string;
}

/** `details` of 409 `CONFIRM_REQUIRED`: the sentence the confirm dialog shows. */
export interface ConfirmDetailsDto {
  text: string;
  /** Hall tickets that carry a seat of this plan, when that is the reason. */
  tickets?: number;
}

/* ---------- a18: room lists, door notices ---------- */

export interface SeatingPrintRowDto {
  seatNo: number | null;
  roll: number | null;
  name: string;
  admissionNo: string;
  classLabel: string;
  divisionLabel: string;
}

export interface SeatingPrintPageDto {
  sitting: { key: string; date: string; day: string; start: string; end: string; timeText: string };
  roomId: string;
  roomName: string;
  floor: string;
  typeText: string;
  /** "Class 7 and Class 9" */
  classesText: string;
  classes: string[];
  /** One entry per class and division in the room: `{ label: "7-A", ranges: "1 to 12, 25 to 36" }`. */
  rollRanges: { label: string; ranges: string }[];
  /** The student list of a room list; EMPTY for a door notice (it hangs on the door, no names, SE12). */
  rows: SeatingPrintRowDto[];
  total: number;
  /** The invigilators of the room (names), for the room list footer. */
  invigilators: string[];
  /** The plan the page is made from. */
  planStatus: PlanStatus;
  planVersion: number;
}

/** GET `/:examId/seating/print?kind=room_list|door_notice&sitting=&date=&room=`: one page per room and sitting, in date, time and room order. The roster is printed from `DutyRosterDto`. */
export interface SeatingPrintDto {
  kind: Exclude<SeatingPrintKind, 'roster'>;
  exam: { name: string; termName: string; yearName: string };
  school: { name: string; logoName: string | null };
  pages: SeatingPrintPageDto[];
  /** "This plan is a draft." printed under each page of a Draft plan, else null. */
  draftNote: string | null;
  printedBy: string;
  printedAt: number;
  /** The caller may print this kind (the office may print both). */
  can: { print: boolean };
  /** Sentence when nothing can be printed ("No plan for this sitting yet."), else null. */
  emptyText: string | null;
}

export interface SeatingPrintLogInputDto {
  kind: SeatingPrintKind;
  sittingKey?: string;
  date?: string;
  roomId?: string;
}

export interface SeatingExportInputDto {
  /** One sitting, one date, or (both omitted) the whole exam: room, seat, roll, name, class. */
  sittingKey?: string;
  date?: string;
}

/* ---------- a16: invigilation duties ---------- */

export interface DutyConflictDto {
  code: DutyConflictCode;
  severity: 'warning' | 'error';
  /** "Isha Menon teaches Class 7, which sits in this room." */
  text: string;
}

export interface DutyDto {
  id: string;
  sittingKey: string;
  date: string;
  day: string;
  start: string;
  end: string;
  role: DutyRole;
  /** Null for a reserve (no room). */
  roomId: string | null;
  roomName: string | null;
  /** "Class 7 and Class 9" seated in the room, "" for a reserve. */
  classesText: string;
  /** Null when the duty is Unfilled. */
  staffId: string | null;
  staffName: string | null;
  designation: string | null;
  status: DutyStatus;
  /** The teacher has been told (the first publish, or a change after it). */
  published: boolean;
  publishedAt: number | null;
  /** Set by hand (kept by Generate in `fill` mode). */
  manual: boolean;
  /** Conflicts that exist now (a teacher who teaches a class of the room, a double booking, a closed room). */
  conflicts: DutyConflictDto[];
  /** "Earlier: Room 7-B" after a change of a published duty (14 days), else null. */
  changedFrom: string | null;
  /** The Flow 13e On duty entry made by the publish, or null. */
  onDutyId: string | null;
  canChange: boolean;
}

export interface DutyRoomDto {
  /** A reserve has no room: it is listed in `DutySittingDto.reserves`. */
  roomId: string;
  roomName: string;
  /** "Class 7 and Class 9" */
  classesText: string;
  students: number;
  needed: number;
  /** Assigned and unfilled duties of the room (history rows are not listed). */
  duties: DutyDto[];
  /** The room is closed or no longer in the plan. */
  status: SeatingRoomStatus;
}

export interface DutySittingDto {
  key: string;
  date: string;
  day: string;
  start: string;
  end: string;
  timeText: string;
  over: boolean;
  classes: string[];
  /** Where the rooms come from: the seating plan of the sitting, or the own classroom of each division (DU2). */
  source: DutyRoomSource;
  planState: SittingPlanState;
  rooms: DutyRoomDto[];
  reserves: DutyDto[];
  summary: SittingDutySummaryDto;
}

export interface DutyCountDto {
  staffId: string;
  name: string;
  designation: string;
  /** Duties in this exam (invigilator and reserve). */
  count: number;
  /** Different days. */
  days: number;
  /** Sittings on the busiest day. */
  maxInDay: number;
}

export interface DutyConflictRowDto {
  dutyId: string;
  sittingKey: string;
  /** "Mon 2 Nov, 09:00, Room 7-B" */
  where: string;
  staffName: string | null;
  conflicts: DutyConflictDto[];
}

export interface DutyHistoryDto {
  id: string;
  at: number;
  by: string;
  /** "Replaced Isha Menon by Dev Patel in Room 7-B on 2 Nov", "Published 12 duties", "Duty fell empty: Dev Patel is on leave". */
  text: string;
}

export interface DutyRosterDto {
  exam: SeatingExamDto;
  /** Every sitting of the exam (or of one date when `date` was asked). */
  sittings: DutySittingDto[];
  /** The dates that have sittings, for the date tabs. */
  dates: { date: string; day: string; sittings: number; unfilled: number }[];
  /** The duty count per teacher, most duties first. */
  counts: DutyCountDto[];
  /** "Most duties for one teacher: 3. Fewest: 2." */
  spreadText: string | null;
  /** Every conflict of the exam in one list. */
  conflicts: DutyConflictRowDto[];
  totals: SittingDutySummaryDto;
  settings: SeatingSettingsDto;
  history: DutyHistoryDto[];
  noSittingsText: string | null;
  can: { generate: boolean; assign: boolean; publish: boolean; print: boolean; export: boolean; seating: boolean };
  readOnlyReason: string | null;
  /** Why Publish cannot be pressed ("There is nothing new to publish."), or null. */
  publishReason: string | null;
  limits: { invigilatorsMin: number; invigilatorsMax: number; reservesMin: number; reservesMax: number; reservesDefault: number };
}

/** One person in the hand-assignment dialog. */
export interface DutyCandidateDto {
  staffId: string;
  name: string;
  designation: string;
  teacher: boolean;
  /** Duties already in this exam, and on this date. */
  dutiesInExam: number;
  dutiesThatDay: number;
  /** `free`: no problem; `warning`: needs a confirmation; `blocked`: cannot be chosen. */
  state: 'free' | 'warning' | 'blocked';
  conflicts: DutyConflictDto[];
}

export interface DutyCandidatesDto {
  sittingKey: string;
  roomName: string | null;
  role: DutyRole;
  nonTeachingAllowed: boolean;
  /** Free people first, then by the fewest duties; at most 200. */
  items: DutyCandidateDto[];
}

export interface DutyGenerateInputDto {
  /** Omitted: every sitting of the exam that has not ended. */
  sittingKeys?: string[];
  mode: DutyGenerateMode;
  /** Reserves per sitting, 0 to 3. Omitted: 1. */
  reserves?: number;
  /** Required for `redo` once any duty of the chosen sittings is published. */
  confirm?: boolean;
  clientRequestId?: string;
}

export interface DutyGenerateResultDto {
  message: string;
  /** New duty slots made. */
  created: number;
  /** Unfilled slots that got a person. */
  filled: number;
  /** Assigned duties kept as they were (`fill` mode). */
  kept: number;
  unfilled: number;
  teachers: number;
  spread: { min: number; max: number };
  warnings: ExamProblemDto[];
  duplicate: boolean;
}

export interface DutyAssignInputDto {
  /** A person, or null to leave the duty Unfilled. */
  staffId: string | null;
  /** Required after the `DUTY_WARNINGS` answer. */
  confirm?: boolean;
  /** Optional, up to 200, shown in the history. */
  reason?: string;
  clientRequestId?: string;
}

export interface DutyAddInputDto {
  sittingKey: string;
  /** Null for a reserve. */
  roomId: string | null;
  role: DutyRole;
  staffId: string | null;
  confirm?: boolean;
  reason?: string;
  clientRequestId?: string;
}

export interface DutyRemoveInputDto {
  reason?: string;
  clientRequestId?: string;
}

/** The answer of assign, add and remove. */
export interface DutyChangeResultDto {
  message: string;
  /** The new duty row (a replacement makes a new row), or null after a remove. */
  dutyId: string | null;
  /** The teacher (and the one replaced) got a notice: only for a published duty. */
  told: boolean;
  warnings: ExamProblemDto[];
  duplicate: boolean;
}

export interface DutyPublishInputDto {
  /** Omitted: every sitting of the exam. */
  date?: string;
  /** Required after the `UNFILLED` answer (some duties still have no person). */
  confirm?: boolean;
  clientRequestId?: string;
}

export interface DutyPublishResultDto {
  message: string;
  /** Duties told in this publish. */
  duties: number;
  teachers: number;
  /** Of them a changed duty ("Earlier: ...") and cancelled duties. */
  changed: number;
  cancelled: number;
  /** On duty entries of Flow 13e made or updated. */
  onDutyEntries: number;
  unfilled: number;
  duplicate: boolean;
}

export interface DutyExportInputDto {
  /** One date, or omitted for the whole exam: date, time, room, role, teacher, classes, status. */
  date?: string;
}

/** `details` of 409 `DUTY_WARNINGS`: every warning of the hand assignment; the page lists them and sends the request again with `confirm: true`. */
export interface DutyWarningsDetailsDto {
  warnings: DutyConflictDto[];
}

/** `details` of 409 `UNFILLED`. */
export interface DutyUnfilledDetailsDto {
  unfilled: number;
}

/* ---------- a17: my exam duties ---------- */

export interface MyDutyDto {
  id: string;
  examId: string;
  examName: string;
  date: string;
  day: string;
  start: string;
  end: string;
  /** The start minus the school's reporting minutes ("08:45"). */
  reportBy: string;
  role: DutyRole;
  roomName: string | null;
  /** "Room 7-B, first floor" */
  roomText: string | null;
  classesText: string;
  /** `today` on the day of the sitting until it ends. */
  state: 'upcoming' | 'today' | 'done';
  /** "Changed: earlier Room 7-A" for 14 days after a change, else null. */
  changedTag: string | null;
}

export interface MyDutiesDto {
  /** Upcoming and today, in date order. */
  upcoming: MyDutyDto[];
  /** The last 20 done duties, newest first. */
  past: MyDutyDto[];
  /** "Your next duty: Mon 2 Nov, 09:00, Room 7-B." or null. */
  nextText: string | null;
  /** Duty changes and cancellations of the last 14 days, newest first. */
  notices: { id: string; at: number; text: string }[];
  /** "You have no exam duties." or "No exam duties have been published for you yet.", or null. */
  emptyText: string | null;
  /** "Your periods in this time are covered from the proxy board." and the path of "My proxies", or null. */
  coveredText: string | null;
  /** The school's reporting minutes, for the line "Report 15 minutes before". */
  reportingMinutes: number;
}

/** GET `/duties/card`: the Home card "Exam duties" (a14 of 15a-2 mounts it). 403 or 404 leaves the card out. */
export interface ExamDutyCardDto {
  /** `teacher`: the caller's own duties; `cell`: the exam cell's roster state. */
  kind: 'cell' | 'teacher';
  /** Teacher: upcoming duties. Cell: unfilled duties of the next exam. */
  count: number;
  next: { examId: string; examName: string; date: string; day: string; start: string; roomName: string | null } | null;
  unfilled: number;
  unpublished: number;
  /** "Next duty: Mon 2 Nov, 09:00, Room 7-B." / "Half-yearly: 3 duties are unfilled and 12 are not published." */
  lines: string[];
}
