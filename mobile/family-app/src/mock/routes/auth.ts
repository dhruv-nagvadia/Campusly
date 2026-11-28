import { DEMO_OTP } from '@/mock/data/accounts';
import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import type { MockHandler } from '@/mock/types';
import type {
  RequestOtpBody,
  RequestOtpResponse,
  SelectProfileBody,
  SessionResponse,
  VerifyOtpBody,
  VerifyOtpResponse,
} from '@/redux/api/auth/types';
import { maskMobile } from '@/utils/formatMobile';

const NOT_REGISTERED = 'This mobile number is not registered with your school.';

export const authRoutes: Record<string, MockHandler> = {
  'POST /auth/otp': (body): RequestOtpResponse => {
    const { mobile } = body as RequestOtpBody;
    if (!db.findAccount(mobile)) throw new MockHttpError(404, NOT_REGISTERED);
    return { maskedMobile: maskMobile(mobile), demoCode: DEMO_OTP };
  },
  'POST /auth/verify': (body): VerifyOtpResponse => {
    const { mobile, code } = body as VerifyOtpBody;
    const account = db.findAccount(mobile);
    if (!account) throw new MockHttpError(404, NOT_REGISTERED);
    if (code !== DEMO_OTP) throw new MockHttpError(422, 'That code is not right. Check the SMS and try again.');
    db.verify(mobile);
    return { profiles: account.profiles };
  },
  'POST /auth/profile': (body): SessionResponse => {
    const { profileId } = body as SelectProfileBody;
    const user = db.chooseProfile(profileId);
    if (!user) throw new MockHttpError(401, 'Please sign in again.');
    return { token: `demo-token-${user.id}`, user };
  },
  'POST /auth/logout': () => {
    db.signOut();
    return { ok: true };
  },
};
