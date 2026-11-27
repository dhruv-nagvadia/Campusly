import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useGetPublicApplicationQuery, usePayPublicOfferMutation } from '@/api/endpoints/admissions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, KeyValueList } from '@/components/ui';
import { formatDate, formatINR } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { PublicShell } from './PublicShell';
import styles from '../admissions.module.css';

/** Flow 10, screen 20: a parent reads the admission offer and pays the admission fee to keep the seat. No sign in; the link is the key. */
export function PublicOfferPage() {
  const { token = '' } = useParams();
  useDocumentTitle('Admission offer');
  const { data, isLoading, error, refetch } = useGetPublicApplicationQuery(token);
  const [pay, { isLoading: paying }] = usePayPublicOfferMutation();
  const [failed, setFailed] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ reference: string; amount: number } | null>(null);

  const invalid = error ? errorCode(error) === 'LINK_INVALID' : false;
  const offer = data?.offer ?? null;
  const expired = !!offer?.expired;
  const paid = offer?.paid ?? null;

  const onPay = async () => {
    setFailed(null);
    try {
      setReceipt(await pay(token).unwrap());
    } catch (e) {
      const code = errorCode(e);
      if (code === 'PAYMENT_FAILED' || code === 'NETWORK_ERROR') {
        setFailed(offer ? `Payment failed. Your seat is held until ${formatDate(offer.validUntil)}. Try again.` : 'Payment failed. Try again.');
      } else setFailed(errorMessage(e));
    }
  };

  return (
    <PublicShell school={data?.schoolName} title="Admission offer" subtitle={data ? `${data.childName} · ${data.classLabel} · ${data.yearName}` : undefined}>
      <QueryState loading={isLoading} error={invalid ? null : error} retry={() => void refetch()} lines={6}>
        {invalid && <Alert tone="danger">This link is not valid. Ask the school for a new link.</Alert>}
        {data && !offer && (
          <>
            <Alert tone="info">{data.statusText || 'There is no offer for this application yet.'}</Alert>
            <ButtonLink to={`/admission/documents/${token}`} variant="secondary" fullWidth>
              Upload papers
            </ButtonLink>
          </>
        )}
        {data && offer && (
          <>
            {data.stage === 'admitted' ? (
              <Alert tone="success" title="Admission is confirmed. Welcome!">
                <span className={styles.inline}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  The school will share the next steps with you.
                </span>
              </Alert>
            ) : expired ? (
              <Alert tone="warning">This offer has expired. Contact the school.</Alert>
            ) : paid ? (
              <Alert tone="success" title="Seat held. The school will confirm the admission.">
                <span className={styles.inline}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  Payment of {formatINR(receipt?.amount ?? offer.amount)} received. Reference {receipt?.reference ?? paid.reference}.
                </span>
              </Alert>
            ) : null}

            <div className={styles.stackTight}>
              <span className={styles.small}>{offer.free || paid ? 'Admission fee' : 'Amount to pay'}</span>
              <span className={styles.amount}>{offer.free ? 'No fee' : formatINR(offer.amount)}</span>
            </div>

            <KeyValueList
              items={[
                { label: 'Child', value: data.childName },
                { label: 'Class', value: `${data.classLabel} (${data.yearName})` },
                { label: 'Valid until', value: `${formatDate(offer.validUntil)}` },
                {
                  label: 'Days left',
                  value: expired ? <Badge tone="neutral">Expired</Badge> : offer.status === 'accepted' ? '-' : <Badge tone={offer.daysLeft <= 2 ? 'warning' : 'info'}>{`${Math.max(offer.daysLeft, 0)} ${offer.daysLeft === 1 ? 'day' : 'days'}`}</Badge>,
                },
              ]}
            />
            <p className={styles.small}>The seat is held until the date above. After that it is offered to the next child.</p>

            {failed && <Alert tone="danger">{failed}</Alert>}

            {(data.stage === 'offer_sent' || expired) && !paid && !offer.free && (
              <Button size="lg" fullWidth loading={paying} disabled={expired} onClick={() => void onPay()}>
                {expired ? 'Pay now' : `Pay Rs ${offer.amount.toLocaleString('en-IN')} to confirm the seat`}
              </Button>
            )}
            {data.stage === 'offer_sent' && !expired && offer.free && !paid && <Alert tone="info">No fee is due. The school will confirm the admission.</Alert>}
            {expired && <p className={styles.small}>Pay now is off because the offer has ended.</p>}

            <ButtonLink to={`/admission/documents/${token}`} variant="secondary" fullWidth>
              Upload papers
            </ButtonLink>
          </>
        )}
      </QueryState>
    </PublicShell>
  );
}
