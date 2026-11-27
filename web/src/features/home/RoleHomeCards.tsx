import type { WorkspaceDto } from '@/api/dto/auth';
import { CounterHomeCard } from '@/features/fees/parts/CounterHomeCard';
import { ParentHomeCard } from '@/features/fees/parts/ParentHomeCard';
import { UnreadCircularsHomeCard } from '@/features/parentMessages/parts/UnreadCircularsHomeCard';
import { HomeworkDueHomeCard } from '@/features/parentDiary/parts/HomeworkDueHomeCard';
import { FeeHomeCards } from '@/features/fees/parts/FeeHomeCards';
import { AttendanceHomeCard } from '@/features/attendance/parts/AttendanceHomeCard';
import { LeaveHomeCard } from '@/features/leave/parts/LeaveHomeCard';
import { StaffAttendanceHomeCard } from '@/features/staffAttendance/parts/StaffAttendanceHomeCard';
import { SubstitutionHomeCard } from '@/features/substitutions/parts/SubstitutionHomeCard';
import { NoticeHomeCards } from '@/features/communication/parts/NoticeHomeCards';
import { DiaryHomeCards } from '@/features/diary/parts/DiaryHomeCards';
import { NotesHomeCards } from '@/features/diary/parts/NotesHomeCards';
import { NewNotesHomeCard } from '@/features/parentDiary/parts/NewNotesHomeCard';
import { ParentCalendarHomeCard } from '@/features/communication/parts/ParentCalendarHomeCard';
import { ParentChatHomeCard } from '@/features/communication/parts/ParentChatHomeCard';
import { TeacherChatHomeCard } from '@/features/communication/parts/TeacherChatHomeCard';
import { LessonPlanHomeCards } from '@/features/syllabus/parts/LessonPlanHomeCards';
import { LessonPlanLeaderHomeCards } from '@/features/syllabus/parts/LessonPlanLeaderHomeCards';
import { MarksHomeCards } from '@/features/exams/marks/parts/MarksHomeCards';
import { ExamHomeCards } from '@/features/exams/sheet/parts/ExamHomeCards';
import { ResultsHomeCards } from '@/features/exams/results/parts/ResultsHomeCards';
import { ProgressHomeCards } from '@/features/syllabus/parts/ProgressHomeCards';

/** The Home cards of every role (each card shows only for the roles it is for). Shared by the web Home and the phone apps. */
export function RoleHomeCards({ workspace, principal }: { workspace: WorkspaceDto; principal: boolean }) {
  return (
    <>
      <ParentHomeCard />
      <HomeworkDueHomeCard />
      <UnreadCircularsHomeCard />
      <CounterHomeCard />
      <FeeHomeCards hideWaiting={principal} />
      {!principal && <AttendanceHomeCard />}
      <StaffAttendanceHomeCard />
      <SubstitutionHomeCard />
      <NoticeHomeCards />
      <DiaryHomeCards />
      <NotesHomeCards />
      <NewNotesHomeCard />
      <ParentCalendarHomeCard />
      <ParentChatHomeCard />
      <TeacherChatHomeCard />
      <ProgressHomeCards />
      <LessonPlanHomeCards />
      <LessonPlanLeaderHomeCards />
      <MarksHomeCards schoolId={workspace.school?.id ?? ''} />
      <ExamHomeCards schoolId={workspace.school?.id ?? ''} />
      <ResultsHomeCards schoolId={workspace.school?.id ?? ''} />
      <LeaveHomeCard />
    </>
  );
}
