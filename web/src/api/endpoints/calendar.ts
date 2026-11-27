import { baseApi } from '../baseApi';
import type {
  CalendarCancelInputDto,
  CalendarDeleteResultDto,
  CalendarEntryDetailDto,
  CalendarEntryInputDto,
  CalendarEntryUpdateInputDto,
  CalendarExportInputDto,
  CalendarItemType,
  CalendarLinkChoicesDto,
  CalendarPreviewDto,
  CalendarPreviewInputDto,
  CalendarSaveResultDto,
  CalendarScope,
  CalendarSourcesDto,
  CalendarVisibilityInputDto,
  ParentSchoolCalendarDto,
  PublishSourcesInputDto,
  PublishSourcesResultDto,
  SchoolCalendarDto,
} from '../dto/calendar';
import type { ExportResultDto } from '../dto/syllabusProgress';

/**
 * Flow 14a-3: the school calendar. Staff base path `/schools/:schoolId/communication/calendar`; the parent call is `/parent/calendar`.
 *
 * Tags: every read is tagged 'SchoolCalendar' and also 'Years' (Flow 6 holidays, events, the year's status and its working days: adding or
 * removing a holiday or an event in Flow 6 already invalidates 'Years') and 'Circulars' (the closing dates of polls and consent forms, the
 * linked circular and the parent's answer state follow a send, a withdraw, a close and an answer). A save, a show or hide, a cancel, a delete
 * and "Show to parents" invalidate 'SchoolCalendar', 'Circulars' (the link is shown on the circular) and 'Communication' (a message that was
 * sent used credits, and the Home cards count them). Flow 6 `removeHoliday` and `removeEvent` also invalidate 'SchoolCalendar' and
 * 'Communication' (a published copy is cancelled and parents are told). Previews, link choices and exports change nothing in the cache.
 *
 * Writes carry `clientRequestId`: the same key sent twice is saved once and answered with `duplicate: true`.
 */

const cal = (schoolId: string) => `/schools/${schoolId}/communication/calendar`;
const READS = ['SchoolCalendar', 'Years', 'Circulars'] as const;
const WRITES = ['SchoolCalendar', 'Circulars', 'Communication'] as const;

export interface SchoolCalendarArgs {
  schoolId: string;
  /** Default: the Current year. */
  yearId?: string;
  /** `yyyy-mm`. Default: the month of today, or the first month of the year when today is outside it. */
  month?: string;
  type?: CalendarItemType;
  classId?: string;
  /** `shown`: shown to parents now. `hidden`: everything else. */
  visibility?: 'shown' | 'hidden';
  /** Part of a title. */
  q?: string;
}

export interface CalendarSourcesArgs {
  schoolId: string;
  yearId?: string;
  /** Omitted: every Flow 6 row. */
  state?: 'not_shown' | 'shown';
  source?: 'holiday' | 'event';
  q?: string;
}

export interface CalendarLinkChoiceArgs {
  schoolId: string;
  /** `circular`: sent circulars, polls and consent forms of the year that have no entry (for the entry drawer). `entry`: entries that have no circular (for the circular composer). */
  kind: 'circular' | 'entry';
  yearId?: string;
  /** The entry being edited, so its own current link is still offered. */
  entryId?: string;
  q?: string;
}

export interface ParentCalendarArgs {
  /** `yyyy-mm`. Default: the month of today, or the first month of the year when today is outside it. */
  month?: string;
  /** Narrow to one child; omitted: the whole family. */
  childId?: string;
}

