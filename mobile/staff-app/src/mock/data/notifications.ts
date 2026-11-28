import { daysFromNow } from '@/mock/data/dates';
import type { AppNotification } from '@/redux/api/notifications/types';
import type { StaffRole } from '@/redux/api/auth/types';

export const buildNotifications = (): Record<StaffRole, AppNotification[]> => ({
  teacher: [
    { id: 'tn_chat', title: 'New message from Komal Shah', body: 'Diya has fever, she will be absent today.', at: daysFromNow(0, 7, 10), read: false, icon: 'chatbubble-outline', tone: 'info', target: 'ParentChat' },
    { id: 'tn_att', title: 'Mark attendance for 5-A', body: 'Period 1 attendance is due by 9:15 am.', at: daysFromNow(0, 8, 30), read: false, icon: 'people-outline', tone: 'danger', target: 'Attendance' },
    { id: 'tn_hw', title: '21 students submitted homework', body: 'Class 5-A · Write 10 sentences about your family.', at: daysFromNow(0, 8, 45), read: true, icon: 'create-outline', tone: 'success', target: 'Homework' },
    { id: 'tn_meeting', title: 'Staff meeting on Saturday', body: 'Conference room at 2:45 pm.', at: daysFromNow(0, 8, 0), read: true, icon: 'megaphone-outline', tone: 'purple', target: 'Notices' },
  ],
  principal: [
    { id: 'pn_appr', title: '18 approvals waiting', body: '6 leave, 4 fee concessions, 3 marks changes and 5 others.', at: daysFromNow(0, 8, 5), read: false, icon: 'checkmark-done-outline', tone: 'warning', target: 'Approvals' },
    { id: 'pn_att', title: '3 classes have not marked attendance', body: '5-A, 7-B and 9-C. Period 1 ended at 9:15 am.', at: daysFromNow(0, 9, 20), read: false, icon: 'people-outline', tone: 'danger', target: 'StudentAttendance' },
    { id: 'pn_coll', title: 'Yesterday’s collection: ₹ 1,86,200', body: '36 receipts. Cash handed over at 1:42 pm.', at: daysFromNow(-1, 18, 0), read: true, icon: 'cash-outline', tone: 'success', target: 'Collection' },
  ],
  cashier: [
    { id: 'cn_hand', title: 'Hand over cash by 5:00 pm', body: 'Cash in hand ₹ 38,200 from 9 receipts.', at: daysFromNow(0, 12, 0), read: false, icon: 'wallet-outline', tone: 'warning', target: 'Collection' },
    { id: 'cn_online', title: 'Online payment received', body: '₹ 18,400 from Anand Nair for Kavya Nair (5-A).', at: daysFromNow(0, 10, 12), read: true, icon: 'card-outline', tone: 'success', target: 'Receipts' },
  ],
  driver: [
    { id: 'dn_trip', title: 'Afternoon trip at 2:40 pm', body: 'Route 3 · 14 stops · 34 students.', at: daysFromNow(0, 12, 30), read: false, icon: 'bus-outline', tone: 'info', target: 'Trip' },
    { id: 'dn_route', title: 'Route 3 timing change', body: 'Start at 6:55 am from Monday.', at: daysFromNow(-4, 16, 30), read: false, icon: 'megaphone-outline', tone: 'purple', target: 'Notices' },
    { id: 'dn_leave', title: 'Leave request sent', body: '2 to 3 December is waiting for the Principal.', at: daysFromNow(-2, 9, 6), read: true, icon: 'calendar-outline', tone: 'warning', target: 'Leave' },
  ],
});
