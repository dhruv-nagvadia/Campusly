import { Navigate, useNavigate } from 'react-router-dom';
import { useResendSignupOtpMutation, useVerifySignupOtpMutation } from '@/api/endpoints/onboarding';
import { useAppSelector } from '@/app/hooks';
import { entryPath } from '../onboardingSlice';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { useDocumentTitle } from '@/lib/hooks';
import { OtpEntryCard } from '@/features/auth/OtpEntryCard';

/** Flow 2, screen 1b: the sign-in code screen reused to verify the number. A saved draft leads to screen 2. */
export function EnterSignupOtpPage() {
  useDocumentTitle('Enter code');
  const navigate = useNavigate();
  const challenge = useAppSelector((s) => s.authFlow.challenge);
  const onboarding = useAppSelector((s) => s.onboarding);
  const [verify] = useVerifySignupOtpMutation();
  const [resend] = useResendSignupOtpMutation();

  // Once the number is verified the challenge is cleared and this page hands over to the next step.
  if (!challenge || challenge.purpose !== 'signup') return <Navigate to={entryPath(onboarding)} replace />;

  return (
    <AuthLayout>
      <OtpEntryCard
        maskedMobile={challenge.maskedMobile}
        startedAt={challenge.startedAt}
        resendAfterSec={challenge.resendAfterSec}
        changeNumberTo="/start"
        verify={async (code) => {
          await verify({ challengeId: challenge.challengeId, otp: code }).unwrap();
        }}
        resend={() => resend({ challengeId: challenge.challengeId }).unwrap()}
        onBlocked={(sec) => navigate(`/account-locked?type=otp&retry=${sec}`, { replace: true })}
      />
    </AuthLayout>
  );
}