export const calendarApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- staff (a15, a16) ---------- */

    /** a15: the month: day kinds, items (entries, Flow 6 rows not shown yet, closing dates), tiles, filters' classes and the can flags. */
    getSchoolCalendar: build.query<SchoolCalendarDto, SchoolCalendarArgs>({
      query: ({ schoolId, yearId, month, type, classId, visibility, q }) => ({
        url: cal(schoolId),
        params: { ...(yearId ? { yearId } : {}), ...(month ? { month } : {}), ...(type ? { type } : {}), ...(classId ? { classId } : {}), ...(visibility ? { visibility } : {}), ...(q ? { q } : {}) },
      }),
      providesTags: [...READS],
    }),
    /** a15 panel: the Flow 6 holidays and events of the year and whether each is shown to parents. */
    getCalendarSources: build.query<CalendarSourcesDto, CalendarSourcesArgs>({
      query: ({ schoolId, yearId, state, source, q }) => ({
        url: `${cal(schoolId)}/sources`,
        params: { ...(yearId ? { yearId } : {}), ...(state ? { state } : {}), ...(source ? { source } : {}), ...(q ? { q } : {}) },
      }),
      providesTags: [...READS],
    }),
    /** a16 pickers: circulars that can be linked to an entry, or entries that can be linked to a circular. */
    getCalendarLinkChoices: build.query<CalendarLinkChoicesDto, CalendarLinkChoiceArgs>({
      query: ({ schoolId, kind, yearId, entryId, q }) => ({
        url: `${cal(schoolId)}/link-choices`,
        params: { kind, ...(yearId ? { yearId } : {}), ...(entryId ? { entryId } : {}), ...(q ? { q } : {}) },
      }),
      providesTags: [...READS],
    }),
    /** a16 drawer: one entry with its history, series dates and source. 404 for a Flow 6 row that has no entry yet and for a deadline. */
    getCalendarEntry: build.query<CalendarEntryDetailDto, { schoolId: string; entryId: string }>({
      query: ({ schoolId, entryId }) => ({ url: `${cal(schoolId)}/${entryId}` }),
      providesTags: [...READS],
    }),
    /** "Parents of 3 classes will be told: moves from 12 Oct to 14 Oct." before a date change, a cancel or a hide is saved. Changes nothing. */
    previewCalendarChange: build.mutation<CalendarPreviewDto, { schoolId: string; body: CalendarPreviewInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${cal(schoolId)}/preview`, method: 'POST', body }),
    }),
    /** a16: add an entry (a series when `repeat` is set). A new entry tells nobody. */
    createCalendarEntry: build.mutation<CalendarSaveResultDto, { schoolId: string; body: CalendarEntryInputDto }>({
      query: ({ schoolId, body }) => ({ url: cal(schoolId), method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a16: change one entry. Moving the dates of an entry that parents can see tells them (R40). */
    updateCalendarEntry: build.mutation<CalendarSaveResultDto, { schoolId: string; entryId: string; body: CalendarEntryUpdateInputDto }>({
      query: ({ schoolId, entryId, body }) => ({ url: `${cal(schoolId)}/${entryId}`, method: 'PUT', body }),
      invalidatesTags: [...WRITES],
    }),
    /** Show to parents or hide (this entry, or this and the later ones of its series). Tells nobody. */
    setCalendarEntryVisibility: build.mutation<CalendarSaveResultDto, { schoolId: string; entryId: string; body: CalendarVisibilityInputDto }>({
      query: ({ schoolId, entryId, body }) => ({ url: `${cal(schoolId)}/${entryId}/visibility`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** Cancel an entry with a reason. When parents could see it they are told once and the entry stays with a "Cancelled" tag. */
    cancelCalendarEntry: build.mutation<CalendarSaveResultDto, { schoolId: string; entryId: string; body: CalendarCancelInputDto }>({
      query: ({ schoolId, entryId, body }) => ({ url: `${cal(schoolId)}/${entryId}/cancel`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** Delete an own entry that was never shown to parents (this one, or this and the later ones of its series). */
    deleteCalendarEntry: build.mutation<CalendarDeleteResultDto, { schoolId: string; entryId: string; scope?: CalendarScope }>({
      query: ({ schoolId, entryId, scope }) => ({ url: `${cal(schoolId)}/${entryId}`, method: 'DELETE', params: scope ? { scope } : {} }),
      invalidatesTags: [...WRITES],
    }),
    /** "Show to parents" for Flow 6 holidays and events: makes (or switches on) one entry per row group. Silent. */
    publishCalendarSources: build.mutation<PublishSourcesResultDto, { schoolId: string; body: PublishSourcesInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${cal(schoolId)}/publish-sources`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** CSV of the year (or a range), or the audit event of the printed month (`format: print`, `csv` null). Changes nothing, so no tags. */
    exportSchoolCalendar: build.mutation<ExportResultDto, { schoolId: string; body: CalendarExportInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${cal(schoolId)}/export`, method: 'POST', body }),
    }),

    /* ---------- the parent (a17) ---------- */

    /** a17: the month for the family's classes: closed days, published entries, closing dates of open forms. Read only. */
    getParentSchoolCalendar: build.query<ParentSchoolCalendarDto, ParentCalendarArgs | void>({
      query: (args) => ({ url: '/parent/calendar', params: { ...(args?.month ? { month: args.month } : {}), ...(args?.childId ? { childId: args.childId } : {}) } }),
      providesTags: [...READS],
    }),
  }),
});

export const {
  useGetSchoolCalendarQuery,
  useGetCalendarSourcesQuery,
  useGetCalendarLinkChoicesQuery,
  useGetCalendarEntryQuery,
  usePreviewCalendarChangeMutation,
  useCreateCalendarEntryMutation,
  useUpdateCalendarEntryMutation,
  useSetCalendarEntryVisibilityMutation,
  useCancelCalendarEntryMutation,
  useDeleteCalendarEntryMutation,
  usePublishCalendarSourcesMutation,
  useExportSchoolCalendarMutation,
  useGetParentSchoolCalendarQuery,
} = calendarApi;
