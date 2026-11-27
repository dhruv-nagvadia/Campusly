import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { StepGate } from '@/features/setup/parts/StepGate';
import { page } from './lazyPage';
import { FullPageSpinner, NotFoundRoute, PublicOnly, RequireConsole, RequireParent, RequireReady, RequireSchoolArea, RequireSession, RequireSignup, RequireStudent, RequireTrust } from './guards';


/**
 * The route table. Who may see a page is decided by the guard around it (src/app/guards.tsx);
 * where a person goes after sign-in is decided by nextAuthPath (src/features/auth/nextStep.ts).
 * Every page is lazy loaded; guards and the app shell are not.
 */
export const routes: RouteObject[] = [
  {
    HydrateFallback: FullPageSpinner,
    children: [
      { path: '/', element: <Navigate to="/home" replace /> },

      // Open to anyone
      { path: '/privacy-notice', ...page(() => import('@/features/auth/pages/PrivacyNoticePage'), 'PrivacyNoticePage') },
      { path: '/session-expired', ...page(() => import('@/features/auth/pages/SessionExpiredPage'), 'SessionExpiredPage') },
      { path: '/account-locked', ...page(() => import('@/features/auth/pages/AccountLockedPage'), 'AccountLockedPage') },
      { path: '/invite/:token', ...page(() => import('@/features/auth/pages/InviteLandingPage'), 'InviteLandingPage') },
      { path: '/forgot-password', ...page(() => import('@/features/auth/pages/ForgotPasswordPage'), 'ForgotPasswordPage') },
      { path: '/forgot-password/sent', ...page(() => import('@/features/auth/pages/ResetLinkSentPage'), 'ResetLinkSentPage') },
      { path: '/reset-password', ...page(() => import('@/features/auth/pages/SetNewPasswordPage'), 'SetNewPasswordPage') },
      // Flow 10: parent pages, no sign-in (enquiry form, registration, documents, offer)
      { path: '/admission/register/:token', ...page(() => import('@/features/admissions/public/PublicRegistrationPage'), 'PublicRegistrationPage') },
      { path: '/admission/documents/:token', ...page(() => import('@/features/admissions/public/PublicDocumentsPage'), 'PublicDocumentsPage') },
      { path: '/admission/offer/:token', ...page(() => import('@/features/admissions/public/PublicOfferPage'), 'PublicOfferPage') },
      { path: '/admission/:schoolCode', ...page(() => import('@/features/enquiries/public/PublicEnquiryPage'), 'PublicEnquiryPage') },
      // Flow 12: the QR on a printed receipt opens this page, no sign-in
      { path: '/receipt-check', ...page(() => import('@/features/fees/pages/PublicReceiptCheckPage'), 'PublicReceiptCheckPage') },
      // Flow 15a-2: the code on a printed hall ticket opens this page, no sign-in and no student name
      { path: '/public/hall-ticket/:token', ...page(() => import('@/features/exams/sheet/pages/PublicHallTicketCheckPage'), 'PublicHallTicketCheckPage') },
      // Flow 14a-1: the link in a WhatsApp, SMS or email copy of a circular, no sign-in
      { path: '/c/:token', ...page(() => import('@/features/parentMessages/pages/PublicCircularPage'), 'PublicCircularPage') },
      // Flow 12c: the test gateway page (a hosted payment page, no sign-in)
      { path: '/gateway/:token', ...page(() => import('@/features/fees/pages/GatewayPage'), 'GatewayPage') },
      // Demo phone apps (src/apps): open one, or go back to the web app. The app itself is the same routes in a phone shell.
      { path: '/app/family', ...page(() => import('@/apps/shared/AppEntryPage'), 'FamilyAppEntryPage') },
      { path: '/app/staff', ...page(() => import('@/apps/shared/AppEntryPage'), 'StaffAppEntryPage') },
      { path: '/app/exit', ...page(() => import('@/apps/shared/AppEntryPage'), 'AppExitPage') },
      // Flow 2: start a Trust (self sign-up). The first two pages are open; the wizard needs the verified number.
      { path: '/start', ...page(() => import('@/features/onboarding/pages/StartPage'), 'StartPage') },
      { path: '/start/otp', ...page(() => import('@/features/onboarding/pages/EnterSignupOtpPage'), 'EnterSignupOtpPage') },
      {
        element: <RequireSignup />,
        children: [
          { path: '/start/resume', ...page(() => import('@/features/onboarding/pages/ResumeDraftPage'), 'ResumeDraftPage') },
          { path: '/start/trust', ...page(() => import('@/features/onboarding/pages/TrustBasicsPage'), 'TrustBasicsPage') },
          { path: '/start/owner', ...page(() => import('@/features/onboarding/pages/OwnerDetailsPage'), 'OwnerDetailsPage') },
          { path: '/start/review', ...page(() => import('@/features/onboarding/pages/ReviewPage'), 'ReviewPage') },
        ],
      },

      // Sign-in pages: a signed-in person is sent on to the next step
      {
        element: <PublicOnly />,
        children: [
          { path: '/sign-in', ...page(() => import('@/features/auth/pages/SignInMobilePage'), 'SignInMobilePage') },
          { path: '/sign-in/otp', ...page(() => import('@/features/auth/pages/EnterOtpPage'), 'EnterOtpPage') },
          { path: '/sign-in/email', ...page(() => import('@/features/auth/pages/SignInEmailPage'), 'SignInEmailPage') },
          { path: '/console/sign-in', ...page(() => import('@/features/console/ConsoleSignInPage'), 'ConsoleSignInPage') },
          { path: '/console/two-step', ...page(() => import('@/features/console/ConsoleTwoStepPage'), 'ConsoleTwoStepPage') },
          { path: '/console/setup', ...page(() => import('@/features/console/ConsoleSetupPage'), 'ConsoleSetupPage') },
        ],
      },

      // Signed in, steps still pending (privacy, who is using, consent, workspace)
      {
        element: <RequireSession />,
        children: [
          { path: '/who-is-using', ...page(() => import('@/features/auth/pages/WhoIsUsingPage'), 'WhoIsUsingPage') },
          { path: '/workspaces', ...page(() => import('@/features/auth/pages/ChooseWorkspacePage'), 'ChooseWorkspacePage') },
          { path: '/access-paused', ...page(() => import('@/features/auth/pages/AccessPausedPage'), 'AccessPausedPage') },
          { path: '/consent', ...page(() => import('@/features/auth/pages/ParentConsentPage'), 'ParentConsentPage') },
          { path: '/payment-needed', ...page(() => import('@/features/onboarding/pages/PaymentNeededPage'), 'PaymentNeededPage') },
          { path: '/start/welcome', ...page(() => import('@/features/onboarding/pages/WelcomePage'), 'WelcomePage') },
          {
            // Everything inside the app shell needs every step done
            element: <RequireReady />,
            children: [
              {
                // Flow 4: the New school steps have no sidebar (Setup bar, rule 8)
                element: <RequireTrust />,
                children: [
                  { path: '/schools/new', element: <Navigate to="/schools/new/basics" replace /> },
                  { path: '/schools/new/basics', ...page(() => import('@/features/schools/pages/NewSchoolBasicsPage'), 'NewSchoolBasicsPage') },
                  { path: '/schools/new/profile', ...page(() => import('@/features/schools/pages/NewSchoolProfilePage'), 'NewSchoolProfilePage') },
                  { path: '/schools/new/identifiers', ...page(() => import('@/features/schools/pages/NewSchoolIdentifiersPage'), 'NewSchoolIdentifiersPage') },
                  { path: '/schools/new/plan', ...page(() => import('@/features/schools/pages/NewSchoolPlanPage'), 'NewSchoolPlanPage') },
                  { path: '/schools/new/review', ...page(() => import('@/features/schools/pages/NewSchoolReviewPage'), 'NewSchoolReviewPage') },
                ],
              },
              {
                element: <AppShell />,
                children: [
                  { path: '/home', ...page(() => import('@/features/home/HomePage'), 'HomePage') },
                  { path: '/profile', ...page(() => import('@/features/account/ProfilePage'), 'ProfilePage') },
                  { path: '/devices', ...page(() => import('@/features/account/DevicesPage'), 'DevicesPage') },
                  { path: '/app/more', ...page(() => import('@/apps/shared/AppMorePage'), 'AppMorePage') },
                  { path: '/planned/:slug', ...page(() => import('@/features/home/PlannedPage'), 'PlannedPage') },
                  {
                    // Flow 12c: the Parent workspace: fees, pay, receipts
                    element: <RequireParent />,
                    children: [
                      { path: '/parent/fees', ...page(() => import('@/features/fees/pages/ParentFeesPage'), 'ParentFeesPage') },
                      { path: '/parent/pay/:orderId', ...page(() => import('@/features/fees/pages/ParentPayPage'), 'ParentPayPage') },
                      { path: '/parent/receipts', ...page(() => import('@/features/fees/pages/ParentReceiptsPage'), 'ParentReceiptsPage') },
                      { path: '/parent/receipts/:receiptId', ...page(() => import('@/features/fees/pages/ParentReceiptPage'), 'ParentReceiptPage') },
                      // Flow 13c: the parent's attendance and leave
                      { path: '/parent/attendance', ...page(() => import('@/features/attendance/pages/ParentAttendancePage'), 'ParentAttendancePage') },
                      { path: '/parent/leave', ...page(() => import('@/features/attendance/pages/ParentLeavePage'), 'ParentLeavePage') },
                      // Flow 14a-1: the parent's circulars
                      { path: '/parent/circulars', ...page(() => import('@/features/parentMessages/pages/ParentCircularsPage'), 'ParentCircularsPage') },
                      { path: '/parent/circulars/:circularId', ...page(() => import('@/features/parentMessages/pages/ParentCircularPage'), 'ParentCircularPage') },
                      // Flow 14a-3: the parent's school calendar
                      { path: '/parent/calendar', ...page(() => import('@/features/parentMessages/pages/ParentCalendarPage'), 'ParentCalendarPage') },
                      // Flow 14a-4: the parent's chat with teachers (list and one thread, the same page)
                      { path: '/parent/chat', ...page(() => import('@/features/parentMessages/pages/ParentChatPage'), 'ParentChatPage') },
                      { path: '/parent/chat/:threadId', ...page(() => import('@/features/parentMessages/pages/ParentChatPage'), 'ParentChatPage') },
                      // Flow 14b-I: the parent's Diary (homework and classwork; Notes come with 14b-II)
                      { path: '/parent/diary', ...page(() => import('@/features/parentDiary/pages/ParentDiaryPage'), 'ParentDiaryPage') },
                      // Flow 14b-II: the parent's Notes (list with Acknowledge, one note with the reply thread)
                      { path: '/parent/diary/notes', ...page(() => import('@/features/parentDiary/pages/ParentNotesPage'), 'ParentNotesPage') },
                      { path: '/parent/diary/notes/:noteId', ...page(() => import('@/features/parentDiary/pages/ParentNotePage'), 'ParentNotePage') },
                      // Flow 15a-2: the parent's Exams tab (date sheet, syllabus) and the hall ticket of a child
                      { path: '/parent/exams', ...page(() => import('@/features/exams/sheet/pages/FamilyExamsPages'), 'ParentExamsPage') },
                      { path: '/parent/exams/tickets/:ticketId', ...page(() => import('@/features/exams/sheet/pages/HallTicketPage'), 'ParentHallTicketPage') },
                      // Flow 15c-1: the parent's results (list with "New", one result with Acknowledge and the re-check form)
                      { path: '/parent/exams/results', ...page(() => import('@/features/exams/sheet/pages/FamilyResultsPages'), 'ParentResultsPage') },
                      { path: '/parent/exams/results/:publicationId', ...page(() => import('@/features/exams/sheet/pages/FamilyResultsPages'), 'ParentResultPage') },
                    ],
                  },
                  {
                    // Flow 14a-1: the student's notices
                    element: <RequireStudent />,
                    children: [
                        { path: '/student/notices', ...page(() => import('@/features/parentMessages/pages/StudentNoticesPage'), 'StudentNoticesPage') },
                        { path: '/student/notices/:circularId', ...page(() => import('@/features/parentMessages/pages/StudentNoticePage'), 'StudentNoticePage') },
                        // Flow 15a-2: the student's Exams tab and hall ticket
                        { path: '/student/exams', ...page(() => import('@/features/exams/sheet/pages/FamilyExamsPages'), 'StudentExamsPage') },
                        { path: '/student/exams/tickets/:ticketId', ...page(() => import('@/features/exams/sheet/pages/HallTicketPage'), 'StudentHallTicketPage') },
                        // Flow 15c-1: the student's own results (from the class the school sets), read only
                        { path: '/student/exams/results', ...page(() => import('@/features/exams/sheet/pages/FamilyResultsPages'), 'StudentResultsPage') },
                        { path: '/student/exams/results/:publicationId', ...page(() => import('@/features/exams/sheet/pages/FamilyResultsPages'), 'StudentResultPage') },
                    ],
                  },
                  {
                    // Flow 3: Trust setup and people, for trustee workspaces only
                    element: <RequireTrust />,
                    children: [
                      { path: '/trust/setup', ...page(() => import('@/features/trust/pages/SetupChecklistPage'), 'SetupChecklistPage') },
                      { path: '/trust/profile', ...page(() => import('@/features/trust/pages/TrustProfilePage'), 'TrustProfilePage') },
                      { path: '/trust/documents', ...page(() => import('@/features/trust/pages/TrustDocumentsPage'), 'TrustDocumentsPage') },
                      { path: '/trust/agreement', ...page(() => import('@/features/trust/pages/AgreementPage'), 'AgreementPage') },
                      { path: '/trust/members', ...page(() => import('@/features/trust/pages/MembersPage'), 'MembersPage') },
                      // Flow 4: billing of each school
                      { path: '/trust/billing', ...page(() => import('@/features/billing/pages/BillingPage'), 'BillingPage') },
                      { path: '/trust/billing/pay/:schoolId', ...page(() => import('@/features/billing/pages/PayPage'), 'PayPage') },
                      // Flow 4: schools of the Trust
                      { path: '/schools', ...page(() => import('@/features/schools/pages/SchoolsListPage'), 'SchoolsListPage') },
                      // Flow 11a: approvals and fees at Trust level
                      { path: '/trust/approvals', ...page(() => import('@/features/approvals/pages/ApprovalsPage'), 'ApprovalsPage') },
                      { path: '/trust/approval-rules', ...page(() => import('@/features/approvals/pages/ApprovalRulesPage'), 'ApprovalRulesPage') },
                      { path: '/trust/fees', ...page(() => import('@/features/fees/pages/TrustFeesPage'), 'TrustFeesPage') },
                      { path: '/trust/fees/collection', ...page(() => import('@/features/fees/pages/TrustCollectionPage'), 'TrustCollectionPage') },
                      { path: '/trust/fees/heads', ...page(() => import('@/features/fees/pages/FeeHeadsPage'), 'FeeHeadsPage') },
                      // Flow 14c-2: syllabus overview of the Trust's schools
                      { path: '/trust/syllabus', ...page(() => import('@/features/syllabus/pages/TrustSyllabusPage'), 'TrustSyllabusPage') },
                    ],
                  },
                  {
                    // Flow 4: one school, for trustees and for people working inside that school
                    element: <RequireSchoolArea />,
                    children: [
                      { path: '/schools/:schoolId', ...page(() => import('@/features/schools/pages/SchoolProfilePage'), 'SchoolProfilePage') },
                      { path: '/schools/:schoolId/settings', ...page(() => import('@/features/schools/pages/SchoolSettingsPage'), 'SchoolSettingsPage') },
                      { path: '/schools/:schoolId/setup', ...page(() => import('@/features/setup/pages/BranchChecklistPage'), 'BranchChecklistPage') },
                      { path: '/school/setup', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SetupRedirect') },
                      { path: '/schools/:schoolId/leadership', ...page(() => import('@/features/schools/pages/LeadershipPage'), 'LeadershipPage') },
                      { path: '/school/profile', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ProfileRedirect') },
                      { path: '/school/leadership', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LeadershipRedirect') },
                      // Flow 5: departments, designations and the staff directory
                      { path: '/schools/:schoolId/departments', ...page(() => import('@/features/staff/pages/StructurePage'), 'StructurePage') },
                      { path: '/schools/:schoolId/staff', ...page(() => import('@/features/staff/pages/StaffListPage'), 'StaffListPage') },
                      { path: '/schools/:schoolId/staff/import', ...page(() => import('@/features/staff/pages/StaffImportPage'), 'StaffImportPage') },
                      { path: '/schools/:schoolId/staff/:staffId', ...page(() => import('@/features/staff/pages/StaffProfilePage'), 'StaffProfilePage') },
                      { path: '/school/departments', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'DepartmentsRedirect') },
                      { path: '/school/staff', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'StaffRedirect') },
                      // Flow 6: academic years, classes, subjects and periods, rooms
                      { path: '/schools/:schoolId/years', ...page(() => import('@/features/academic/pages/YearsPage'), 'YearsPage') },
                      { path: '/schools/:schoolId/years/:yearId', ...page(() => import('@/features/academic/pages/YearPage'), 'YearPage') },
                      { path: '/schools/:schoolId/years/:yearId/calendar', ...page(() => import('@/features/academic/pages/CalendarPage'), 'CalendarPage') },
                      {
                        element: <StepGate step="classes" />,
                        children: [
                          { path: '/schools/:schoolId/classes', ...page(() => import('@/features/academic/pages/ClassesPage'), 'ClassesPage') },
                          { path: '/schools/:schoolId/classes/:classId/streams', ...page(() => import('@/features/academic/pages/StreamsPage'), 'StreamsPage') },
                        ],
                      },
                      {
                        element: <StepGate step="subjects" />,
                        children: [
                          { path: '/schools/:schoolId/subjects', ...page(() => import('@/features/academic/pages/SubjectsPage'), 'SubjectsPage') },
                        ],
                      },
                      { path: '/schools/:schoolId/rooms', ...page(() => import('@/features/academic/pages/RoomsPage'), 'RoomsPage') },
                      { path: '/school/years', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'YearsRedirect') },
                      { path: '/school/classes', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ClassesRedirect') },
                      { path: '/school/subjects', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SubjectsRedirect') },
                      { path: '/school/rooms', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'RoomsRedirect') },
                      // Flow 7: teacher allocation, bell schedules, timetable
                      {
                        element: <StepGate step="allocation" />,
                        children: [
                          { path: '/schools/:schoolId/allocation', ...page(() => import('@/features/timetable/pages/AllocationPage'), 'AllocationPage') },
                        ],
                      },
                      {
                        element: <StepGate step="bells" />,
                        children: [
                          { path: '/schools/:schoolId/bell-schedules', ...page(() => import('@/features/timetable/pages/BellSchedulesPage'), 'BellSchedulesPage') },
                        ],
                      },
                      {
                        element: <StepGate step="timetables" />,
                        children: [
                          { path: '/schools/:schoolId/timetable', ...page(() => import('@/features/timetable/pages/TimetablePage'), 'TimetablePage') },
                          { path: '/schools/:schoolId/timetable/divisions/:divisionId', ...page(() => import('@/features/timetable/pages/DivisionTimetablePage'), 'DivisionTimetablePage') },
                        ],
                      },
                      { path: '/school/allocation', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'AllocationRedirect') },
                      { path: '/school/bell-schedules', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'BellSchedulesRedirect') },
                      { path: '/school/timetable', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'TimetableRedirect') },
                      // Flow 9: students, families, divisions and roll numbers, import
                      { path: '/schools/:schoolId/students', ...page(() => import('@/features/students/pages/StudentsListPage'), 'StudentsListPage') },
                      { path: '/schools/:schoolId/students/new', ...page(() => import('@/features/students/pages/AddStudentPage'), 'AddStudentPage') },
                      { path: '/schools/:schoolId/students/corrections', ...page(() => import('@/features/students/pages/CorrectionsInboxPage'), 'CorrectionsInboxPage') },
                      { path: '/schools/:schoolId/students/import', ...page(() => import('@/features/studentImport/pages/ImportWizardPage'), 'ImportWizardPage') },
                      { path: '/schools/:schoolId/students/imports', ...page(() => import('@/features/studentImport/pages/ImportHistoryPage'), 'ImportHistoryPage') },
                      { path: '/schools/:schoolId/students/photos', ...page(() => import('@/features/studentImport/pages/PhotoUploadPage'), 'PhotoUploadPage') },
                      { path: '/schools/:schoolId/students/:studentId', ...page(() => import('@/features/students/pages/StudentProfilePage'), 'StudentProfilePage') },
                      { path: '/schools/:schoolId/families', ...page(() => import('@/features/students/pages/FamiliesPage'), 'FamiliesPage') },
                      { path: '/schools/:schoolId/divisions', ...page(() => import('@/features/placement/pages/DivisionsRollPage'), 'DivisionsRollPage') },
                      { path: '/schools/:schoolId/my-class', ...page(() => import('@/features/placement/pages/MyClassPage'), 'MyClassPage') },
                      { path: '/school/students', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'StudentsRedirect') },
                      { path: '/school/families', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'FamiliesRedirect') },
                      { path: '/school/divisions', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'DivisionsRollRedirect') },
                      { path: '/school/my-class', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MyClassRedirect') },
                      { path: '/school/corrections', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'CorrectionsRedirect') },
                      // Flow 10: enquiries, registration, applications, offers, waitlist, RTE, admission settings
                      { path: '/schools/:schoolId/admissions/enquiries', ...page(() => import('@/features/enquiries/pages/EnquiriesBoardPage'), 'EnquiriesBoardPage') },
                      { path: '/schools/:schoolId/admissions/enquiries/:enquiryId', ...page(() => import('@/features/enquiries/pages/EnquiryDetailPage'), 'EnquiryDetailPage') },
                      { path: '/schools/:schoolId/admissions/follow-ups', ...page(() => import('@/features/enquiries/pages/FollowUpsPage'), 'FollowUpsPage') },
                      { path: '/schools/:schoolId/admissions/fees', ...page(() => import('@/features/enquiries/pages/RegistrationFeesPage'), 'RegistrationFeesPage') },
                      { path: '/schools/:schoolId/admissions/rte-import', ...page(() => import('@/features/enquiries/pages/RteImportPage'), 'RteImportPage') },
                      { path: '/schools/:schoolId/admissions/settings', ...page(() => import('@/features/enquiries/pages/AdmissionSettingsPage'), 'AdmissionSettingsPage') },
                      { path: '/schools/:schoolId/admissions/register', ...page(() => import('@/features/admissions/pages/RegistrationFormPage'), 'RegistrationFormPage') },
                      { path: '/schools/:schoolId/admissions/applications', ...page(() => import('@/features/admissions/pages/ApplicationsPage'), 'ApplicationsPage') },
                      { path: '/schools/:schoolId/admissions/applications/:applicationId', ...page(() => import('@/features/admissions/pages/ApplicationDetailPage'), 'ApplicationDetailPage') },
                      { path: '/schools/:schoolId/admissions/waitlist', ...page(() => import('@/features/admissions/pages/WaitlistPage'), 'WaitlistPage') },
                      { path: '/school/enquiries', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'EnquiriesRedirect') },
                      { path: '/school/follow-ups', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'FollowUpsRedirect') },
                      { path: '/school/applications', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ApplicationsRedirect') },
                      { path: '/school/waitlist', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'WaitlistRedirect') },
                      { path: '/school/registration-fees', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'RegistrationFeesRedirect') },
                      { path: '/school/admission-settings', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'AdmissionSettingsRedirect') },
                      { path: '/school/my-profile', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MyProfileRedirect') },
                      // Flow 11a: approvals, fee heads, fee structures, concessions, opening dues. Flow 11b: services
                      { path: '/schools/:schoolId/approvals', ...page(() => import('@/features/approvals/pages/ApprovalsPage'), 'ApprovalsPage') },
                      // Flow 13b: student attendance (mark, register of a day, daily dashboard, rules, monthly register)
                      { path: '/schools/:schoolId/attendance', ...page(() => import('@/features/attendance/pages/DailyAttendancePage'), 'DailyAttendancePage') },
                      { path: '/schools/:schoolId/attendance/mark', ...page(() => import('@/features/attendance/pages/MarkAttendancePage'), 'MarkAttendancePage') },
                      { path: '/schools/:schoolId/attendance/mark/:divisionId', ...page(() => import('@/features/attendance/pages/RegisterPage'), 'RegisterPage') },
                      { path: '/schools/:schoolId/attendance/rules', ...page(() => import('@/features/attendance/pages/AttendanceRulesPage'), 'AttendanceRulesPage') },
                      { path: '/schools/:schoolId/attendance/register', ...page(() => import('@/features/attendance/pages/MonthlyRegisterPage'), 'MonthlyRegisterPage') },
                      { path: '/schools/:schoolId/attendance/leave', ...page(() => import('@/features/attendance/pages/LeaveRequestsPage'), 'LeaveRequestsPage') },
                      { path: '/schools/:schoolId/attendance/follow-ups', ...page(() => import('@/features/attendance/pages/FollowupsPage'), 'FollowupsPage') },
                      { path: '/schools/:schoolId/attendance/alerts', ...page(() => import('@/features/attendance/pages/AbsentAlertsPage'), 'AbsentAlertsPage') },
                      { path: '/schools/:schoolId/attendance/low', ...page(() => import('@/features/attendance/pages/LowAttendancePage'), 'LowAttendancePage') },
                      // Flow 13f: period-wise attendance, subject-wise attendance and the opening attendance import
                      { path: '/schools/:schoolId/attendance/periods', ...page(() => import('@/features/attendance/pages/MyPeriodsPage'), 'MyPeriodsPage') },
                      { path: '/schools/:schoolId/attendance/periods/:divisionId/:slot', ...page(() => import('@/features/attendance/pages/PeriodRegisterPage'), 'PeriodRegisterPage') },
                      { path: '/schools/:schoolId/attendance/subjects', ...page(() => import('@/features/attendance/pages/SubjectAttendancePage'), 'SubjectAttendancePage') },
                      { path: '/schools/:schoolId/attendance/opening', ...page(() => import('@/features/attendance/pages/OpeningAttendancePage'), 'OpeningAttendancePage') },
                      { path: '/school/my-periods', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MyPeriodsRedirect') },
                      { path: '/school/attendance/subjects', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SubjectAttendanceRedirect') },
                      { path: '/school/attendance/opening', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'OpeningAttendanceRedirect') },
                      { path: '/school/attendance', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'AttendanceRedirect') },
                      { path: '/school/attendance/leave', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LeaveRequestsRedirect') },
                      { path: '/school/attendance/follow-ups', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'FollowupsRedirect') },
                      { path: '/school/attendance/alerts', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'AbsentAlertsRedirect') },
                      { path: '/school/attendance/low', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LowAttendanceRedirect') },
                      // Flow 14a-1: circulars, staff notices, communication rules, could not deliver
                      { path: '/schools/:schoolId/circulars', ...page(() => import('@/features/communication/pages/CircularsPage'), 'CircularsPage') },
                      { path: '/schools/:schoolId/circulars/new', ...page(() => import('@/features/communication/pages/NewCircularPage'), 'NewCircularPage') },
                      { path: '/schools/:schoolId/circulars/:circularId/edit', ...page(() => import('@/features/communication/pages/NewCircularPage'), 'NewCircularPage') },
                      { path: '/schools/:schoolId/circulars/:circularId', ...page(() => import('@/features/communication/pages/CircularDetailPage'), 'CircularDetailPage') },
                      // Flow 14a-2: poll results and consent received for one circular
                      { path: '/schools/:schoolId/circulars/:circularId/responses', ...page(() => import('@/features/communication/pages/CircularResponsesPage'), 'CircularResponsesPage') },
                      { path: '/schools/:schoolId/communication/rules', ...page(() => import('@/features/communication/pages/CommunicationRulesPage'), 'CommunicationRulesPage') },
                      { path: '/schools/:schoolId/communication/undelivered', ...page(() => import('@/features/communication/pages/UndeliveredPage'), 'UndeliveredPage') },
                      // Flow 14a-3: the school calendar (a15; the entry drawer a16 is `?entry=` on this page)
                      { path: '/schools/:schoolId/communication/calendar', ...page(() => import('@/features/communication/pages/SchoolCalendarPage'), 'SchoolCalendarPage') },
                      // Flow 14a-4: the teacher's chat with parents (a19) and chat oversight for leaders (a20; a thread opens in a drawer, `?thread=`)
                      { path: '/schools/:schoolId/chats', ...page(() => import('@/features/communication/pages/TeacherChatPage'), 'TeacherChatPage') },
                      { path: '/schools/:schoolId/chats/:threadId', ...page(() => import('@/features/communication/pages/TeacherChatPage'), 'TeacherChatPage') },
                      { path: '/schools/:schoolId/communication/chats', ...page(() => import('@/features/communication/pages/ChatOversightPage'), 'ChatOversightPage') },
                      { path: '/schools/:schoolId/my-circulars', ...page(() => import('@/features/communication/pages/MyCircularsPage'), 'MyCircularsPage') },
                      { path: '/schools/:schoolId/notices', ...page(() => import('@/features/communication/pages/StaffNoticesPage'), 'StaffNoticesPage') },
                      { path: '/school/circulars', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'CircularsRedirect') },
                      { path: '/school/communication-rules', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'CommunicationRulesRedirect') },
                      { path: '/school/undelivered', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'UndeliveredRedirect') },
                      { path: '/school/calendar', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SchoolCalendarRedirect') },
                      { path: '/school/chats', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'TeacherChatsRedirect') },
                      { path: '/school/chat-oversight', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ChatOversightRedirect') },
                      { path: '/school/my-circulars', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MyCircularsRedirect') },
                      { path: '/school/notices', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'NoticesRedirect') },
                      // Flow 15a-1: exam setup (a1 list with the pack and copy dialogs a3, a2 one exam, a4 grading scales, a5 term formula, a6 exam settings)
                      { path: '/schools/:schoolId/exams', ...page(() => import('@/features/exams/pages/ExamListPage'), 'ExamListPage') },
                      { path: '/schools/:schoolId/exams/new', ...page(() => import('@/features/exams/pages/ExamSetupPage'), 'ExamSetupPage') },
                      { path: '/schools/:schoolId/exams/grading', ...page(() => import('@/features/exams/pages/GradingScalesPage'), 'GradingScalesPage') },
                      { path: '/schools/:schoolId/exams/formula', ...page(() => import('@/features/exams/pages/TermFormulaPage'), 'TermFormulaPage') },
                      { path: '/schools/:schoolId/exams/settings', ...page(() => import('@/features/exams/pages/ExamSettingsPage'), 'ExamSettingsPage') },
                      { path: '/schools/:schoolId/exams/:examId', ...page(() => import('@/features/exams/pages/ExamSetupPage'), 'ExamSetupPage') },
                      // Flow 15a-2: date sheet (a7 with a8, a9), hall tickets (a10) and one ticket (a11)
                      { path: '/schools/:schoolId/exams/:examId/datesheet', ...page(() => import('@/features/exams/sheet/pages/DateSheetPage'), 'DateSheetPage') },
                      { path: '/schools/:schoolId/exams/:examId/tickets', ...page(() => import('@/features/exams/sheet/pages/HallTicketsPage'), 'HallTicketsPage') },
                      { path: '/schools/:schoolId/exams/tickets/:ticketId', ...page(() => import('@/features/exams/sheet/pages/HallTicketPage'), 'StaffHallTicketPage') },
                      { path: '/school/exams', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ExamsRedirect') },
                      // Flow 15a-3: seating plan (a15), invigilation duties (a16), my exam duties (a17), room lists, door notices and the roster to print (a18). Static `seating` and `duties` win over `/exams/:examId`.
                      { path: '/schools/:schoolId/exams/seating', ...page(() => import('@/features/exams/seating/pages/SeatingPlanPage'), 'SeatingPlanPage') },
                      { path: '/schools/:schoolId/exams/seating/print', ...page(() => import('@/features/exams/seating/pages/SeatingPrintPage'), 'SeatingPrintPage') },
                      { path: '/schools/:schoolId/exams/duties', ...page(() => import('@/features/exams/seating/pages/DutyRosterPage'), 'DutyRosterPage') },
                      { path: '/schools/:schoolId/exams/duties/mine', ...page(() => import('@/features/exams/seating/pages/MyExamDutiesPage'), 'MyExamDutiesPage') },
                      { path: '/school/exam-seating', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ExamSeatingRedirect') },
                      { path: '/school/exam-duties', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ExamDutiesRedirect') },
                      { path: '/school/my-exam-duties', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MyExamDutiesRedirect') },
                      // Flow 15b-1: marks entry (b1 progress with dialog b2 and drawer b15, b3 my marks entry, b4 grid with dialogs b5 and b6, b7 class view). Static `marks` wins over `/exams/:examId`.
                      { path: '/schools/:schoolId/exams/marks', ...page(() => import('@/features/exams/marks/pages/MarksProgressPage'), 'MarksProgressPage') },
                      { path: '/schools/:schoolId/exams/marks/mine', ...page(() => import('@/features/exams/marks/pages/MyMarksPage'), 'MyMarksPage') },
                      { path: '/schools/:schoolId/exams/marks/sheets/:sheetId', ...page(() => import('@/features/exams/marks/pages/MarkSheetPage'), 'MarkSheetPage') },
                      { path: '/schools/:schoolId/exams/marks/class/:divisionId', ...page(() => import('@/features/exams/marks/pages/MarksClassViewPage'), 'MarksClassViewPage') },
                      // Flow 15b-2: moderation (b11), the marks register (b12) and marks settings (b13); lock (b8) and change (b9) are dialogs, b10 is in the Approvals inbox.
                      { path: '/schools/:schoolId/exams/marks/moderation', ...page(() => import('@/features/exams/marks/pages/MarksModerationPage'), 'MarksModerationPage') },
                      { path: '/schools/:schoolId/exams/marks/register', ...page(() => import('@/features/exams/marks/pages/MarksRegisterPage'), 'MarksRegisterPage') },
                      { path: '/schools/:schoolId/exams/marks/settings', ...page(() => import('@/features/exams/marks/pages/MarksSettingsPage'), 'MarksSettingsPage') },
                      { path: '/school/marks', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MarksRedirect') },
                      { path: '/school/marks-register', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MarksRegisterRedirect') },
                      { path: '/school/marks-moderation', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MarksModerationRedirect') },
                      { path: '/school/marks-settings', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MarksSettingsRedirect') },
                      // Flow 15c-1: results to parents (c1 class table with dialogs c2 preview, c4 send, publish, schedule and c8 withdraw, corrections; c3 what parents see; c5 subject remarks; c6 acknowledgement tracker; c7 re-check requests). Static `results` wins over `/exams/:examId`.
                      { path: '/schools/:schoolId/exams/results', ...page(() => import('@/features/exams/results/pages/ResultsBoardPage'), 'ResultsBoardPage') },
                      { path: '/schools/:schoolId/exams/results/settings', ...page(() => import('@/features/exams/results/pages/ResultSettingsPage'), 'ResultSettingsPage') },
                      { path: '/schools/:schoolId/exams/results/remarks', ...page(() => import('@/features/exams/results/pages/ResultRemarksPage'), 'ResultRemarksPage') },
                      { path: '/schools/:schoolId/exams/results/tracker', ...page(() => import('@/features/exams/results/pages/ResultsTrackerPage'), 'ResultsTrackerPage') },
                      { path: '/schools/:schoolId/exams/results/tracker/:divisionId', ...page(() => import('@/features/exams/results/pages/ResultsTrackerPage'), 'ResultsTrackerPage') },
                      { path: '/schools/:schoolId/exams/results/rechecks', ...page(() => import('@/features/exams/results/pages/RechecksPage'), 'RechecksPage') },
                      { path: '/school/results', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ResultsRedirect') },
                      // Flow 14c-1: syllabus planner and editor, import, planned dates, date-change requests, settings
                      { path: '/schools/:schoolId/syllabus/planner', ...page(() => import('@/features/syllabus/pages/SyllabusPlannerPage'), 'SyllabusPlannerPage') },
                      { path: '/schools/:schoolId/syllabus/planner/:classId/:subjectId', ...page(() => import('@/features/syllabus/pages/SyllabusEditorPage'), 'SyllabusEditorPage') },
                      { path: '/schools/:schoolId/syllabus/import', ...page(() => import('@/features/syllabus/pages/SyllabusImportPage'), 'SyllabusImportPage') },
                      { path: '/schools/:schoolId/syllabus/dates', ...page(() => import('@/features/syllabus/pages/MyPlannedDatesPage'), 'MyPlannedDatesPage') },
                      { path: '/schools/:schoolId/syllabus/dates/:divisionId/:subjectId', ...page(() => import('@/features/syllabus/pages/PlannedDatesPage'), 'PlannedDatesPage') },
                      { path: '/schools/:schoolId/syllabus/requests', ...page(() => import('@/features/syllabus/pages/PlanRequestsPage'), 'PlanRequestsPage') },
                      { path: '/schools/:schoolId/syllabus/settings', ...page(() => import('@/features/syllabus/pages/SyllabusSettingsPage'), 'SyllabusSettingsPage') },
                      { path: '/school/syllabus/planner', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SyllabusPlannerRedirect') },
                      { path: '/school/syllabus/dates', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SyllabusDatesRedirect') },
                      // Flow 14c-2: my syllabus (ticks), progress by class and subject, division-subject detail, coverage report
                      { path: '/schools/:schoolId/syllabus/mine', ...page(() => import('@/features/syllabus/pages/MySyllabusPage'), 'MySyllabusPage') },
                      { path: '/schools/:schoolId/syllabus/progress', ...page(() => import('@/features/syllabus/pages/SyllabusProgressPage'), 'SyllabusProgressPage') },
                      { path: '/schools/:schoolId/syllabus/progress/:divisionId/:subjectId', ...page(() => import('@/features/syllabus/pages/ProgressDetailPage'), 'ProgressDetailPage') },
                      { path: '/schools/:schoolId/syllabus/report', ...page(() => import('@/features/syllabus/pages/CoverageReportPage'), 'CoverageReportPage') },
                      { path: '/school/syllabus', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SyllabusRedirect') },
                      { path: '/school/syllabus/mine', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MySyllabusRedirect') },
                      { path: '/school/syllabus/progress', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SyllabusProgressRedirect') },
                      // Flow 14c-3: my lesson plan (c11), lesson plan review (c12); the settings page (c13) is the 14c-1 route
                      { path: '/schools/:schoolId/syllabus/lesson-plan', ...page(() => import('@/features/syllabus/pages/LessonPlanPage'), 'LessonPlanPage') },
                      { path: '/schools/:schoolId/syllabus/lesson-plans', ...page(() => import('@/features/syllabus/pages/LessonPlanReviewPage'), 'LessonPlanReviewPage') },
                      { path: '/school/syllabus/lesson-plan', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LessonPlanRedirect') },
                      { path: '/school/syllabus/lesson-plans', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LessonPlanReviewRedirect') },
                      { path: '/school/syllabus/settings', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SyllabusSettingsRedirect') },
                      // Flow 14b-I: the Diary (homework list, post, detail and review, overview, rules)
                      { path: '/schools/:schoolId/diary', ...page(() => import('@/features/diary/pages/DiaryOverviewPage'), 'DiaryOverviewPage') },
                      { path: '/schools/:schoolId/diary/homework', ...page(() => import('@/features/diary/pages/HomeworkListPage'), 'HomeworkListPage') },
                      { path: '/schools/:schoolId/diary/homework/new', ...page(() => import('@/features/diary/pages/PostHomeworkPage'), 'PostHomeworkPage') },
                      { path: '/schools/:schoolId/diary/homework/:homeworkId/edit', ...page(() => import('@/features/diary/pages/PostHomeworkPage'), 'PostHomeworkPage') },
                      { path: '/schools/:schoolId/diary/homework/:homeworkId', ...page(() => import('@/features/diary/pages/HomeworkDetailPage'), 'HomeworkDetailPage') },
                      { path: '/schools/:schoolId/diary/rules', ...page(() => import('@/features/diary/pages/DiaryRulesPage'), 'DiaryRulesPage') },
                      // Flow 14b-II: notes to parents (list, write and edit, class lists, one note; the overview and Check tabs are `?tab=notes|check` of /diary)
                      { path: '/schools/:schoolId/diary/notes', ...page(() => import('@/features/diary/pages/NotesListPage'), 'NotesListPage') },
                      { path: '/schools/:schoolId/diary/notes/new', ...page(() => import('@/features/diary/pages/WriteNotePage'), 'WriteNotePage') },
                      { path: '/schools/:schoolId/diary/notes/class', ...page(() => import('@/features/diary/pages/ClassNotesPage'), 'ClassNotesPage') },
                      { path: '/schools/:schoolId/diary/notes/:noteId/edit', ...page(() => import('@/features/diary/pages/WriteNotePage'), 'WriteNotePage') },
                      { path: '/schools/:schoolId/diary/notes/:noteId', ...page(() => import('@/features/diary/pages/NoteDetailPage'), 'NoteDetailPage') },
                      // Flow 14b-III: the behaviour log (the Diary tab is `?tab=behaviour` of /diary)
                      { path: '/schools/:schoolId/diary/behaviour', ...page(() => import('@/features/diary/pages/BehaviourLogPage'), 'BehaviourLogPage') },
                      { path: '/school/notes', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'NotesRedirect') },
                      { path: '/school/diary', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'DiaryRedirect') },
                      { path: '/school/homework', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'HomeworkRedirect') },
                      // Flow 13d: staff attendance (my punch and month, today, shifts and settings, devices and import, months)
                      { path: '/schools/:schoolId/staff-attendance/me', ...page(() => import('@/features/staffAttendance/pages/MyAttendancePage'), 'MyAttendancePage') },
                      { path: '/schools/:schoolId/staff-attendance', ...page(() => import('@/features/staffAttendance/pages/StaffTodayPage'), 'StaffTodayPage') },
                      { path: '/schools/:schoolId/staff-attendance/shifts', ...page(() => import('@/features/staffAttendance/pages/ShiftsPage'), 'ShiftsPage') },
                      { path: '/schools/:schoolId/staff-attendance/devices', ...page(() => import('@/features/staffAttendance/pages/DevicesPage'), 'DevicesPage') },
                      { path: '/schools/:schoolId/staff-attendance/months', ...page(() => import('@/features/staffAttendance/pages/MonthsPage'), 'MonthsPage') },
                      { path: '/school/my-attendance', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MyAttendanceRedirect') },
                      { path: '/school/staff-attendance', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'StaffAttendanceRedirect') },
                      // Flow 13e: proxy and substitution (board, my proxies, rules, printable sheet, log and allowance)
                      { path: '/schools/:schoolId/substitutions', ...page(() => import('@/features/substitutions/pages/SubstitutionBoardPage'), 'SubstitutionBoardPage') },
                      { path: '/schools/:schoolId/substitutions/mine', ...page(() => import('@/features/substitutions/pages/MyProxiesPage'), 'MyProxiesPage') },
                      { path: '/schools/:schoolId/substitutions/rules', ...page(() => import('@/features/substitutions/pages/ProxyRulesPage'), 'ProxyRulesPage') },
                      { path: '/schools/:schoolId/substitutions/sheet', ...page(() => import('@/features/substitutions/pages/SubstitutionSheetPage'), 'SubstitutionSheetPage') },
                      { path: '/schools/:schoolId/substitutions/log', ...page(() => import('@/features/substitutions/pages/ProxyLogPage'), 'ProxyLogPage') },
                      { path: '/school/substitutions', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'SubstitutionsRedirect') },
                      { path: '/school/my-proxies', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MyProxiesRedirect') },
                      { path: '/school/substitutions/log', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ProxyLogRedirect') },
                      // Flow 13a: staff leave (my leave, calendar, policy, balances)
                      { path: '/schools/:schoolId/leave', ...page(() => import('@/features/leave/pages/MyLeavePage'), 'MyLeavePage') },
                      { path: '/schools/:schoolId/leave/calendar', ...page(() => import('@/features/leave/pages/LeaveCalendarPage'), 'LeaveCalendarPage') },
                      { path: '/schools/:schoolId/leave/policy', ...page(() => import('@/features/leave/pages/LeavePolicyPage'), 'LeavePolicyPage') },
                      { path: '/schools/:schoolId/leave/balances', ...page(() => import('@/features/leave/pages/LeaveBalancesPage'), 'LeaveBalancesPage') },
                      { path: '/school/leave', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LeaveRedirect') },
                      { path: '/school/leave-calendar', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LeaveCalendarRedirect') },
                      { path: '/school/leave-policy', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LeavePolicyRedirect') },
                      { path: '/school/leave-balances', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'LeaveBalancesRedirect') },
                      { path: '/schools/:schoolId/approvals/mine', ...page(() => import('@/features/approvals/pages/MyRequestsPage'), 'MyRequestsPage') },
                      { path: '/schools/:schoolId/fees/heads', ...page(() => import('@/features/fees/pages/FeeHeadsPage'), 'FeeHeadsPage') },
                      { path: '/schools/:schoolId/fees/structures', ...page(() => import('@/features/fees/pages/FeeStructuresPage'), 'FeeStructuresPage') },
                      { path: '/schools/:schoolId/fees/structures/new', ...page(() => import('@/features/fees/pages/StructureBuilderPage'), 'StructureBuilderPage') },
                      { path: '/schools/:schoolId/fees/structures/:structureId', ...page(() => import('@/features/fees/pages/StructureDetailPage'), 'StructureDetailPage') },
                      { path: '/schools/:schoolId/fees/structures/:structureId/edit', ...page(() => import('@/features/fees/pages/StructureBuilderPage'), 'StructureBuilderPage') },
                      { path: '/schools/:schoolId/fees/structures/:structureId/revision', ...page(() => import('@/features/fees/pages/RevisionPage'), 'RevisionPage') },
                      { path: '/schools/:schoolId/fees/concessions', ...page(() => import('@/features/fees/pages/ConcessionsPage'), 'ConcessionsPage') },
                      { path: '/schools/:schoolId/fees/opening-dues', ...page(() => import('@/features/fees/pages/OpeningDuesPage'), 'OpeningDuesPage') },
                      { path: '/schools/:schoolId/fees/services', ...page(() => import('@/features/fees/pages/ServicesPage'), 'ServicesPage') },
                      // Flow 12a: collection, counter, receipts, cheques, day close
                      { path: '/schools/:schoolId/fees/collection', ...page(() => import('@/features/fees/pages/CollectionPage'), 'CollectionPage') },
                      { path: '/schools/:schoolId/fees/collect', ...page(() => import('@/features/fees/pages/CollectPage'), 'CollectPage') },
                      { path: '/schools/:schoolId/fees/receipts', ...page(() => import('@/features/fees/pages/ReceiptsPage'), 'ReceiptsPage') },
                      { path: '/schools/:schoolId/fees/receipts/:receiptId', ...page(() => import('@/features/fees/pages/ReceiptPage'), 'ReceiptPage') },
                      { path: '/schools/:schoolId/fees/cheques', ...page(() => import('@/features/fees/pages/ChequesPage'), 'ChequesPage') },
                      { path: '/schools/:schoolId/fees/day-close', ...page(() => import('@/features/fees/pages/DayClosePage'), 'DayClosePage') },
                      // Flow 12c: online payments (orders, settlements, webhook log, settings)
                      { path: '/schools/:schoolId/fees/online-payments', ...page(() => import('@/features/fees/pages/OnlinePaymentsPage'), 'OnlinePaymentsPage') },
                      { path: '/school/online-payments', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'OnlinePaymentsRedirect') },
                      // Flow 12b: defaulters, demand notice, late fine and reminder settings, reminders log
                      { path: '/schools/:schoolId/fees/defaulters', ...page(() => import('@/features/fees/pages/DefaultersPage'), 'DefaultersPage') },
                      { path: '/schools/:schoolId/fees/defaulters/notice', ...page(() => import('@/features/fees/pages/DemandNoticePage'), 'DemandNoticePage') },
                      { path: '/schools/:schoolId/fees/fine-reminders', ...page(() => import('@/features/fees/pages/FineRemindersPage'), 'FineRemindersPage') },
                      { path: '/schools/:schoolId/fees/reminders', ...page(() => import('@/features/fees/pages/RemindersLogPage'), 'RemindersLogPage') },
                      { path: '/school/defaulters', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'DefaultersRedirect') },
                      { path: '/school/reminders', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'RemindersRedirect') },
                      { path: '/school/fine-reminders', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'FineRemindersRedirect') },
                      { path: '/school/collection', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'CollectionRedirect') },
                      { path: '/school/collect', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'CollectRedirect') },
                      { path: '/school/receipts', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ReceiptsRedirect') },
                      { path: '/school/cheques', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ChequesRedirect') },
                      { path: '/school/day-close', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'DayCloseRedirect') },
                      { path: '/school/approvals', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ApprovalsRedirect') },
                      { path: '/school/my-requests', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'MyRequestsRedirect') },
                      { path: '/school/fee-structures', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'FeeStructuresRedirect') },
                      { path: '/school/fee-heads', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'FeeHeadsRedirect') },
                      { path: '/school/concessions', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ConcessionsRedirect') },
                      { path: '/school/opening-dues', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'OpeningDuesRedirect') },
                      { path: '/school/services', ...page(() => import('@/features/schools/pages/ActiveSchoolRedirect'), 'ServicesRedirect') },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },

      // Platform console
      {
        element: <RequireConsole />,
        children: [{ element: <AppShell />, children: [{ path: '/console', ...page(() => import('@/features/console/ConsoleHomePage'), 'ConsoleHomePage') }] }],
      },

      { path: '*', element: <NotFoundRoute /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}
