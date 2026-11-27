/**
 * Flow 14a-3 contract: the school calendar that is published to parents. Staff: the month (grid and list) with Flow 6 holidays, working days and
 * events, the entries typed here, and the closing dates of polls and consent forms (a15); add, change, show or hide, cancel and delete an entry,
 * and show Flow 6 dates to parents (a16); parents: the published entries of their children's classes (a17). Dates are yyyy-mm-dd, `at` fields
 * are epoch milliseconds. A **month** is `yyyy-mm`. Every read carries `can` flags and a `readOnlyReason`: the page never works them out.
 * Names are prefixed `SchoolCalendar` and `Calendar` so they do not meet the attendance calendars (`ParentCalendarDto`, `StudentCalendarDayDto`)
 * or the staff leave calendar (`LeaveCalendarDto`). `CalendarLinkDto` (the entry linked to a circular) lives in ./communication.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14a-circulars.md (3.7, 3.9, 4 R39 to R42, 11 screens a15 to a17, 22 "as written").
 */
import type { HolidayType, YearStatus } from '@/domain/academic';
import type { CalendarChangeKind, CalendarDayKind, CalendarSource, CalendarType } from '@/domain/calendar';
import type { AudienceChoiceDto, CalendarLinkDto, CircularKind, ParentAnswerState } from './communication';

export type { CalendarChangeKind, CalendarDayKind, CalendarSource, CalendarType };

/** What an item on the calendar is: an entry type, or a poll or consent form closing date (`deadline`, never typed here). */
export type CalendarItemType = CalendarType | 'deadline';

export type CalendarEntryStatus = 'active' | 'cancelled';

/** `this`: the one entry. `following`: this entry and the later ones of its series (a message is sent once for the whole action). */
export type CalendarScope = 'this' | 'following';

/* ---------- shared pieces (staff and parent) ---------- */

/** One day of the month grid. `itemKeys` are the `key` of the items that touch the day (a range appears on each of its days). */
export interface CalendarDayDto {
  date: string;
  /** 1 to 31 */
  day: number;
  kind: CalendarDayKind;
  /**
   * "Weekly off", "2nd Saturday", the holiday name or "No teaching". Parent view: a Flow 6 holiday that was not published reads "School closed",
   * so a parent never plans a school day on a holiday (decision CD6); the name is shown only when the holiday was published.
   */
  label: string | null;
  itemKeys: string[];
}

/** The last thing that happened to an entry that parents were told about; kept on the entry for `CHANGE_TAG_DAYS` days (a "Date changed" or "Cancelled" tag). */
export interface CalendarChangeDto {
  kind: CalendarChangeKind;
  /** "Moved from 12 Oct to 14 Oct." or "Cancelled: the ground is not ready." (the reason is shown to parents) */
  text: string;
  at: number;
  /** For `moved`: the dates before the change. */
  oldFrom: string | null;
  oldTo: string | null;
}

export interface CalendarSeriesDto {
  id: string;
  /** 1-based position of this entry in its series. */
  position: number;
  total: number;
  /** "3 of 8" */
  text: string;
}

/* ---------- staff: the month (a15) ---------- */

/** Why an item cannot be changed, or what a button cannot do: the flags are the server's decision, the reasons are shown beside the disabled control. */
export interface CalendarItemCanDto {
  /** Open the drawer and save notes, classes, link, reminder, show or hide. */
  edit: boolean;
  /** Title, type and dates can be changed (false for a Flow 6 copy, an exam or PTM feed and a deadline). */
  changeDates: boolean;
  /** Switch "Show to parents" (Hidden to Shown and back). */
  show: boolean;
  cancel: boolean;
  /** Only an own entry that was never shown to parents. */
  delete: boolean;
  /** A Flow 6 row that is not shown to parents yet: "Show to parents" creates its entry. */
  publish: boolean;
}

