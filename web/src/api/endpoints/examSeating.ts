import { baseApi } from '../baseApi';
import type {
  DutyAddInputDto,
  DutyAssignInputDto,
  DutyCandidatesDto,
  DutyChangeResultDto,
  DutyExportInputDto,
  DutyGenerateInputDto,
  DutyGenerateResultDto,
  DutyPublishInputDto,
  DutyPublishResultDto,
  DutyRemoveInputDto,
  DutyRole,
  DutyRosterDto,
  ExamDutyCardDto,
  MyDutiesDto,
  SeatingBoardDto,
  SeatingExamChoicesDto,
  SeatingExportInputDto,
  SeatingFinalInputDto,
  SeatingGenerateInputDto,
  SeatingMoveInputDto,
  SeatingPlanDto,
  SeatingPrintDto,
  SeatingPrintKind,
  SeatingPrintLogInputDto,
  SeatingReplaceRoomInputDto,
  SeatingResultDto,
  SeatingRoomChoicesDto,
} from '../dto/examSeating';
import type { ExportResultDto } from '../dto/syllabusProgress';

/**
 * Flow 15a-3: seating planner and invigilation. All paths are under `/schools/:schoolId/exams`.
 *
 * Route order in the mock (`handlers/examSeating.ts`, imported BEFORE `handlers/examSheet.ts` and `handlers/exams.ts`):
 * 1. fixed paths that would otherwise be read as an exam id: `GET /exams/seating-choices`, `GET /exams/duties/mine`, `GET /exams/duties/card`;
 * 2. inside one exam: `GET /exams/:examId/seating/print` and `POST /exams/:examId/seating/export` and `/print-log` BEFORE `GET /exams/:examId/seating/:sittingKey`;
 *    `GET /exams/:examId/duties/candidates`, `POST /exams/:examId/duties/generate`, `/publish`, `/export` BEFORE `PUT` and `DELETE /exams/:examId/duties/:dutyId`.
 * A sitting key is `2026-11-02_0900` (date and start of the earliest paper, `sittingKeyOf` in `src/domain/examSeating.ts`).
 *
 * Tags: reads provide `ExamSeating` (and the data they are made from: the date sheets, the rooms, the allocation, leave and the On duty board). A seating
 * write invalidates `ExamSeating`, `HallTickets` (a Final plan and a seat change replace hall tickets) and `ExamSchedule` (the family Exams tab shows the
 * room and seat). A duty write invalidates `ExamSeating` and `Substitutions` (a published duty makes an On duty entry for Flow 13e, proxies follow).
 * Reads that only produce a print page, a candidate list or a CSV change nothing in the cache.
 */

const base = (schoolId: string) => `/schools/${schoolId}/exams`;
const SEATING_READS = ['ExamSeating', 'ExamSchedule', 'Exams', 'Years', 'Classes', 'Rooms', 'Students', 'Allocation'] as const;
const DUTY_READS = ['ExamSeating', 'ExamSchedule', 'Exams', 'Staff', 'Rooms', 'Allocation', 'Leave', 'Substitutions'] as const;
const SEATING_WRITES = ['ExamSeating', 'HallTickets', 'ExamSchedule'] as const;
const DUTY_WRITES = ['ExamSeating', 'Substitutions'] as const;

const params = (o: Record<string, string | undefined>): Record<string, string> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string>;

export interface SittingArgs {
  schoolId: string;
  examId: string;
  /** `2026-11-02_0900` */
  sittingKey: string;
}

export interface SeatingPrintArgs {
  schoolId: string;
  examId: string;
  kind: Exclude<SeatingPrintKind, 'roster'>;
  /** One sitting, or one date, or (both omitted) the whole exam. */
  sittingKey?: string;
  date?: string;
  /** One room of the chosen sitting, or all rooms. */
  roomId?: string;
}

