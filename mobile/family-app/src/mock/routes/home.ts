import { dayStatus } from '@/mock/data/attendance';
import { DATE_SHEET, EVENTS } from '@/mock/data/calendar';
import { STUDENT } from '@/mock/data/people';
import { db } from '@/mock/db';
import { homework } from '@/mock/routes/diary';
import { feesSummary } from '@/mock/routes/fees';
import { busLive, yearAttendance } from '@/mock/routes/school';
import { nowIso, requireProfile } from '@/mock/session';
import type { MockHandler } from '@/mock/types';
import type { HomeSummary } from '@/redux/api/home/types';
import type { StudentHome } from '@/redux/api/student/types';
import { formatTime } from '@/utils/formatDate';

const todayStatus = () => {
  const { status } = dayStatus(new Date(), new Date());
  if (status === 'weekend' || status === 'holiday') return { label: 'No school today', tone: 'neutral' as const, icon: 'moon-outline' as const };
  if (status === 'absent') return { label: 'Absent today', tone: 'danger' as const, icon: 'close-circle-outline' as const };
  return { label: 'Present today', tone: 'success' as const, icon: 'checkmark-circle-outline' as const };
};

export const homeRoutes: Record<string, MockHandler> = {
  'GET /home': (): HomeSummary => {
    const profile = requireProfile('parent');
    const fees = feesSummary();
    const firstDue = db.instalments.find((item) => item.status === 'due' || item.status === 'overdue');
    const pending = homework().filter((item) => !item.done);
    const unreadCirculars = db.circulars.filter((item) => !item.read).length;
    const replyNeeded = db.circulars.filter((item) => item.question && !item.question.answer).length;
    const latest = db.results[0];
    const attendance = yearAttendance();
    const bus = busLive();
    const now = nowIso();
    return {
      greetingName: profile.name.split(' ')[0],
      initials: profile.initials,
      schoolName: profile.schoolName,
      unreadCount: db.notifications.filter((n) => !n.read).length,
      child: { id: STUDENT.id, name: STUDENT.name, initials: STUDENT.initials, detail: `${STUDENT.classLabel} · Roll ${STUDENT.roll}`, status: todayStatus() },
      feesDue: firstDue && fees.totalDue > 0 ? { amount: fees.totalDue, title: firstDue.title, dueDate: firstDue.dueDate } : null,
      bus: { etaMinutes: bus.etaMinutes, statusLabel: 'On the way', stopName: bus.stops.find((s) => s.isMyStop)?.name ?? '', live: true },
      pickup: db.pickup.status === 'pending' ? { id: db.pickup.id, personName: db.pickup.personName, relation: db.pickup.relation, time: formatTime(db.pickup.pickupAt) } : null,
      cards: [
        { id: 'attendance', title: 'Attendance', value: `${attendance.percent}%`, detail: `This year · ${attendance.absent} absent`, tone: 'success', icon: 'calendar-outline', target: 'Attendance' },
        { id: 'homework', title: 'Homework', value: pending.length > 0 ? `${pending.length} due` : 'All done', detail: pending.length > 0 ? [...new Set(pending.map((h) => h.subject))].slice(0, 3).join(', ') : 'Nothing pending', tone: 'info', icon: 'book-outline', target: 'Diary' },
        { id: 'messages', title: 'Circulars', value: unreadCirculars > 0 ? `${unreadCirculars} new` : 'All read', detail: replyNeeded > 0 ? `${replyNeeded} need your reply` : 'No replies pending', tone: 'purple', icon: 'megaphone-outline', target: 'Messages' },
        { id: 'results', title: 'Results', value: `${latest.percent}%`, detail: `${latest.title} · ${latest.grade}`, tone: 'warning', icon: 'ribbon-outline', target: 'Results' },
      ],
      upcoming: EVENTS.filter((event) => event.startsAt >= now).slice(0, 3).map(({ id, title, startsAt }) => ({ id, title, startsAt })),
    };
  },
  'GET /student/home': (): StudentHome => {
    const profile = requireProfile('student');
    const now = nowIso();
    return {
      greetingName: profile.name.split(' ')[0],
      initials: profile.initials,
      classLabel: `${STUDENT.classLabel} · Roll ${STUDENT.roll}`,
      schoolName: profile.schoolName,
      examName: 'Unit Test 2',
      nextExam: DATE_SHEET.find((entry) => entry.startsAt >= now) ?? null,
      dateSheet: DATE_SHEET,
      homeworkDue: homework().filter((item) => !item.done).length,
      attendancePercent: yearAttendance().percent,
      notices: [...db.circulars]
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
        .slice(0, 4)
        .map(({ id, title, sentAt, category }) => ({ id, title, sentAt, category })),
    };
  },
};
