import { FileText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ChainStepDto, RequestDetailDto, RequestHistoryDto } from '@/api/dto/approvals';
import { useGetRequestQuery } from '@/api/endpoints/approvals';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Drawer, KeyValueList, type KeyValueItem } from '@/components/ui';
import { formatDate, formatDateTime, formatFileSize, formatPaise } from '@/lib/format';
import { DecisionModals, type Decision } from './DecisionModals';
import { iconFor, isResultsAction, isReviewStep, isShortNoteAction, isTwoButton } from './helpers';
import { StateBadge, TypeBadge } from './RequestBadges';
import styles from '../approvals.module.css';

interface Props {
  /** Request id or number (REQ-1047). */
  requestId: string | null;
  onClose: () => void;
}

/** Screen 2: one request with everything needed to decide, and its history. A side panel on screens 1 and 4. */
export function RequestPanel({ requestId, onClose }: Props) {
  const { data, isLoading, error, refetch } = useGetRequestQuery(requestId ?? '', { skip: !requestId });
  const [decision, setDecision] = useState<Decision | null>(null);
  if (!requestId) return null;
  const notFound = !!error && typeof error === 'object' && 'status' in error && error.status === 404;

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        size="lg"
        title={data ? data.title : 'Request'}
        subtitle={data ? `${data.no} · ${data.schoolName}` : undefined}
        footer={data && (data.can.decide || (data.can.withdraw && !isTwoButton(data.action)) || data.can.reply || data.reason) ? <PanelButtons data={data} onDecide={(kind) => setDecision({ kind, row: data })} /> : undefined}
      >
        {notFound ? (
          <Alert tone="info" title="Not found">
            This request was not found. It may belong to another school.
          </Alert>
        ) : (
          <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
            {data && <PanelBody data={data} />}
          </QueryState>
        )}
      </Drawer>
      <DecisionModals decision={decision} onClose={() => setDecision(null)} />
    </>
  );
}

/** The same request, drawn in place: the right column of the Approvals inbox on wide screens. */
export function RequestDetail({ requestId }: { requestId: string }) {
  const { data, isLoading, error, refetch } = useGetRequestQuery(requestId);
  const [decision, setDecision] = useState<Decision | null>(null);
  const notFound = !!error && typeof error === 'object' && 'status' in error && error.status === 404;
  const Icon = iconFor(data?.action);
  const buttons = data && (data.can.decide || (data.can.withdraw && !isTwoButton(data.action)) || data.can.reply || data.reason);

  return (
    <section className={styles.detail} aria-label="Request detail">
      {notFound ? (
        <div className={styles.detailBody}>
          <Alert tone="info" title="Not found">
            This request was not found. It may belong to another school.
          </Alert>
        </div>
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
          {data && (
            <>
              <header className={styles.detailHead}>
                <span className={styles.inboxIcon} aria-hidden="true">
                  <Icon size={18} />
                </span>
                <div className={styles.detailTitleBox}>
                  <h2 className={styles.detailTitle}>{data.title}</h2>
                  <p className={styles.small}>{`${data.no} · Raised ${formatDate(data.createdAt)} · ${data.schoolName}`}</p>
                </div>
              </header>
              <div className={styles.detailBody}>
                <PanelBody data={data} />
              </div>
              {buttons && (
                <footer className={styles.detailFoot}>
                  <PanelButtons data={data} onDecide={(kind) => setDecision({ kind, row: data })} />
                </footer>
              )}
            </>
          )}
        </QueryState>
      )}
      <DecisionModals decision={decision} onClose={() => setDecision(null)} />
    </section>
  );
}

function PanelButtons({ data, onDecide }: { data: RequestDetailDto; onDecide: (k: 'approve' | 'reject' | 'ask-info' | 'reply' | 'withdraw') => void }) {
  const { can } = data;
  const anything = can.decide || can.withdraw || can.reply;
  if (!anything) return data.reason ? <p className={styles.small}>{data.reason}</p> : null;
  if (isTwoButton(data.action)) {
    // A circular or a note to parents is decided with two buttons; the writer draws it back on the circular or the note itself.
    return can.decide ? (
      <div className={styles.panelButtons}>
        <Button variant="dangerSoft" onClick={() => onDecide('reject')}>
          Return
        </Button>
        <Button onClick={() => onDecide('approve')}>{data.action === 'circular' ? 'Approve & send' : 'Approve'}</Button>
      </div>
    ) : data.reason ? (
      <p className={styles.small}>{data.reason}</p>
    ) : null;
  }
  const review = isReviewStep(data);
  return (
    <div className={styles.panelButtons}>
      {can.withdraw && (
        <Button variant="secondary" onClick={() => onDecide('withdraw')}>
          Withdraw
        </Button>
      )}
      {can.reply && <Button onClick={() => onDecide('reply')}>Reply</Button>}
      {can.decide && (
        <>
          {!isShortNoteAction(data.action) && (
            <Button variant="secondary" onClick={() => onDecide('ask-info')}>
              Ask info
            </Button>
          )}
          <Button variant="dangerSoft" onClick={() => onDecide('reject')}>
            Reject
          </Button>
          <Button onClick={() => onDecide('approve')}>{review ? 'Send to Trustee' : can.needsOtp ? 'Approve with OTP' : 'Approve'}</Button>
        </>
      )}
    </div>
  );
}

