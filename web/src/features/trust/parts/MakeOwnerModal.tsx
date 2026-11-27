import { useEffect, useRef, useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { MakeOwnerChallenge, MemberDto } from '@/api/dto/trust';
import { useResendMakeOwnerCodeMutation, useStartMakeOwnerMutation, useVerifyMakeOwnerMutation } from '@/api/endpoints/trust';
import { Alert, Button, Modal, OtpField, useToast } from '@/components/ui';
import { formatCountdown } from '@/lib/format';
import { useCountdown } from '@/lib/hooks';
import styles from '../trust.module.css';

interface MakeOwnerModalProps {
  member: MemberDto;
  onClose: () => void;
}

/** Flow 3, screen 10: Make owner. Asks for a code sent to the Owner who is making the change. */
export function MakeOwnerModal({ member, onClose }: MakeOwnerModalProps) {
  const toast = useToast();
  const [start, { isLoading: starting }] = useStartMakeOwnerMutation();
  const [resend, { isLoading: resending }] = useResendMakeOwnerCodeMutation();
  const [verify, { isLoading: verifying }] = useVerifyMakeOwnerMutation();
  const [challenge, setChallenge] = useState<MakeOwnerChallenge | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<{ message: string; cells: boolean; blocked?: boolean } | null>(null);
  const wait = useCountdown(challenge ? startedAt + challenge.resendAfterSec * 1000 : null);
  const busy = starting || verifying;

  // The code goes out as soon as the dialog opens. The ref keeps React's double effect from sending two.
  const sent = useRef(false);
  const memberId = member.id;
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    start(memberId)
      .unwrap()
      .then((c) => {
        setChallenge(c);
        setStartedAt(Date.now());
      })
      .catch((e: unknown) => setError({ message: errorMessage(e), cells: false }));
  }, [memberId, start]);

  const onResend = async () => {
    if (!challenge) return;
    setError(null);
    try {
      setChallenge(await resend({ challengeId: challenge.challengeId }).unwrap());
      setStartedAt(Date.now());
      setOtp('');
      toast('A new code was sent');
    } catch (e) {
      setError({ message: errorMessage(e), cells: false });
    }
  };

  const onVerify = async (code: string) => {
    if (!challenge || code.length !== 6 || verifying) return;
    setError(null);
    try {
      await verify({ challengeId: challenge.challengeId, otp: code }).unwrap();
      toast(`${member.name} is now an Owner`);
      onClose();
    } catch (e) {
      const c = errorCode(e);
      setOtp('');
      setError({ message: errorMessage(e), cells: c === 'OTP_INVALID', blocked: c === 'OTP_BLOCKED' });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      title={`Make ${member.name} an Owner`}
      description="Owners control billing and ownership, and can archive schools. You stay an Owner unless you change your own level afterwards."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void onVerify(otp)} loading={verifying} disabled={!challenge || otp.length !== 6 || error?.blocked}>
            Confirm with OTP
          </Button>
        </>
      }
    >
      <div className={styles.page}>
        {error && <Alert tone="danger">{error.message}</Alert>}
        {starting && <p className={styles.muted}>Sending the code...</p>}
        {challenge && (
          <>
            <p>OTP sent to {challenge.maskedMobile}</p>
            <OtpField value={otp} onChange={setOtp} onComplete={(v) => void onVerify(v)} error={error?.cells} disabled={verifying || error?.blocked} autoFocus />
            {wait > 0 ? (
              <p className={styles.muted}>Resend code in {formatCountdown(wait)}</p>
            ) : (
              <div>
                <Button variant="ghost" onClick={() => void onResend()} loading={resending} disabled={error?.blocked}>
                  Resend code
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
