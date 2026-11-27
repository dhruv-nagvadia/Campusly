import { Download, FileText, Lock, Printer, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { CircularDetailDto } from '@/api/dto/communication';
import { useDownloadUnreadMutation, useGetCircularQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Tabs, useToast } from '@/components/ui';
import { timeText } from '@/domain/communication';
import { formatDate, formatFileSize } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import styles from '../circularDetail.module.css';
import { CancelDialog, RemindDialog, WithdrawDialog } from '../parts/CircularDialogs';
import { CircularDelivery, CircularSteps } from '../parts/CircularDelivery';
import { CircularFamilies } from '../parts/CircularFamilies';
import { FormStateLine } from '../parts/FormBrief';
import { ResponsesPanel } from '../parts/ResponsesPanel';
import { CircularChips, whenText } from '../parts/CircularUi';

type Tab = 'families' | 'history' | 'responses';
type Dialog = 'withdraw' | 'cancel' | 'remind' | null;

/** Flow 14a-1, screen A3: one circular, how it went out, who read it, and what the person can do next. */
export function CircularDetailPage() {
  const { schoolId } = useSchoolArea();
  const { circularId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, isLoading, isFetching, error, refetch } = useGetCircularQuery({ schoolId, circularId });
  useDocumentTitle(data ? data.title : 'Circular');
  const back = `/schools/${schoolId}/circulars`;
  const status = isApiError(error) ? error.status : 0;

  if (status === 404 && !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Circular" breadcrumb={[{ label: 'Circulars', to: back }, { label: 'Circular' }]} />
        <EmptyState icon={SearchX} title="This circular was not found." actions={<ButtonLink to={back} variant="secondary" size="sm">Back to circulars</ButtonLink>} />
      </div>
    );
  }
  if (status === 403 && !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Circular" breadcrumb={[{ label: 'Circulars', to: back }, { label: 'Circular' }]} />
        <EmptyState icon={Lock} title="You do not have access to this circular.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <Body
            schoolId={schoolId}
            data={data}
            refreshError={error ? errorMessage(error) : null}
            refresh={() => void refetch()}
            fetching={isFetching}
            tab={params.get('tab') === 'history' ? 'history' : params.get('tab') === 'responses' ? 'responses' : params.get('tab') === 'families' ? 'families' : null}
            onTab={(t) => setParams({ tab: t }, { replace: true })}
          />
        )}
      </QueryState>
    </div>
  );
}

interface BodyProps {
  schoolId: string;
  data: CircularDetailDto;
  refreshError: string | null;
  refresh: () => void;
  fetching: boolean;
  /** The tab in the address; null when there is none. */
  tab: Tab | null;
  onTab: (t: Tab) => void;
}

