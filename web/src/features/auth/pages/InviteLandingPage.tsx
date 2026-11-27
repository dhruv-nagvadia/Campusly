import { LinkIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useGetInviteQuery, useStartInviteMutation } from '@/api/endpoints/auth';
import type { InviteDto } from '@/api/dto/auth';
import { errorMessage } from '@/api/dto/common';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, EmptyState, Skeleton, TextField } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import pages from './pages.module.css';

const BAD_STATE: Record<Exclude<InviteDto['status'], 'valid'>, (i: InviteDto) => { title: string; text: string }> = {
  expired: (i) => ({ title: 'This invite has expired', text: `This invite has expired. Ask ${i.invitedBy} to send a new one.` }),
  revoked: (i) => ({ title: 'This invite was cancelled', text: `${i.invitedBy} cancelled this invite. Ask them to send a new one.` }),
  accepted: () => ({ title: 'This invite was already used', text: 'You already joined with this invite. Sign in to continue.' }),
};

/** Flow 1, screen 10: Invite landing. The mobile number comes from the invite and cannot be changed. */
export function InviteLandingPage() {
  useDocumentTitle('Accept invite');
  const navigate = useNavigate();
  const { token = '' } = useParams();
  const { data: invite, isLoading, isError } = useGetInviteQuery(token);
  const [start, { isLoading: starting }] = useStartInviteMutation();
  const [error, setError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <AuthLayout>
        <Skeleton lines={4} />
      </AuthLayout>
    );
  }

  if (isError || !invite) {
    return (
      <AuthLayout>
        <EmptyState icon={LinkIcon} tone="warning" title="This invite link is not valid" actions={<Link to="/sign-in">Go to sign in</Link>}>
          Check the link in your message, or ask the person who invited you to send it again.
        </EmptyState>
      </AuthLayout>
    );
  }

  if (invite.status !== 'valid') {
    const copy = BAD_STATE[invite.status](invite);
    return (
      <AuthLayout>
        <EmptyState icon={LinkIcon} tone="warning" title={copy.title} actions={<Link to="/sign-in">Go to sign in</Link>}>
          {copy.text}
        </EmptyState>
      </AuthLayout>
    );
  }

  const where = invite.schoolName ? `${invite.schoolName}, ${invite.organizationName}` : invite.organizationName;

  const onContinue = async () => {
    setError(null);
    try {
      await start({ token: invite.token, mobile: invite.maskedMobile }).unwrap();
      navigate('/sign-in/otp');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <AuthLayout>
      <AuthCard title="You are invited" subtitle={`${invite.invitedBy} invited you to ${where} as ${invite.roleLabel}.`}>
        <div className={pages.stack}>
          {error && <Alert tone="danger">{error}</Alert>}
          <TextField label="Mobile number" value={invite.maskedMobile} readOnly disabled helper="This invite works only for this number." />
          <p className={pages.muted}>Valid until {formatDate(invite.validUntil)}</p>
          <Button size="lg" fullWidth loading={starting} onClick={onContinue}>
            Continue to OTP
          </Button>
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
