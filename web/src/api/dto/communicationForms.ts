import type { CircularStatus } from './communication';

/**
 * Flow 14a-2 contract: polls and consent forms. A poll or a consent form is a circular of kind `poll` or `consent` (`CircularInputDto`,
 * `CircularRowDto.form` and `CircularDetailDto` in communication.ts); this file holds the response side: the answer of a parent, the results
 * and lists for the sender, closing, the office recording a paper consent, and the print and CSV of the consent list.
 * Dates are yyyy-mm-dd, `at` fields are epoch milliseconds. No DTO here carries a mobile number: a guardian is a name and a relation.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14a-circulars.md (sections 3.4, 4 R27 to R29, 11 a13 to a14b, 12, 20).
 */

export type FormKind = 'poll' | 'consent';
/** The two fixed consent answers (FR-29-08). A poll answer is the text of one of its options. */
export type ConsentAnswer = 'consent' | 'no_consent';
/** App: the guardian answered in the Parent workspace. Office: the office recorded a signed paper slip. */
export type ResponseSource = 'app' | 'office';
/** Consent form groups (BR-29-07): "no answer" counts as no consent at closing, but is shown as its own group. */
export type ConsentGroup = 'consent' | 'no_consent' | 'no_answer';
/** Row filter on the results list. A poll has answered and no_answer; a consent form has the three groups and answered. */
export type FormResponseState = 'answered' | 'no_answer' | 'consent' | 'no_consent';
export type FormStatus = 'open' | 'closed';

/** Limits the composer and the handler share (R3, R28). */
export const FORM_LIMITS = {
  optionsMin: 2,
  optionsMax: 8,
  optionMaxChars: 60,
  /** Days after the closing date during which the office may still record a paper slip (Q13). */
  paperDaysAfterClose: 7,
  scanNameMax: 120,
} as const;

/** The consent options shown to a parent, in this order. */
export const CONSENT_OPTIONS: readonly { value: ConsentAnswer; label: string }[] = [
  { value: 'consent', label: 'I give consent' },
  { value: 'no_consent', label: 'I do not give consent' },
];

/* ---------- results for the sender (a14, and the Responses tab of a3) ---------- */

export interface PollOptionResultDto {
  text: string;
  count: number;
  /** Whole percent of the families that answered, cut down; 0 when nobody answered. */
  percent: number;
}

export interface ConsentCountsDto {
  consent: number;
  noConsent: number;
  /** Children with no answer: counted as no consent at closing. */
  noAnswer: number;
}

export interface FormSummaryDto {
  kind: FormKind;
  /** Open until the closing date ends or the sender closes it. A closed form is never reopened. */
  status: FormStatus;
  closesOn: string;
  /** Epoch ms of closing: the end of the closing date, or the moment the sender closed it. Null while open. */
  closedAt: number | null;
  /** Who closed it early (name), null when it closed on its date or is open. */
  closedBy: string | null;
  /** Last date the office may record a paper slip (closing date plus 7 days). */
  paperUntil: string;
  /** Poll: families in the audience. Consent form: children in the audience. */
  total: number;
  /** Poll: families that answered. Consent form: children with an answer. */
  responded: number;
  /** "260 of 412 families responded" or "38 of 41 children answered". */
  respondedText: string;
  /** Poll: one entry per option, in the order written. Consent form: empty. */
  options: PollOptionResultDto[];
  /** Consent form: the three counts. Poll: null. */
  groups: ConsentCountsDto | null;
}