export interface CalendarItemDto {
  /** `entry:<id>`, `holiday:<firstRowId>`, `event:<rowId>` (a Flow 6 row with no entry yet) or `deadline:<circularId>`: unique in one answer. */
  key: string;
  source: CalendarSource;
  /** The stored entry; null for a Flow 6 row that has no entry yet and for a deadline. */
  entryId: string | null;
  /** Flow 6 row ids behind a `holiday` or `event` item (a holiday of several working days is one item); empty otherwise. */
  sourceIds: string[];
  title: string;
  type: CalendarItemType;
  /** Gujarat list kind of a `holiday` copy (National, State, School); null otherwise. */
  holidayKind: HolidayType | null;
  from: string;
  to: string;
  /** Empty: all classes. Class ids of the year. */
  classIds: string[];
  /** "All classes", "Class 7", "Class 7 and Class 8". */
  classLabel: string;
  /** The switch the office set. */
  showToParents: boolean;
  /** Parents can see it now: active, switched on, and the year is the Current one. */
  shown: boolean;
  status: CalendarEntryStatus;
  /** Plain text, 0 to 300 characters ("10:00 to 13:00 in the classrooms"). */
  note: string | null;
  circular: CalendarLinkedCircularDto | null;
  series: CalendarSeriesDto | null;
  /** "Remind parents the day before" is on. */
  remind: boolean;
  /** Entry version, sent back on a change so two people do not overwrite each other (`ENTRY_CHANGED`). 0 for an item with no entry. */
  version: number;
  change: CalendarChangeDto | null;
  /** The Flow 6 holiday or event has "No teaching on this day". */
  noTeaching: boolean;
  can: CalendarItemCanDto;
  /** Why the dates and title are locked ("Dates come from the Flow 6 holiday list. Change them under Academic years."), else null. */
  lockReason: string | null;
  /** Where to open the item: the circular for a `deadline` (its results page), else null. */
  href: string | null;
}

export interface CalendarLinkedCircularDto {
  id: string;
  /** `CIR/26/0004` */
  number: string;
  title: string;
  kind: CircularKind;
  /** "Withdrawn" and so on, as on the circular row; null for a normal sent circular. */
  tag: string | null;
  /** Poll and consent form: yyyy-mm-dd of closing. */
  closesOn: string | null;
}

export interface CalendarYearChoiceDto {
  id: string;
  /** "2026-27" */
  name: string;
  status: YearStatus;
}

export interface SchoolCalendarTilesDto {
  /** Teaching days in the month shown (Flow 6 `workingDatesIn` less holidays). */
  schoolDays: number;
  /** Items in the month shown (before the filters). */
  items: number;
  /** Of those, shown to parents / not shown. */
  shown: number;
  notShown: number;
  /** Flow 6 holidays and events of the whole year that are not shown to parents: the banner "6 Flow 6 dates are not shown to parents" and its link. */
  flow6NotShown: number;
}

export interface SchoolCalendarDto {
  yearId: string;
  yearName: string;
  yearStatus: YearStatus;
  yearStart: string;
  yearEnd: string;
  years: CalendarYearChoiceDto[];
  month: string;
  /** "October 2026" */
  label: string;
  /** The previous and next month inside the year, else null. */
  prev: string | null;
  next: string | null;
  /** 0 = Sunday: the weekday of the first of the month. */
  firstWeekday: number;
  today: string;
  days: CalendarDayDto[];
  /** In date order, then by type; the filters (`type`, `classId`, `visibility`, `q`) apply here and to `days[].itemKeys`, never to `tiles`. */
  items: CalendarItemDto[];
  tiles: SchoolCalendarTilesDto;
  /** The classes of the year, for the "Applies to" choice and the class filter. `hint` is null. */
  classes: AudienceChoiceDto[];
  limits: { titleMax: number; noteMax: number; maxRepeats: number };
  /** Parents see the calendar of the Current year only: false for an Upcoming or Closed year (the switch "Show to parents" is then disabled with this reason). */
  parentsSee: boolean;
  can: {
    /** Add an entry, change, show or hide, cancel, delete. */
    create: boolean;
    /** Show Flow 6 dates to parents. */
    publishSources: boolean;
    /** Download the CSV and print. */
    export: boolean;
  };
  /** "2025-26 is closed. It is read-only.", "Only the Principal, Vice Principal and Administrative Officer change the calendar." or "Trustees read the calendar."; null when the caller can change it. */
  readOnlyReason: string | null;
}

/* ---------- staff: Flow 6 dates that can be shown to parents (a15 panel) ---------- */

/** A Flow 6 holiday (consecutive working days with the same name are one row) or event, and whether it is shown to parents. */
export interface CalendarSourceRowDto {
  source: 'holiday' | 'event';
  /** Flow 6 row ids, sent back to `publishCalendarSources`. */
  ids: string[];
  title: string;
  from: string;
  to: string;
  /** Rows (days) behind it. */
  days: number;
  holidayKind: HolidayType | null;
  noTeaching: boolean;
  /** The entry made from it, or null when none exists yet. */
  entryId: string | null;
  /** The entry exists, is active and switched on. A hidden or cancelled entry is `false`. */
  shown: boolean;
}

