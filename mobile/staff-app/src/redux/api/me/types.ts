export type DayStatus = 'present' | 'late' | 'leave' | 'absent' | 'holiday';

export interface PunchDay {
  date: string;
  inAt: string | null;
  outAt: string | null;
  status: DayStatus;
}

export interface MyAttendance {
  today: PunchDay;
  shiftLabel: string;
  insideCampus: boolean;
  locationLabel: string;
  monthLabel: string;
  month: { present: number; late: number; leave: number; absent: number };
  recent: PunchDay[];
}

export type LeaveType = 'casual' | 'sick' | 'earned';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveBalance {
  type: LeaveType;
  label: string;
  left: number;
  total: number;
}

export interface LeaveRequest {
  id: string;
  type: LeaveType;
  from: string;
  to: string;
  days: number;
  halfDay: boolean;
  reason: string;
  status: LeaveStatus;
  appliedAt: string;
  decidedBy: string | null;
  remark: string | null;
}

export interface LeaveOverview {
  balance: LeaveBalance[];
  requests: LeaveRequest[];
}

export interface ApplyLeaveBody {
  type: LeaveType;
  from: string;
  to: string;
  halfDay: boolean;
  reason: string;
}

export interface PunchResponse {
  action: 'in' | 'out';
  at: string;
}