function Body({ schoolId, data, refreshError, refresh, fetching, tab, onTab }: BodyProps) {
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [download, { isLoading: downloading }] = useDownloadUnreadMutation();
  const base = `/schools/${schoolId}/circulars`;
  const sent = data.status === 'sent' || data.status === 'withdrawn';
  const unread = Math.max(0, data.delivery.families - data.delivery.read);
  const showRemind = data.can.remind || !!data.remindReason;

  const downloadList = async () => {
    try {
      const r = await download({ schoolId, circularId: data.id }).unwrap();
      downloadText(r.fileName, r.csv);
      toast('The list was downloaded.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const link = (c: { id: string; title: string }, lead: string) => (
    <Alert tone="info">
      {lead} <Link to={`${base}/${c.id}`}>{c.title}</Link>
    </Alert>
  );

  // A poll or consent form that went out has a Responses tab, and it is the one that opens when the address names none.
  const hasResponses = data.kind !== 'circular' && sent;
  const familiesOn = data.can.seeFamilies && sent;
  const tabs = [
    { id: 'responses', label: 'Responses', hidden: !hasResponses },
    { id: 'families', label: 'Families', hidden: !familiesOn },
    { id: 'history', label: 'History' },
  ];
  const wanted: Tab = tab ?? (hasResponses ? 'responses' : 'families');
  const activeTab: Tab = wanted === 'responses' && !hasResponses ? 'history' : wanted === 'families' && !familiesOn ? 'history' : wanted;

  return (
    <>
      <PageHeader
        title={data.title}
        subtitle={`${data.number} · ${data.audienceLabel} · ${whenText(data.at)} · ${data.sender.name}, ${data.sender.role}`}
        breadcrumb={[{ label: 'Circulars', to: base }, { label: data.number }]}
      />
      <div className={styles.meta}>
        <CircularChips row={data} />
        {sent && <FormStateLine row={data} />}
        <div className={`${styles.actions} no-print`}>
          <div className={styles.actionRow}>
            {data.can.edit && <ButtonLink to={`${base}/${data.id}/edit`}>Edit</ButtonLink>}
            {showRemind && (
              <Button disabled={!data.can.remind} title={data.can.remind ? undefined : (data.remindReason ?? undefined)} onClick={() => setDialog('remind')}>
                {`Remind ${unread} who ${unread === 1 ? 'has' : 'have'} not read`}
              </Button>
            )}
            {data.can.seeFamilies && sent && (
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={downloading} onClick={() => void downloadList()}>
                Download unread list
              </Button>
            )}
            {data.can.correct && (
              <ButtonLink to={`${base}/new?corrects=${data.id}`} variant="secondary">
                Send a correction
              </ButtonLink>
            )}
            {data.can.withdraw && (
              <Button variant="dangerSoft" onClick={() => setDialog('withdraw')}>
                Withdraw
              </Button>
            )}
            {data.can.cancel && (
              <Button variant="dangerSoft" onClick={() => setDialog('cancel')}>
                Cancel circular
              </Button>
            )}
            <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} onClick={() => window.print()}>
              Print
            </Button>
          </div>
          {showRemind && !data.can.remind && data.remindReason && <p className={styles.small}>{data.remindReason}</p>}
        </div>
      </div>

      {refreshError && (
        <Alert tone="danger" title="We could not refresh this" action={<Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>}>
          {refreshError}
        </Alert>
      )}
      {data.status === 'awaiting' && (
        <Alert tone="info" title="Waiting for approval before it goes to parents.">
          {data.approval?.text}
        </Alert>
      )}
      {data.status === 'returned' && (
        <Alert tone="warning" title="Returned">
          {data.returnedReason ? `Returned: ${data.returnedReason}.` : 'The approver returned this circular.'}
        </Alert>
      )}
      {data.status === 'withdrawn' && (
        <Alert tone="warning" title="Withdrawn">
          {`Withdrawn${data.withdrawnBy ? ` by ${data.withdrawnBy}` : ''}${data.withdrawnReason ? `: ${data.withdrawnReason}` : ''}.`}
        </Alert>
      )}
      {data.status === 'cancelled' && <Alert tone="info">This circular was drawn back before it was decided. Nothing was sent.</Alert>}
      {data.corrects && link(data.corrects, 'This corrects')}
      {data.correctedBy && link(data.correctedBy, 'This circular was corrected by')}
      {data.readOnlyReason && <p className={styles.small}>{data.readOnlyReason}</p>}

      <div className={styles.layout} aria-busy={fetching || undefined}>
        <div className={styles.column}>
          <Card title="Message">
            <div className={styles.stack}>
              <p className={styles.text}>{data.body}</p>
              {data.attachments.length > 0 && (
                <>
                  <h3 className={styles.sectionTitle}>Attachments</h3>
                  <ul className={styles.files}>
                    {data.attachments.map((a, i) => (
                      <li key={`${a.name}-${i}`} className={styles.file}>
                        <FileText size={16} aria-hidden="true" />
                        <span>{a.name}</span>
                        <span className={styles.small}>{formatFileSize(a.size)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Card>
          <div className="no-print">
            <Tabs label="Circular details" value={activeTab} onChange={(id) => onTab(id as Tab)} items={tabs} />
          </div>
          {activeTab === 'responses' ? (
            <div className={styles.stack}>
              <Link className={`${styles.small} no-print`} to={`${base}/${data.id}/responses`}>
                Open the results on their own page
              </Link>
              <ResponsesPanel schoolId={schoolId} circularId={data.id} />
            </div>
          ) : (
            <Card>
              {activeTab === 'families' ? (
                <CircularFamilies schoolId={schoolId} circularId={data.id} />
              ) : data.history.length === 0 ? (
                <p className={styles.small}>Nothing has happened yet.</p>
              ) : (
                <ol className={styles.timeline} aria-label="History">
                  {data.history.map((h, i) => (
                    <li key={`${h.at}-${i}`} className={styles.event}>
                      <span>{h.text}</span>
                      <span className={styles.small}>{`${formatDate(h.at)}, ${timeText(h.at)}`}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          )}
        </div>
        <div className={styles.column}>
          {sent && <CircularDelivery data={data} schoolId={schoolId} />}
          <CircularSteps data={data} />
        </div>
      </div>

      {dialog === 'withdraw' && <WithdrawDialog schoolId={schoolId} circular={data} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelDialog schoolId={schoolId} circular={data} onClose={() => setDialog(null)} />}
      {dialog === 'remind' && <RemindDialog schoolId={schoolId} circular={data} unread={unread} onClose={() => setDialog(null)} />}
    </>
  );
}