export interface FormResultsDto {
  circularId: string;
  number: string;
  title: string;
  kind: FormKind;
  /** Withdrawn circulars keep their answers; the page says "Withdrawn". */
  circularStatus: CircularStatus;
  audienceLabel: string;
  summary: FormSummaryDto;
  can: {
    /** Close the form now (sender, approver roles, Principal; an open form only). */
    close: boolean;
    /** Record a paper consent (consent form; Administrative Officer, Principal, Vice Principal, the sender; before closing and for 7 days after). */
    recordPaper: boolean;
    download: boolean;
    /** Print the consent list in three groups (consent form only). */
    print: boolean;
  };
  /** Why Close is not offered ("This form is already closed."), else null. */
  closeReason: string | null;
  /** Why Record paper consent is not offered ("The 7 days after closing are over."), else null. */
  paperReason: string | null;
  /** Why the whole page is read only (a Trustee, a Withdrawn circular), else null. */
  readOnlyReason: string | null;
}

/** One row per family for a poll, one row per child for a consent form (BR-29-07). */
export interface FormResponseRowDto {
  /** Stable key: the family id (poll) or the student id (consent). Used by the history call. */
  key: string;
  familyId: string;
  /** Consent form only. */
  studentId: string | null;
  /** Poll: "Aarav 7-B, Diya 9-A". Consent form: "Aarav Sharma". */
  studentLabel: string;
  /** Consent form only: "5-A" and the roll number, for the print order and the filter. */
  divisionLabel: string | null;
  rollNo: string | null;
  state: 'answered' | 'no_answer';
  /** Consent form only: which group the row is in. Null for a poll. */
  group: ConsentGroup | null;
  /** Poll: the option text. Consent form: "I give consent" or "I do not give consent". Null when there is no answer. */
  answerText: string | null;
  /** Consent form only: the stored answer value. */
  answer: ConsentAnswer | null;
  /** The guardian who gave the latest answer. Null when there is no answer. */
  by: { name: string; relation: string } | null;
  at: number | null;
  source: ResponseSource | null;
  /** Office source only: the signed slip file name, and who recorded it. */
  scanName: string | null;
  recordedBy: string | null;
  /** Number of earlier answers replaced by the latest one (0 when never changed). */
  changes: number;
}

export interface FormResponseListDto {
  items: FormResponseRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Counts for the filter chips, ignoring the current filter. */
  counts: { all: number; answered: number; noAnswer: number; consent: number; noConsent: number };
}

export interface FormHistoryItemDto {
  at: number;
  answerText: string;
  by: { name: string; relation: string };
  source: ResponseSource;
  /** Office source only. receivedOn is the date written on the slip (yyyy-mm-dd). */
  receivedOn: string | null;
  scanName: string | null;
  recordedBy: string | null;
  /** True for the answer that stands now. */
  current: boolean;
}

/** Every answer ever given by or for one family (poll) or child (consent form), newest first. Staff cannot edit any of it. */
export interface FormHistoryDto {
  title: string;
  studentLabel: string;
  items: FormHistoryItemDto[];
}

/* ---------- closing ---------- */

export interface FormCloseResultDto {
  /** "The poll is closed. Parents can no longer answer." */
  message: string;
  closedAt: number;
}

/* ---------- paper consent (a14b) ---------- */

export interface PaperGuardianDto {
  id: string;
  name: string;
  relation: string;
}

export interface PaperStudentDto {
  studentId: string;
  /** "Aarav Sharma, 5-A, roll 12". */
  label: string;
  /** What is recorded now for this child, so the drawer can warn before replacing it. Null when no answer. */
  current: { answer: ConsentAnswer; source: ResponseSource; at: number } | null;
  guardians: PaperGuardianDto[];
}

/** The children (at most 20 per call, filtered by `q`) and the dates the drawer needs. */
export interface PaperOptionsDto {
  students: PaperStudentDto[];
  /** More children match than the 20 shown: the drawer asks the person to type more of the name. */
  more: boolean;
  /** Earliest and latest allowed slip date (yyyy-mm-dd): the day the form was sent, and today. */
  receivedMin: string;
  receivedMax: string;
  paperUntil: string;
}

