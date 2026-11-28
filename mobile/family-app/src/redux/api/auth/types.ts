export type FamilyRole = 'parent' | 'student';

export interface SessionUser {
  id: string;
  name: string;
  initials: string;
  role: FamilyRole;
  roleLabel: string;
  schoolName: string;
  /** Student profiles: class and roll, for example "Class 5-A · Roll 12". */
  detail?: string;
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

/** One mobile can open more than one profile (a parent and a student on the same number). */
export interface VerifyOtpResponse {
  profiles: SessionUser[];
}

export interface SelectProfileBody {
  profileId: string;
}

export interface SessionResponse {
  token: string;
  user: SessionUser;
}