function historyLine(h: RequestHistoryDto): string {
  const by = h.onBehalfOf ? `${h.actorName} (delegate of ${h.onBehalfOf})` : h.actorName;
  return h.kind === 'Raised' ? `Raised by ${by}` : `${h.kind} by ${by}`;
}

function PanelBody({ data }: { data: RequestDetailDto }) {
  const items: KeyValueItem[] = [
    { label: 'Type', value: <TypeBadge label={data.actionLabel} /> },
    { label: 'State', value: <StateBadge row={data} /> },
    ...(data.amount > 0 ? [{ label: 'Amount', value: formatPaise(data.amount) }] : []),
    { label: 'Raised by', value: data.makerName },
    { label: 'Raised on', value: formatDate(data.createdAt) },
    { label: 'School', value: data.schoolName },
  ];
  return (
    <div className={styles.stack}>
      {data.action === 'circular' && data.status === 'Pending' && (
        <Alert tone="info" title="Waiting for approval before it goes to parents." />
      )}
      {data.action === 'student_note' && data.status === 'Pending' && <Alert tone="info" title="Waiting for your check before the parent sees this note." />}
      {data.action === 'marks_change' && data.status === 'Pending' && <Alert tone="info" title="The mark stays as it is until this is approved." />}
      {data.action === 'result_publish' && data.status === 'Pending' && <Alert tone="info" title="Families see nothing until this is approved. You can publish now or choose a time." />}
      {data.action === 'guardian_result_limit' && data.status === 'Pending' && <Alert tone="info" title="Results access stays as it is until this is approved. The other guardian is not told." />}
      {data.status === 'Info requested' && data.question && (
        <div className={styles.question}>
          <span className={styles.questionLabel}>{data.makerName} was asked</span>
          <span>{data.question}</span>
        </div>
      )}
      {data.cannotApply && (
        <Alert tone="warning" title="This request cannot be approved">
          {data.cannotApply} Reject it, and raise a new one if it is still needed.
        </Alert>
      )}
      {data.reason && !data.can.decide && !data.can.withdraw && !data.can.reply && <Alert tone="info">{data.reason}</Alert>}
      <KeyValueList items={items} />
      {data.detail && (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>{data.action === 'circular' ? 'Message' : data.action === 'student_note' ? 'Note' : 'Detail'}</h3>
          <p style={{ margin: 0, overflowWrap: 'anywhere', whiteSpace: data.action === 'circular' || data.action === 'student_note' ? 'pre-wrap' : undefined }}>{data.detail}</p>
        </div>
      )}
      {data.structure && <StructureSummary data={data} />}
      {data.concession && <ConcessionSummary data={data} />}
      {data.lines.length > 0 && <KeyValueList items={data.lines.map((l) => ({ label: l.label, value: l.text }))} />}
      {data.chain && data.chain.length > 0 && <ChainSteps chain={data.chain} />}
      {data.leaveId && data.recordHref && (
        <div>
          <Link to={data.recordHref}>{data.recordLabel ?? 'Open leave'}</Link>
        </div>
      )}
      {(data.action === 'attendance_correction' || data.action === 'circular' || data.action === 'student_note' || data.action === 'marks_change' || isResultsAction(data.action)) && data.recordHref && (
        <div>
          <Link to={data.recordHref}>
            {data.recordLabel ??
              (data.action === 'circular'
                ? 'Open circular'
                : data.action === 'student_note'
                  ? 'Open note'
                  : data.action === 'marks_change'
                    ? 'Open mark sheet'
                    : data.action === 'result_publish'
                      ? 'Open Results to parents'
                      : data.action === 'guardian_result_limit'
                        ? 'Open student'
                        : 'Open register')}
          </Link>
        </div>
      )}
      {data.attachments.length > 0 && (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Attachments</h3>
          <ul className={styles.files}>
            {data.attachments.map((a, i) => (
              <li key={`${a.name}-${i}`} className={styles.inline}>
                <FileText size={16} aria-hidden="true" />
                <span>{a.name}</span>
                <span className={styles.small}>{formatFileSize(a.size)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>History</h3>
        <ol className={styles.timeline}>
          {[...data.history].reverse().map((h) => (
            <li key={h.id} className={styles.event}>
              <span className={styles.eventHead}>{historyLine(h)}</span>
              {h.note && <p className={styles.eventNote}>{h.note}</p>}
              <span className={styles.small}>
                {formatDateTime(h.at)}
                {h.otpUsed ? ' · confirmed with OTP' : ''}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const CHAIN_TONE: Record<ChainStepDto['state'], 'info' | 'success' | 'danger' | 'neutral'> = { Waiting: 'info', Approved: 'success', Rejected: 'danger', Skipped: 'neutral' };

/** "Step 1 of 2" style chain of a leave request: who decides each step and what happened. */
function ChainSteps({ chain }: { chain: ChainStepDto[] }) {
  return (
    <div className={styles.section}>
      <h3 className={styles.sectionTitle}>Approval steps</h3>
      <ol className={styles.timeline}>
        {chain.map((c, i) => (
          <li key={`${c.kind}-${i}`} className={styles.event}>
            <span className={styles.eventHead}>
              Step {i + 1} of {chain.length}: {c.names.join(' or ')}{' '}
              <Badge tone={c.current && c.state === 'Waiting' ? 'warning' : CHAIN_TONE[c.state]}>{c.current && c.state === 'Waiting' ? 'Now' : c.state}</Badge>
            </span>
            {(c.byName || c.note) && (
              <span className={styles.small}>
                {c.byName ? `${c.byName}${c.at ? ` · ${formatDateTime(c.at)}` : ''}` : ''}
                {c.note ? ` ${c.note}` : ''}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function StructureSummary({ data }: { data: RequestDetailDto }) {
  const s = data.structure;
  if (!s) return null;
  return (
    <div className={styles.summaryBox}>
      <h3 className={styles.sectionTitle}>
        {s.name} · {s.yearName}
      </h3>
      <KeyValueList
        items={[
          { label: 'Classes', value: s.classes },
          { label: 'Version', value: `${s.version} · ${s.status}` },
          { label: 'Plan', value: s.plan },
          { label: 'Compulsory fees', value: formatPaise(s.compulsory) },
          { label: 'One-time fees', value: formatPaise(s.oneTime) },
          {
            label: 'FRC',
            value: s.frc.state === 'none' ? 'Not applicable' : s.frc.state === 'within' ? `Within the FRC fee of ${formatPaise(s.frc.amount ?? 0)}` : `${formatPaise(s.frc.over)} above the FRC fee of ${formatPaise(s.frc.amount ?? 0)}`,
          },
        ]}
      />
      <ul className={styles.chipsStatic} aria-label="Instalments">
        {s.instalments.map((i) => (
          <li key={i}>
            <Badge tone="neutral">{i}</Badge>
          </li>
        ))}
      </ul>
      {s.heads.length > 0 && (
        <KeyValueList items={s.heads.map((h) => ({ label: `${h.name} (${h.type})`, value: formatPaise(h.base) }))} />
      )}
      {data.recordHref && (
        <div>
          <Link to={data.recordHref}>{data.recordLabel ?? 'Open structure'}</Link>
        </div>
      )}
    </div>
  );
}

function ConcessionSummary({ data }: { data: RequestDetailDto }) {
  const c = data.concession;
  if (!c) return null;
  return (
    <div className={styles.summaryBox}>
      <h3 className={styles.sectionTitle}>
        {c.studentName} · {c.className}
      </h3>
      <KeyValueList
        items={[
          { label: 'Concession', value: c.type },
          { label: 'Percent or amount', value: c.percent !== null ? `${c.percent}%` : formatPaise(c.fixed ?? 0) },
          { label: 'Fee heads', value: c.heads.join(', ') },
          { label: 'Value for the rest of the year', value: formatPaise(c.value) },
          { label: 'Source of funds', value: c.source },
          { label: 'Scheme', value: c.scheme ?? '' },
          { label: 'Reference', value: c.reference ?? '' },
          { label: 'Reason', value: c.reason },
          { label: 'Documents', value: c.docs.map((d) => d.name).join(', ') },
        ]}
      />
      {data.recordHref && (
        <div>
          <Link to={data.recordHref}>{data.recordLabel ?? 'Open student fee plan'}</Link>
        </div>
      )}
    </div>
  );
}
