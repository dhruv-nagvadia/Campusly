import { baseApi } from '../baseApi';
import type {
  DiaryExportDto,
  DiaryHomeDto,
  DiaryRulesDto,
  DiaryRulesResultDto,
  HomeworkDetailDto,
  HomeworkEditInputDto,
  HomeworkEditResultDto,
  HomeworkInputDto,
  HomeworkListDto,
  HomeworkOptionsDto,
  HomeworkOverviewDto,
  HomeworkPostResultDto,
  HomeworkScope,
  HomeworkStatus,
  HomeworkType,
  HomeworkWarningsDto,
  MarkSeenInputDto,
  MarkSeenResultDto,
  ParentDiaryDto,
  ParentHomeworkListDto,
  ReviewAllInputDto,
  ReviewAllResultDto,
  ReviewInputDto,
  ReviewResultDto,
  SubmissionDto,
  SubmitHomeworkInputDto,
  SubmitHomeworkResultDto,
  WithdrawInputDto,
  WithdrawResultDto,
} from '../dto/diary';

/**
 * Flow 14b-I: Diary rules, homework and classwork, submissions and review, the Coordinator overview (staff) and the parent Diary.
 * Tags: 'Homework' is the homework itself (lists, detail, submissions, overview, the parent's Diary list); 'Diary' is everything around it
 * (rules, Home cards, the parent's child chips and their "due" counts). A post, edit, withdraw, review or submission refreshes both; saving the rules
 * refreshes both (the form limits change); marking items seen refreshes only 'Diary' (the cards already show their own `seen` flag).
 */

const diary = (schoolId: string) => `/schools/${schoolId}/diary`;

export interface HomeworkListArgs {
  schoolId: string;
  scope?: HomeworkScope;
  divisionId?: string;
  subjectId?: string;
  type?: HomeworkType;
  status?: HomeworkStatus;
  /** yyyy-mm-dd, the week filter. */
  from?: string;
  to?: string;
  page?: number;
}

export interface HomeworkOverviewArgs {
  schoolId: string;
  /** Last working day of the window, default today. */
  date?: string;
  classId?: string;
  subjectId?: string;
  page?: number;
}

export interface HomeworkWarningsArgs {
  schoolId: string;
  divisionIds: string[];
  type: HomeworkType;
  dueDate?: string;
}

export interface ParentHomeworkArgs {
  studentId: string;
  type?: HomeworkType;
  page?: number;
}

const param = (key: string, value: string | number | undefined) => (value === undefined || value === '' ? {} : { [key]: String(value) });

