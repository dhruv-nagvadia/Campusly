import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { GatewayOutcomeInput } from '@/api/dto/online';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useGatewayOutcomeMutation, useGetGatewayOrderQuery } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, KeyValueList, Spinner } from '@/components/ui';
import { BANKS, OUTCOME_LABELS, type GatewayOutcome } from '@/domain/onlinePay';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { PublicShell } from '../../admissions/public/PublicShell';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import { GatewayFields } from '../parts/parent/GatewayFields';
import { TestOptions } from '../parts/parent/TestOptions';
import styles from '../parts/parent/parent.module.css';

const INVALID = 'This payment link is not valid.';
const BACK_MS = 1500;

/** Outcomes that need what the parent typed (the UPI id or the bank). */
const needsDetails = (o: GatewayOutcome): boolean => o !== 'failed' && o !== 'close';

/**
 * Flow 12c, screen 17 (gateway): the public test payment page. Anyone with the link can open it, like a real hosted gateway page.
 * No money moves; the buttons choose what the simulated bank does, then the parent goes back to the order page.
 */
export function GatewayPage() {
  const { token = '' } = useParams();
  useDocumentTitle('Test gateway');
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useGetGatewayOrderQuery(token);
  const [send] = useGatewayOutcomeMutation();
  const [upi, setUpi] = useState('');
  const [bank, setBank] = useState<string>(BANKS[0]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<GatewayOutcome | null>(null);
  const [returnPath, setReturnPath] = useState<string | null>(null);
  const [badLink, setBadLink] = useState(false);

  // After an outcome the page waits a moment, then goes back to the order page.
  useEffect(() => {
    if (!returnPath) return;
    const t = setTimeout(() => navigate(returnPath), BACK_MS);
    return () => clearTimeout(t);
  }, [returnPath, navigate]);

  const invalid = badLink || (!!error && errorCode(error) === 'LINK_INVALID');

  const run = async (outcome: GatewayOutcome) => {
    if (!data) return;
    setProblem(null);
    setErrors({});
    setBusy(outcome);
    const body: GatewayOutcomeInput = {
      outcome,
      ...(needsDetails(outcome) && data.method === 'UPI' ? { upi: upi.trim() } : {}),
      ...(needsDetails(outcome) && data.method === 'Net banking' ? { bank } : {}),
    };
    try {
      const res = await send({ token, body }).unwrap();
      setReturnPath(res.returnPath);
    } catch (e) {
      const code = errorCode(e);
      const fields = serverFields(e);
      if (code === 'LINK_INVALID') setBadLink(true);
      else if (fields) {
        setErrors(fields);
        focusFirstError();
      } else {
        setProblem(errorMessage(e));
        if (code === 'ORDER_CLOSED') void refetch();
      }
    } finally {
      setBusy(null);
    }
  };

  const disabled = busy !== null || returnPath !== null;

  return (
    <PublicShell school={invalid ? undefined : data?.school} title="Test gateway">
      <QueryState loading={isLoading} error={invalid ? null : error} retry={() => void refetch()} lines={6}>
        {invalid && <Alert tone="danger">{INVALID}</Alert>}
        {!invalid && data && (
          <>
            <Alert tone="danger">This is a test page. No money moves.</Alert>
            <div className={styles.stackTight}>
              <span className={styles.small}>Amount to pay</span>
              <span className={styles.gatewayAmount}>{formatPaise(data.amount)}</span>
            </div>
            <KeyValueList
              items={[
                { label: 'Merchant', value: data.school },
                { label: 'Order number', value: data.orderNo },
                { label: 'Method', value: data.method },
              ]}
            />

            {!data.open ? (
              <>
                <Alert tone="info">{data.message ?? 'This payment is already finished.'}</Alert>
                <ButtonLink to={data.returnPath} variant="secondary" fullWidth>
                  Back to the school
                </ButtonLink>
              </>
            ) : returnPath ? (
              <div className={styles.stackTight} role="status">
                <span className={styles.inline}>
                  <Spinner />
                  <strong>Taking you back to the school...</strong>
                </span>
                <Link to={returnPath}>Go back now</Link>
              </div>
            ) : (
              <>
                <GatewayFields method={data.method} upi={upi} bank={bank} upiError={errors.upi} bankError={errors.bank} disabled={disabled} onUpi={setUpi} onBank={setBank} />
                {problem && <Alert tone="danger">{problem}</Alert>}
                <div className={styles.gatewayButtons}>
                  <Button size="lg" fullWidth loading={busy === 'paid'} disabled={disabled} onClick={() => void run('paid')}>
                    {OUTCOME_LABELS.paid}
                  </Button>
                  <Button variant="dangerSoft" size="lg" fullWidth loading={busy === 'failed'} disabled={disabled} onClick={() => void run('failed')}>
                    {OUTCOME_LABELS.failed}
                  </Button>
                  <Button variant="ghost" size="lg" fullWidth loading={busy === 'close'} disabled={disabled} onClick={() => void run('close')}>
                    {OUTCOME_LABELS.close}
                  </Button>
                </div>
                <TestOptions busy={busy} disabled={disabled} onRun={(o) => void run(o)} />
              </>
            )}
          </>
        )}
      </QueryState>
    </PublicShell>
  );
}
