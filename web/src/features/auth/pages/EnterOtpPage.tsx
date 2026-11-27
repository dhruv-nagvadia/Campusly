import { Navigate, useNavigate } from 'react-router-dom';
import { useResendOtpMutation, useVerifyOtpMutation } from '@/api/endpoints/auth';
import { useAppSelector } from '@/app/hooks';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { useDocumentTitle } from '@/lib/hooks';
import { OtpEntryCard } from '../OtpEntryCard';
import { nextAuthPath } from '../nextStep';

/** Flow 1, screen 2: Enter OTP. Auto-submits when six digits are in; resend unlocks after 30 s. */
export function EnterOtpPage() {
  useDocumentTitle('Enter code');
  const navigate = useNavigate();
  const challenge = useAppSelector((s) => s.authFlow.challenge);
  const [verify] = useVerifyOtpMutation();
  const [resend] = useResendOtpMutation();

  if (!challenge || (challenge.purpose ?? 'signin') !== 'signin') return <Navigate to="/sign-in" replace />;

  return (
    <AuthLayout>
      <OtpEntryCard
        maskedMobile={challenge.maskedMobile}
        startedAt={challenge.startedAt}
        resendAfterSec={challenge.resendAfterSec}
        changeNumberTo="/sign-in"
        verify={async (code) => {
          const res = await verify({ challengeId: challenge.challengeId, otp: code }).unwrap();
          navigate(nextAuthPath(res.session), { replace: true });
        }}
        resend={() => resend({ challengeId: challenge.challengeId }).unwrap()}
        onBlocked={(sec) => navigate(`/account-locked?type=otp&retry=${sec}`, { replace: true })}
      />
    </AuthLayout>
  );
}
