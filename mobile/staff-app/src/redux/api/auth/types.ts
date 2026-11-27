export type StaffRole = 'principal' | 'teacher' | 'cashier' | 'driver';

export interface SessionUser {
  id: string;
  name: string;
  initials: string;
  role: StaffRole;
  roleLabel: string;
  schoolName: string;
}

export interface RequestOtpBody {
  mobile: string;
}

export interface RequestOtpResponse {
  maskedMobile: string;
  /** Demo only: the mock backend returns the code that a real SMS would carry. */
  demoCode: string;
}

export interface VerifyOtpBody {
  mobile: string;
  code: string;
}

export interface VerifyOtpResponse {
  token: string;
  user: SessionUser;
}
