import { baseApi } from '../baseApi';
import type { DiaryExportDto } from '../dto/diary';
import type { BehaviourLogDto, BehaviourQueryArgs, NotesHomeDto, StudentBehaviourDto } from '../dto/diaryBehaviour';

/**
 * Flow 14b-III: the behaviour log (b20), the points of one student by term (the report card remarks hook) and the Home cards of notes (b21).
 * Points are derived from Sent notes, so every call that changes a note (tag `Notes`) or the Diary rules (tag `Diary`, the "Behaviour log"
 * switch) refreshes these reads. The CSV is built on the server (no note text) and logged.
 */

const diary = (schoolId: string) => `/schools/${schoolId}/diary`;
const param = (key: string, value: string | undefined) => (value === undefined || value === '' ? {} : { [key]: value });
const filters = ({ yearId, classId, divisionId, termId, month }: BehaviourQueryArgs) => ({ ...param('yearId', yearId), ...param('classId', classId), ...param('divisionId', divisionId), ...param('termId', termId), ...param('month', month) });

export const diaryBehaviourApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getBehaviourLog: build.query<BehaviourLogDto, BehaviourQueryArgs>({
      query: (args) => ({ url: `${diary(args.schoolId)}/behaviour`, params: filters(args) }),
      providesTags: ['Notes', 'Diary'],
    }),
    /** The log as a CSV: one row per child with counts and points, never note text; logged. */
    exportBehaviourLog: build.mutation<DiaryExportDto, BehaviourQueryArgs>({
      query: (args) => ({ url: `${diary(args.schoolId)}/export/behaviour`, method: 'POST', body: filters(args) }),
    }),
    getStudentBehaviour: build.query<StudentBehaviourDto, { schoolId: string; studentId: string; termId?: string }>({
      query: ({ schoolId, studentId, termId }) => ({ url: `${diary(schoolId)}/students/${studentId}/behaviour`, params: param('termId', termId) }),
      providesTags: ['Notes', 'Diary'],
    }),
    getNotesHome: build.query<NotesHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${diary(schoolId)}/home/notes` }),
      providesTags: ['Notes', 'Diary'],
    }),
  }),
});

export const { useGetBehaviourLogQuery, useExportBehaviourLogMutation, useGetStudentBehaviourQuery, useGetNotesHomeQuery } = diaryBehaviourApi;