export interface CalendarSourcesDto {
  yearId: string;
  yearName: string;
  items: CalendarSourceRowDto[];
  /** Rows not shown to parents (all of them, whatever the filter). */
  notShown: number;
  can: { publish: boolean };
  readOnlyReason: string | null;
}

export interface PublishSourcesInputDto {
  /** Default: the Current year. */
  yearId?: string;
  items: { source: 'holiday' | 'event'; ids: string[] }[];
  /** Empty or absent: all classes. */
  classIds?: string[];
  clientRequestId: string;
}

export interface PublishSourcesResultDto {
  /** Entries made (one per source row group). */
  created: number;
  /** Source rows that already had an entry and were switched on, or were left as they were. */
  alreadyThere: number;
  entries: { id: string; title: string; from: string; to: string }[];
  /** "6 dates are now shown to parents." (nobody is messaged: a new entry is silent, CD7) */
  message: string;
}

/* ---------- staff: add, change, show or hide, cancel, delete (a16) ---------- */

export interface CalendarRepeatInputDto {
  kind: 'weekly' | 'monthly';
  /** Last date of the series, inside the year. A series is at most `limits.maxRepeats` dates. */
  until: string;
}

export interface CalendarEntryInputDto {
  /** Create only. Default: the Current year. */
  yearId?: string;
  title: string;
  type: CalendarType;
  from: string;
  /** Not before `from`; the same date for one day. */
  to: string;
  /** Empty: all classes. */
  classIds: string[];
  showToParents: boolean;
  /** '' for none. */
  note: string;
  /** A sent circular, poll or consent form of the year; null for none. One to one: `LINK_TAKEN` when either side is linked already. */
  circularId: string | null;
  remind: boolean;
  /** Create only; a one-day Event or Activity. Makes one entry per date, all in one series. */
  repeat?: CalendarRepeatInputDto | null;
  clientRequestId: string;
}

/** Change one entry. Same fields as a new one without `yearId` and `repeat`, and the version that was read. */
export interface CalendarEntryUpdateInputDto extends Omit<CalendarEntryInputDto, 'yearId' | 'repeat'> {
  version: number;
}

/** Who was told, and how, by one saved change (a date change, a cancel, a Flow 6 removal). */
export interface CalendarToldDto {
  kind: CalendarChangeKind;
  families: number;
  classes: number;
  /** WhatsApp and SMS delivered now. The App step always goes. */
  whatsApp: number;
  sms: number;
  /** The WhatsApp and SMS copies wait for the quiet hours to end. */
  held: boolean;
  /** Guardians not tried because the credits ran out. */
  short: number;
  /** The message text. */
  text: string;
}

export interface CalendarSaveResultDto {
  /** The saved entry (for a series, the first). */
  item: CalendarItemDto;
  /** Entries made: 1, or the number of dates of a series. */
  created: number;
  /** Set when parents were told. */
  told: CalendarToldDto | null;
  /** "Saved. 412 families in 3 classes were told about the new date." */
  message: string;
  /** The same `clientRequestId` was already saved. */
  duplicate: boolean;
}

export interface CalendarHistoryRowDto {
  at: number;
  /** Person name, or "System" (a Flow 6 removal, a reminder release). */
  by: string;
  /** "Created.", "Shown to parents.", "Moved from 12 Oct to 14 Oct. 412 families told.", "Cancelled: the ground is not ready." */
  text: string;
  kind: CalendarChangeKind | 'created' | 'edited' | 'shown' | 'hidden' | 'linked';
}

export interface CalendarEntryDetailDto {
  item: CalendarItemDto;
  history: CalendarHistoryRowDto[];
  createdBy: string;
  createdAt: number;
  updatedBy: string | null;
  updatedAt: number | null;
  /** Other dates of the series, in date order. */
  seriesDates: { id: string; from: string; status: CalendarEntryStatus }[];
  /** "From the Flow 6 holiday list: Dussehra, 20 Oct 2026" for a copy, else null. */
  sourceText: string | null;
  /** The linked circular as the circular page names it. */
  link: CalendarLinkDto | null;
}

/** Asks "who would be told?" before saving. Changes nothing. */
export interface CalendarPreviewInputDto {
  entryId: string;
  action: 'update' | 'cancel' | 'hide';
  /** `update` only: the new values (leave out what is not changed). */
  from?: string;
  to?: string;
  classIds?: string[];
  showToParents?: boolean;
}