export const diaryApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDiaryRules: build.query<DiaryRulesResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${diary(schoolId)}/rules` }),
      providesTags: ['Diary'],
    }),
    saveDiaryRules: build.mutation<DiaryRulesResultDto, { schoolId: string; body: DiaryRulesDto }>({
      query: ({ schoolId, body }) => ({ url: `${diary(schoolId)}/rules`, method: 'PUT', body }),
      invalidatesTags: ['Diary', 'Homework'],
    }),
    getDiaryHome: build.query<DiaryHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${diary(schoolId)}/home` }),
      providesTags: ['Diary', 'Homework'],
    }),

    getHomeworkOptions: build.query<HomeworkOptionsDto, { schoolId: string; date?: string }>({
      query: ({ schoolId, date }) => ({ url: `${diary(schoolId)}/homework/options`, params: param('date', date) }),
      providesTags: ['Diary', 'Homework'],
    }),
    getHomeworkWarnings: build.query<HomeworkWarningsDto, HomeworkWarningsArgs>({
      query: ({ schoolId, divisionIds, type, dueDate }) => ({
        url: `${diary(schoolId)}/homework/warnings`,
        params: { divisionIds: divisionIds.join(','), type, ...param('dueDate', dueDate) },
      }),
      providesTags: ['Homework'],
    }),
    postHomework: build.mutation<HomeworkPostResultDto, { schoolId: string; body: HomeworkInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${diary(schoolId)}/homework`, method: 'POST', body }),
      invalidatesTags: ['Homework', 'Diary'],
    }),
    getHomeworkList: build.query<HomeworkListDto, HomeworkListArgs>({
      query: ({ schoolId, scope, divisionId, subjectId, type, status, from, to, page }) => ({
        url: `${diary(schoolId)}/homework`,
        params: { ...param('scope', scope), ...param('divisionId', divisionId), ...param('subjectId', subjectId), ...param('type', type), ...param('status', status), ...param('from', from), ...param('to', to), ...param('page', page) },
      }),
      providesTags: ['Homework'],
    }),
    getHomework: build.query<HomeworkDetailDto, { schoolId: string; homeworkId: string }>({
      query: ({ schoolId, homeworkId }) => ({ url: `${diary(schoolId)}/homework/${homeworkId}` }),
      providesTags: ['Homework'],
    }),
    editHomework: build.mutation<HomeworkEditResultDto, { schoolId: string; homeworkId: string; body: HomeworkEditInputDto }>({
      query: ({ schoolId, homeworkId, body }) => ({ url: `${diary(schoolId)}/homework/${homeworkId}`, method: 'PUT', body }),
      invalidatesTags: ['Homework', 'Diary'],
    }),
    withdrawHomework: build.mutation<WithdrawResultDto, { schoolId: string; homeworkId: string; body: WithdrawInputDto }>({
      query: ({ schoolId, homeworkId, body }) => ({ url: `${diary(schoolId)}/homework/${homeworkId}/withdraw`, method: 'POST', body }),
      invalidatesTags: ['Homework', 'Diary'],
    }),
    getSubmission: build.query<SubmissionDto, { schoolId: string; homeworkId: string; studentId: string }>({
      query: ({ schoolId, homeworkId, studentId }) => ({ url: `${diary(schoolId)}/homework/${homeworkId}/submissions/${studentId}` }),
      providesTags: ['Homework'],
    }),
    reviewSubmission: build.mutation<ReviewResultDto, { schoolId: string; homeworkId: string; body: ReviewInputDto }>({
      query: ({ schoolId, homeworkId, body }) => ({ url: `${diary(schoolId)}/homework/${homeworkId}/review`, method: 'POST', body }),
      invalidatesTags: ['Homework', 'Diary'],
    }),
    reviewAllSubmissions: build.mutation<ReviewAllResultDto, { schoolId: string; homeworkId: string; body: ReviewAllInputDto }>({
      query: ({ schoolId, homeworkId, body }) => ({ url: `${diary(schoolId)}/homework/${homeworkId}/review-all`, method: 'POST', body }),
      invalidatesTags: ['Homework', 'Diary'],
    }),
    /** The submission list of one homework as CSV (roll, student, status, late, reviewed on, remark), built on the server and logged. */
    exportSubmissions: build.mutation<DiaryExportDto, { schoolId: string; homeworkId: string }>({
      query: ({ schoolId, homeworkId }) => ({ url: `${diary(schoolId)}/homework/${homeworkId}/submissions/export`, method: 'POST' }),
    }),

    getHomeworkOverview: build.query<HomeworkOverviewDto, HomeworkOverviewArgs>({
      query: ({ schoolId, date, classId, subjectId, page }) => ({
        url: `${diary(schoolId)}/overview/homework`,
        params: { ...param('date', date), ...param('classId', classId), ...param('subjectId', subjectId), ...param('page', page) },
      }),
      providesTags: ['Homework'],
    }),
    /** The homework register as CSV (section 6), same filters as the overview's latest table; built on the server and logged. */
    exportHomeworkRegister: build.mutation<DiaryExportDto, { schoolId: string; date?: string; classId?: string; subjectId?: string }>({
      query: ({ schoolId, date, classId, subjectId }) => ({ url: `${diary(schoolId)}/export/homework`, method: 'POST', body: { date, classId, subjectId } }),
    }),

    /* ---------- the parent ---------- */
    getParentDiary: build.query<ParentDiaryDto, void>({
      query: () => ({ url: '/parent/diary' }),
      providesTags: ['Diary'],
    }),
    getParentHomework: build.query<ParentHomeworkListDto, ParentHomeworkArgs>({
      query: ({ studentId, type, page }) => ({ url: '/parent/diary/homework', params: { studentId, ...param('type', type), ...param('page', page) } }),
      providesTags: ['Homework'],
    }),
    /** Marks the listed items seen for the child and writes the diary visit (D3: never done by a GET). */
    markHomeworkSeen: build.mutation<MarkSeenResultDto, MarkSeenInputDto>({
      query: (body) => ({ url: '/parent/diary/homework/seen', method: 'POST', body }),
      invalidatesTags: ['Diary'],
    }),
    submitHomework: build.mutation<SubmitHomeworkResultDto, { homeworkId: string; body: SubmitHomeworkInputDto }>({
      query: ({ homeworkId, body }) => ({ url: `/parent/diary/homework/${homeworkId}/submission`, method: 'POST', body }),
      invalidatesTags: ['Homework', 'Diary'],
    }),
  }),
});

export const {
  useGetDiaryRulesQuery,
  useSaveDiaryRulesMutation,
  useGetDiaryHomeQuery,
  useGetHomeworkOptionsQuery,
  useGetHomeworkWarningsQuery,
  usePostHomeworkMutation,
  useGetHomeworkListQuery,
  useGetHomeworkQuery,
  useEditHomeworkMutation,
  useWithdrawHomeworkMutation,
  useGetSubmissionQuery,
  useReviewSubmissionMutation,
  useReviewAllSubmissionsMutation,
  useExportSubmissionsMutation,
  useGetHomeworkOverviewQuery,
  useExportHomeworkRegisterMutation,
  useGetParentDiaryQuery,
  useGetParentHomeworkQuery,
  useMarkHomeworkSeenMutation,
  useSubmitHomeworkMutation,
} = diaryApi;