export interface PaperConsentInputDto {
  studentId: string;
  guardianId: string;
  answer: ConsentAnswer;
  /** Date written on the signed slip, yyyy-mm-dd, between the sending date and today. */
  receivedOn: string;
  /** File name of the signed slip: 1 to 120 characters, PDF, JPG or PNG (the demo keeps the name only). */
  scanName: string;
  /** Send true after `ANSWER_EXISTS` when the person confirms the slip replaces the answer that stands. */
  replaceExisting?: boolean;
  clientRequestId: string;
}

export interface PaperConsentResultDto {
  /** "Recorded by office: Aarav Sharma, consent." */
  message: string;
  /** True when it replaced an earlier answer (a history row was added). */
  replaced: boolean;
  row: FormResponseRowDto;
}

/* ---------- downloads and print ---------- */

export interface FormDownloadInputDto {
  /** answers: who answered; no_answer: who did not; all: both (a consent form has the three groups in one file). */
  part: 'all' | 'answers' | 'no_answer';
}

/** The CSV is built on the server and the download is logged. It has names and answers, never a mobile number. */
export interface FormDownloadDto {
  fileName: string;
  csv: string;
}

export interface ConsentPrintRowDto {
  rollNo: string | null;
  studentName: string;
  divisionLabel: string;
  /** Guardian who answered: "Nirav Sharma (father)". Empty for no answer. */
  guardianLabel: string;
  /** "14 Oct 2026, 18:42" is formatted by the page from `at`. */
  at: number | null;
  /** True when recorded by the office from a paper slip. */
  office: boolean;
}

export interface ConsentPrintGroupDto {
  key: ConsentGroup;
  /** "Consent given", "Consent not given", "No answer". */
  label: string;
  count: number;
  rows: ConsentPrintRowDto[];
}

/** The consent list for printing (US-29-07), always all three groups in this order, each by class, division and roll number. */
export interface ConsentPrintDto {
  schoolName: string;
  number: string;
  title: string;
  audienceLabel: string;
  closesOn: string;
  closedAt: number | null;
  /** Epoch ms the list was prepared. */
  printedAt: number;
  groups: ConsentPrintGroupDto[];
}

/* ---------- the parent answers (a13) ---------- */

/** One thing the family answers: the whole family for a poll (studentId null), one child for a consent form. */
export interface ParentAnswerItemDto {
  studentId: string | null;
  /** Consent form: "Aarav, 5-A". Poll: null. */
  childLabel: string | null;
  /** Poll: the option text. Consent form: the answer value. Null when not answered yet. */
  answer: string | null;
  answerText: string | null;
  /** Who gave the latest answer: "Nirav Sharma (father)", and whether it was the person looking. */
  by: string | null;
  byMe: boolean;
  at: number | null;
  source: ResponseSource | null;
}

export interface ParentFormDto {
  circularId: string;
  kind: FormKind;
  title: string;
  /** Closed: "This poll is closed" / "This form is closed". Withdrawn: "This circular was withdrawn." */
  state: 'open' | 'closed' | 'withdrawn';
  closesOn: string;
  /** Epoch ms of closing, null while open. */
  closedAt: number | null;
  /** Poll: the options in order. Consent form: the two fixed consent options. */
  options: { value: string; label: string }[];
  /** Poll: one item. Consent form: one item per child of the family in the audience, in class and roll order. */
  answers: ParentAnswerItemDto[];
  /** False once the form is closed or withdrawn. */
  canAnswer: boolean;
  /** The sentence for the closed or withdrawn state, else null. */
  stateText: string | null;
  /** "You can change your answer until 14 Oct 2026." while open, else null. */
  changeNote: string | null;
}

export interface ParentAnswerInputDto {
  /** Poll: one entry with studentId null and the option text. Consent form: one entry per child being answered, studentId required. */
  answers: { studentId: string | null; answer: string }[];
  clientRequestId: string;
}

export interface ParentAnswerResultDto {
  /** "Saved. You can change it until the school closes the form." */
  message: string;
  /** The form as it stands now, so the page needs no second call. */
  form: ParentFormDto;
}
