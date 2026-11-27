import { createApi } from '@reduxjs/toolkit/query/react';
import { apiBaseQuery } from './baseQuery';

/**
 * The single RTK Query API. Each domain adds its endpoints with `baseApi.injectEndpoints` in
 * src/api/endpoints/<domain>.ts. Add a tag type here when a new cached resource needs invalidation.
 */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: apiBaseQuery,
  tagTypes: ['Session', 'Devices', 'TrustProfile', 'Documents', 'Agreement', 'Members', 'Checklist', 'Schools', 'Leadership', 'Billing', 'Structure', 'Staff', 'Years', 'Classes', 'Periods', 'Subjects', 'Rooms', 'Allocation', 'Bells', 'Timetable', 'Rules', 'Setup', 'Students', 'Families', 'Placement', 'Imports', 'Enquiries', 'Applications', 'Admissions', 'Seats', 'Fees', 'Approvals', 'Leave', 'Attendance', 'StaffAttendance', 'Substitutions', 'Circulars', 'Notices', 'Communication', 'Syllabus', 'SyllabusPlans', 'SyllabusProgress', 'LessonPlans', 'SchoolCalendar', 'Chats', 'Exams', 'ExamSchedule', 'HallTickets', 'ExamSeating', 'Diary', 'Homework', 'Notes', 'MarksSheets', 'MarksProgress', 'MarksModeration', 'MarksSettings', 'Results', 'ResultsParent', 'Rechecks'],
  endpoints: () => ({}),
});
