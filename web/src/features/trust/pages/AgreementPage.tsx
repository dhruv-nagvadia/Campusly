import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useAcceptAgreementMutation, useGetAgreementQuery } from '@/api/endpoints/trust';
import { Alert, Button, Card, Checkbox, PageHeader, useToast } from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { ReadOnlyBanner } from '../parts/ReadOnlyBanner';
import { useTrust } from '../useTrust';
import styles from '../trust.module.css';

/** Flow 3, screen 6: Data processing agreement. Read by everyone, accepted online by an Owner. */
export function AgreementPage() {
  useDocumentTitle('Data processing agreement');
  const toast = useToast();
  const { trustName, caps } = useTrust();
  const { data, isLoading, error, refetch } = useGetAgreementQuery();
  const [accept, { isLoading: accepting }] = useAcceptAgreementMutation();
  const [read, setRead] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const onAccept = async () => {
    setProblem(null);
    try {
      await accept({ confirm: read }).unwrap();
      toast('Agreement accepted.');
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader title="Data processing agreement" subtitle="The law needs a contract between your Trust and us." />
      <ReadOnlyBanner />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()}>
        {data && (
          <>
            {data.accepted && data.acceptedAt && (
              <Alert tone="success" title="Agreement accepted.">
                Accepted by {data.acceptedBy} on {formatDateTime(data.acceptedAt)}. Version {data.version}.
              </Alert>
            )}
            <Card title="In short">
              <ul className={styles.bullets}>
                {data.summary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </Card>
            <Card title={`Full agreement, version ${data.version}`} actions={<span className={styles.muted}>Updated {formatDate(data.updatedOn)}</span>}>
              <div className={styles.page}>
                <Alert tone="warning">This is working text. The final wording is added after our legal adviser has checked it.</Alert>
                {/* The scrolling box must be reachable by keyboard so it can be read without a mouse. */}
                <div className={styles.agreementText} tabIndex={0} role="region" aria-label="Full text of the agreement">
                  {data.text.map((para) => (
                    <p key={para}>{para}</p>
                  ))}
                </div>
              </div>
            </Card>
            {!data.accepted &&
              (caps.ownerActions ? (
                <Card>
                  <div className={styles.page}>
                    {problem && <Alert tone="danger">{problem}</Alert>}
                    <Checkbox checked={read} onChange={(e) => setRead(e.target.checked)} label={`I have read this agreement on behalf of ${trustName}`} />
                    <div>
                      <Button onClick={() => void onAccept()} disabled={!read} loading={accepting}>
                        Accept agreement
                      </Button>
                    </div>
                  </div>
                </Card>
              ) : (
                <Alert tone="info">Only an Owner can accept this agreement.</Alert>
              ))}
          </>
        )}
      </QueryState>
    </div>
  );
}