export interface CalendarPreviewDto {
  /** Parents are told when the change is saved. A new entry, a title, class, note or link change, show and hide tell nobody. */
  tells: boolean;
  kind: CalendarChangeKind | null;
  /** The message as parents get it. */
  text: string | null;
  /** "Parents of 3 classes will be told: moves from 12 Oct to 14 Oct." or "Parents are not told." with the reason. */
  line: string;
  classes: number;
  families: number;
  guardians: number;
  /** Largest possible WhatsApp and SMS count and the balance (as the circular composer). */
  estimate: number;
  balance: number;
  creditWarning: string | null;
  /** `HH:MM` when the WhatsApp and SMS copies would wait for the quiet hours to end, else null. */
  quietUntil: string | null;
}

export interface CalendarVisibilityInputDto {
  show: boolean;
  scope?: CalendarScope;
  /** Needed for scope `this`. */
  version?: number;
  clientRequestId: string;
}

export interface CalendarCancelInputDto {
  /** 5 to 300 characters; parents read it. */
  reason: string;
  scope?: CalendarScope;
  version?: number;
  clientRequestId: string;
}

export interface CalendarDeleteResultDto {
  deleted: number;
  message: string;
}

/** Entries or circulars that can be linked to each other (a16 picker, and the "Link to a calendar entry" field of the circular composer). */
export interface CalendarLinkChoiceDto {
  id: string;
  /** Title. */
  label: string;
  /** "CIR/26/0012 · Poll" or "12 to 14 Oct 2026 · Event". */
  hint: string;
}

export interface CalendarLinkChoicesDto {
  items: CalendarLinkChoiceDto[];
}

export interface CalendarExportInputDto {
  /** `print` writes the audit event for the printed month and returns no file. */
  format: 'csv' | 'print';
  yearId?: string;
  /** Default the whole year. */
  from?: string;
  to?: string;
  type?: CalendarItemType;
  classId?: string;
  visibility?: 'shown' | 'hidden';
  clientRequestId: string;
}

/* ---------- parent: the calendar (a17) ---------- */

export interface ParentCalendarCircularDto {
  id: string;
  title: string;
  kind: CircularKind;
  /** "Withdrawn" or null. */
  tag: string | null;
  /** Poll and consent form of this family: what is still to do. Null for a plain circular. */
  answerState: ParentAnswerState | null;
  /** yyyy-mm-dd of closing, for a poll or consent form. */
  closesOn: string | null;
}

export interface ParentCalendarItemDto {
  /** `entry:<id>` or `deadline:<circularId>`. */
  key: string;
  /** `own`, `holiday`, `event`, `exam`, `ptm` or `deadline`. */
  source: CalendarSource;
  title: string;
  type: CalendarItemType;
  from: string;
  to: string;
  note: string | null;
  /** "All classes" or "Class 7". */
  classLabel: string;
  /**
   * The children the item is for ("Aarav", "Aarav and Diya"), only when the family has children in different classes and the item is not for
   * all classes (R39); '' otherwise.
   */
  forLabel: string;
  status: CalendarEntryStatus;
  /** A "Date changed" or "Cancelled" tag for `CHANGE_TAG_DAYS` days. */
  change: CalendarChangeDto | null;
  /** The linked circular (RSVP, consent, details), or for a `deadline` the form itself. */
  circular: ParentCalendarCircularDto | null;
  /** `/parent/circulars/:id` for a deadline, else null (the circular link is in `circular`). */
  href: string | null;
}

export interface ParentCalendarChildDto {
  studentId: string;
  name: string;
  /** "5-A" */
  divisionLabel: string;
}

export interface ParentSchoolCalendarDto {
  schoolName: string;
  /** The Current year; null when the school has none. */
  yearName: string | null;
  today: string;
  month: string;
  label: string;
  prev: string | null;
  next: string | null;
  firstWeekday: number;
  /** The login's own child first, then the others. */
  children: ParentCalendarChildDto[];
  /** The child the answer is narrowed to (`childId`), or null for the whole family. */
  childId: string | null;
  days: CalendarDayDto[];
  /** Published and active items of the family's classes, cancelled ones with their tag, and the closing dates of open polls and consent forms. */
  items: ParentCalendarItemDto[];
  /** Teaching days of the month. */
  schoolDays: number;
  /** Items moved or cancelled in the last `CHANGE_TAG_DAYS` days. */
  updates: number;
  /** "No child is linked to this mobile number. Ask the school office." when `children` is empty, else null. */
  emptyText: string | null;
}