export const examSeatingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- a15, a16, a18: the exam picker ---------- */

    /** a15, a16, a18: the exams that have sittings and the one to open first. Fixed path, registered before `GET /exams/:examId`. */
    getSeatingExamChoices: build.query<SeatingExamChoicesDto, { schoolId: string; yearId?: string }>({
      query: ({ schoolId, yearId }) => ({ url: `${base(schoolId)}/seating-choices`, params: params({ yearId }) }),
      providesTags: [...SEATING_READS],
    }),

    /* ---------- a15: seating plan ---------- */

    /** a15: the sittings of an exam with the state of each plan and its duties. */
    getSeatingBoard: build.query<SeatingBoardDto, { schoolId: string; examId: string }>({
      query: ({ schoolId, examId }) => ({ url: `${base(schoolId)}/${examId}/seating` }),
      providesTags: [...SEATING_READS],
    }),
    /** a15: one sitting with its plan (rooms, seats, unseated students, stale reasons, log), or `plan: null`. A class teacher gets the seats of the own division only. */
    getSeatingPlan: build.query<SeatingPlanDto, SittingArgs>({
      query: ({ schoolId, examId, sittingKey }) => ({ url: `${base(schoolId)}/${examId}/seating/${sittingKey}` }),
      providesTags: [...SEATING_READS],
    }),
    /** a15 dialog "Rooms": the rooms the sitting can use, in the default fill order, with the room that is busy at that time. */
    getSeatingRoomChoices: build.query<SeatingRoomChoicesDto, SittingArgs>({
      query: ({ schoolId, examId, sittingKey }) => ({ url: `${base(schoolId)}/${examId}/seating/${sittingKey}/rooms` }),
      providesTags: [...SEATING_READS],
    }),
    /** a15: make the plan (or a new one, with `confirm: true`). 409 `NOT_ENOUGH_SEATS` carries `SeatingShortDetailsDto` and saves nothing. */
    generateSeating: build.mutation<SeatingResultDto, SittingArgs & { body: SeatingGenerateInputDto }>({
      query: ({ schoolId, examId, sittingKey, body }) => ({ url: `${base(schoolId)}/${examId}/seating/${sittingKey}/generate`, method: 'POST', body }),
      invalidatesTags: [...SEATING_WRITES],
    }),
    /** a15: move or swap students by hand (all moves checked as a whole). On a Final plan the moved students get a new hall ticket version and their families are told. */
    moveSeats: build.mutation<SeatingResultDto, SittingArgs & { body: SeatingMoveInputDto }>({
      query: ({ schoolId, examId, sittingKey, body }) => ({ url: `${base(schoolId)}/${examId}/seating/${sittingKey}/seats`, method: 'PUT', body }),
      invalidatesTags: [...SEATING_WRITES],
    }),
    /** a15: move everyone of one room to another room (a closed room, a room that is needed elsewhere). */
    replaceSeatingRoom: build.mutation<SeatingResultDto, SittingArgs & { body: SeatingReplaceRoomInputDto }>({
      query: ({ schoolId, examId, sittingKey, body }) => ({ url: `${base(schoolId)}/${examId}/seating/${sittingKey}/replace-room`, method: 'POST', body }),
      invalidatesTags: [...SEATING_WRITES],
    }),
    /** a15: make the plan Final: room and seat go on the hall tickets and the family Exams tab; tickets already made get a new version, families are told once. */
    finalizeSeating: build.mutation<SeatingResultDto, SittingArgs & { body: SeatingFinalInputDto }>({
      query: ({ schoolId, examId, sittingKey, body }) => ({ url: `${base(schoolId)}/${examId}/seating/${sittingKey}/final`, method: 'POST', body }),
      invalidatesTags: [...SEATING_WRITES],
    }),
    /** a15: the seat list of one sitting, one date or the whole exam as CSV. Writes an audit event. */
    exportSeating: build.mutation<ExportResultDto, { schoolId: string; examId: string; body: SeatingExportInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/seating/export`, method: 'POST', body }),
    }),

    /* ---------- a18: room lists and door notices ---------- */

    /** a18: the pages of the room lists or the door notices (a door notice has no names). Fixed path `seating/print`, registered before `seating/:sittingKey`. */
    getSeatingPrint: build.query<SeatingPrintDto, SeatingPrintArgs>({
      query: ({ schoolId, examId, kind, sittingKey, date, roomId }) => ({ url: `${base(schoolId)}/${examId}/seating/print`, params: params({ kind, sitting: sittingKey, date, room: roomId }) }),
      providesTags: [...SEATING_READS],
    }),
    /** a18: writes the audit line of a print (the room list names students). Called when the person presses Print. */
    logSeatingPrint: build.mutation<{ ok: true }, { schoolId: string; examId: string; body: SeatingPrintLogInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/seating/print-log`, method: 'POST', body }),
    }),

    /* ---------- a16: invigilation duties ---------- */

    /** a16: every sitting of the exam with rooms, duties, the duty count per teacher, the conflicts and the history. `date` narrows the sittings (the roster print asks for one day). */
    getDutyRoster: build.query<DutyRosterDto, { schoolId: string; examId: string; date?: string }>({
      query: ({ schoolId, examId, date }) => ({ url: `${base(schoolId)}/${examId}/duties`, params: params({ date }) }),
      providesTags: [...DUTY_READS],
    }),
    /** a16 dialog "Assign": the people for one duty with their count, the day's load and every conflict. A person who is away is listed `blocked`. */
    getDutyCandidates: build.query<DutyCandidatesDto, { schoolId: string; examId: string; sittingKey: string; roomId?: string; role: DutyRole; dutyId?: string }>({
      query: ({ schoolId, examId, sittingKey, roomId, role, dutyId }) => ({ url: `${base(schoolId)}/${examId}/duties/candidates`, params: params({ sitting: sittingKey, room: roomId, role, duty: dutyId }) }),
      providesTags: [...DUTY_READS],
    }),
    /** a16: make the duties of some or all sittings: `fill` keeps what is assigned, `redo` replaces everything (confirm once any is published). */
    generateDuties: build.mutation<DutyGenerateResultDto, { schoolId: string; examId: string; body: DutyGenerateInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/duties/generate`, method: 'POST', body }),
      invalidatesTags: [...DUTY_WRITES],
    }),
    /** a16: put a person on a duty, replace the person, or leave it Unfilled (`staffId: null`). 409 `DUTY_WARNINGS` lists the warnings; send again with `confirm: true`. */
    assignDuty: build.mutation<DutyChangeResultDto, { schoolId: string; examId: string; dutyId: string; body: DutyAssignInputDto }>({
      query: ({ schoolId, examId, dutyId, body }) => ({ url: `${base(schoolId)}/${examId}/duties/${dutyId}`, method: 'PUT', body }),
      invalidatesTags: [...DUTY_WRITES],
    }),
    /** a16: add one more invigilator to a room (up to 4) or a reserve to a sitting. */
    addDuty: build.mutation<DutyChangeResultDto, { schoolId: string; examId: string; body: DutyAddInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/duties`, method: 'POST', body }),
      invalidatesTags: [...DUTY_WRITES],
    }),
    /** a16: take a duty slot away (a room keeps at least one invigilator). A published duty tells the teacher it is cancelled. */
    removeDuty: build.mutation<DutyChangeResultDto, { schoolId: string; examId: string; dutyId: string; body: DutyRemoveInputDto }>({
      query: ({ schoolId, examId, dutyId, body }) => ({ url: `${base(schoolId)}/${examId}/duties/${dutyId}`, method: 'DELETE', body }),
      invalidatesTags: [...DUTY_WRITES],
    }),
    /** a16: tell the teachers (one message each) and make the On duty entries of Flow 13e. 409 `UNFILLED` asks for `confirm: true`. */
    publishDuties: build.mutation<DutyPublishResultDto, { schoolId: string; examId: string; body: DutyPublishInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/duties/publish`, method: 'POST', body }),
      invalidatesTags: [...DUTY_WRITES],
    }),
    /** a16 and a18: the roster as CSV (date, time, room, role, teacher, classes, status). Writes an audit event. */
    exportDuties: build.mutation<ExportResultDto, { schoolId: string; examId: string; body: DutyExportInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/duties/export`, method: 'POST', body }),
    }),

    /* ---------- a17 and Home: my duties ---------- */

    /** a17: the caller's published duties across the exams of the year, the change notices and the covered-periods line. Fixed path, registered before `GET /exams/:examId`. */
    getMyDuties: build.query<MyDutiesDto, { schoolId: string; yearId?: string }>({
      query: ({ schoolId, yearId }) => ({ url: `${base(schoolId)}/duties/mine`, params: params({ yearId }) }),
      providesTags: ['ExamSeating', 'ExamSchedule', 'Substitutions', 'Leave'],
    }),
    /** Home: the card "Exam duties" of a teacher or staff member (own next duty) and of the exam cell (unfilled and not published). 403 for every other role. */
    getExamDutyCard: build.query<ExamDutyCardDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/duties/card` }),
      providesTags: ['ExamSeating', 'ExamSchedule', 'Leave'],
    }),
  }),
});

export const {
  useGetSeatingExamChoicesQuery,
  useGetSeatingBoardQuery,
  useGetSeatingPlanQuery,
  useGetSeatingRoomChoicesQuery,
  useGenerateSeatingMutation,
  useMoveSeatsMutation,
  useReplaceSeatingRoomMutation,
  useFinalizeSeatingMutation,
  useExportSeatingMutation,
  useGetSeatingPrintQuery,
  useLogSeatingPrintMutation,
  useGetDutyRosterQuery,
  useGetDutyCandidatesQuery,
  useGenerateDutiesMutation,
  useAssignDutyMutation,
  useAddDutyMutation,
  useRemoveDutyMutation,
  usePublishDutiesMutation,
  useExportDutiesMutation,
  useGetMyDutiesQuery,
  useGetExamDutyCardQuery,
} = examSeatingApi;
