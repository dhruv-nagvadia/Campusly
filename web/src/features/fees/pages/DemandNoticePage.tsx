import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import { useGetNoticesQuery, useLogNoticesMutation } from '@/api/endpoints/dues';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, TextField, useToast } from '@/components/ui';
import { addDaysIso } from '@/domain/academic';
import { MAX_NOTICES, NOTICE_LIMIT_ERROR, PAY_BY_ERROR } from '@/domain/dues';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { defaultersPath } from '../parts/duesBits';
import { NoticeLetter } from '../parts/NoticeLetter';
import { istDay } from '../parts/today';
import feeStyles from '../fees.module.css';
import styles from '../notice.module.css';

const isoDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Flow 12b, screen 12: demand notices, one letter per child on its own A4 page. Also the print page. */
export function DemandNoticePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Demand notice');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const back = defaultersPath(schoolId);
  const today = istDay();

  const idsText = params.get('ids') ?? '';
  const ids = useMemo(() => [...new Set(idsText.split(',').map((s) => s.trim()).filter(Boolean))], [idsText]);
  const tooMany = ids.length > MAX_NOTICES;

  // What was typed in Pay by, and the last date that passed the check (only that one is sent to the server).
  const urlPayBy = params.get('payBy');
  const startPayBy = isoDate(urlPayBy) && urlPayBy >= today ? urlPayBy : addDaysIso(today, 7);
  const [payByInput, setPayByInput] = useState(isoDate(urlPayBy) ? urlPayBy : startPayBy);
  const [payBy, setPayBy] = useState(startPayBy);
  const problem = !isoDate(payByInput) || payByInput < today ? PAY_BY_ERROR : undefined;

  const changePayBy = (v: string) => {
    setPayByInput(v);
    if (isoDate(v) && v >= today) {
      setPayBy(v);
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.set('payBy', v);
          return n;
        },
        { replace: true },
      );
    }
  };

  const { data, isLoading, isFetching, error, refetch } = useGetNoticesQuery({ schoolId, ids, payBy }, { skip: ids.length === 0 || tooMany });
  const [logNotices, { isLoading: printing }] = useLogNoticesMutation();

  const notices = data?.notices ?? [];

  // The notice is logged first (one entry per child), then the browser print dialog opens.
  const print = async () => {
    if (!data || problem || notices.length === 0) return;
    try {
      await logNotices({ schoolId, studentIds: notices.map((n) => n.studentId), payBy }).unwrap();
    } catch (e) {
      toast(errorMessage(e), 'danger');
      return;
    }
    setTimeout(() => window.print(), 0);
  };

  const backLink = (
    <ButtonLink to={back} variant="secondary">
      Back to defaulters
    </ButtonLink>
  );

  return (
    <div className={feeStyles.page}>
      <div className={`no-print ${feeStyles.page}`}>
        <PageHeader title="Demand notice" subtitle="A letter to each parent with what is overdue and by when to pay." breadcrumb={[{ label: 'Defaulters', to: back }, { label: 'Demand notice' }]} />

        {tooMany ? (
          <Alert tone="warning" action={backLink}>
            {NOTICE_LIMIT_ERROR}
          </Alert>
        ) : ids.length === 0 ? (
          <Alert tone="info" action={backLink}>
            Choose the children from the defaulters list first.
          </Alert>
        ) : (
          <Card>
            <div className={styles.bar}>
              <div className={styles.barControls}>
                <TextField label="Pay by" type="date" value={payByInput} min={today} onChange={(e) => changePayBy(e.target.value)} error={problem} />
                <span className={styles.count} aria-live="polite">
                  {data ? `${notices.length} ${notices.length === 1 ? 'notice' : 'notices'}` : ''}
                </span>
                <div className={styles.barButtons}>
                  {backLink}
                  <Button loading={printing} disabled={!data || !!problem || isFetching || notices.length === 0} onClick={() => void print()}>
                    Print
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        )}

        {data && data.dropped.length > 0 && (
          <div className={styles.notes}>
            {data.dropped.map((name) => (
              <Alert key={name} tone="info">{`${name} has nothing overdue now.`}</Alert>
            ))}
          </div>
        )}
      </div>

      {!tooMany && ids.length > 0 && (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
          {data &&
            (notices.length === 0 ? (
              <div className="no-print">
                <EmptyState title="There are no notices to print." actions={backLink} />
              </div>
            ) : (
              <div className={`${styles.letters} ${isFetching ? feeStyles.dim : ''}`}>
                {notices.map((n) => (
                  <NoticeLetter key={n.studentId} notice={n} payBy={data.payBy} printedBy={data.printedBy} />
                ))}
              </div>
            ))}
        </QueryState>
      )}
    </div>
  );
}
