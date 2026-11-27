import { Copy, Gavel, Send, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ApplicationDto, DecisionDto, ParentLine } from '@/api/dto/admissions';
import { useGetApplicationQuery, useSendToPrincipalMutation } from '@/api/endpoints/admissions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, KeyValueList, PageHeader, useToast } from '@/components/ui';
import { QUOTA_LABELS } from '@/domain/admissions';
import { STUDENT_GENDER_LABELS } from '@/domain/students';
import { formatDate, formatDateTime, formatINR, formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { ExtendOfferModal, RecordFeeModal, WithdrawModal } from '../parts/ActionModals';
import { AgeBadge, QuotaBadge, StageBadge } from '../parts/AdmissionBadges';
import { ConfirmAdmissionModal } from '../parts/ConfirmAdmissionModal';
import { DecisionDrawer } from '../parts/DecisionDrawer';
import { DocumentsCard } from '../parts/DocumentsCard';
import { InteractionCard } from '../parts/InteractionCard';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../admissions.module.css';

const EARLY = ['registered', 'documents_verified', 'interaction'];
type Dialog = 'decision' | 'extend' | 'fee' | 'confirm' | 'withdraw' | null;

const parentLine = (p: ParentLine | null): string | null => (p ? `${p.name}, ${p.mobile.length === 10 ? formatMobile(p.mobile) : p.mobile}${p.occupation ? `, ${p.occupation}` : ''}${p.relation ? ` (${p.relation})` : ''}` : null);

const DECISION_VERB: Record<DecisionDto['kind'], string> = { approve: 'Approved', waitlist: 'Waitlisted', reject: 'Rejected' };

/** Flow 10, screen 10: one application. Papers, interaction, decision, offer, confirm admission, timeline. Screens 11 to 13 open from here. */
export function ApplicationDetailPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const { applicationId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetApplicationQuery({ schoolId, applicationId });
  useDocumentTitle(data ? `Application ${data.number}` : 'Application');

  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <DetailBody app={data} schoolId={schoolId} isTrust={isTrust} />}
      </QueryState>
    </div>
  );
}

function DetailBody({ app, schoolId, isTrust }: { app: ApplicationDto; schoolId: string; isTrust: boolean }) {
  const toast = useToast();
  const [sendUp, { isLoading: sending }] = useSendToPrincipalMutation();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async () => {
    setProblem(null);
    try {
      await sendUp({ schoolId, applicationId: app.id }).unwrap();
      toast('Sent to the Principal');
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${text}`);
      toast('Link copied');
    } catch {
      toast('Could not copy. Select the link and copy it.');
    }
  };

  const close = () => setDialog(null);
  const early = EARLY.includes(app.stage);
  const offerLive = app.stage === 'offer_sent' || app.stage === 'expired';
  const closed = ['rejected', 'withdrawn', 'expired'].includes(app.stage);
  const off: { label: string; reason: string }[] = [];
  if (early && !app.can.sendToPrincipal && app.reasons.sendToPrincipal) off.push({ label: 'Send to Principal', reason: app.reasons.sendToPrincipal });
  if (app.stage === 'offer_sent' && !app.can.confirm && app.confirm === null) off.push({ label: 'Confirm admission', reason: 'Only the Administrative Officer or the Principal confirms an admission.' });
  if (app.stage === 'offer_sent' && app.confirm?.reason) off.push({ label: 'Confirm admission', reason: app.confirm.reason });
  const rte = app.quota === 'rte';

  const actions = (
    <div className={styles.pageActions}>
      {app.can.withdraw && (
        <Button variant="dangerSoft" onClick={() => setDialog('withdraw')}>
          Withdraw
        </Button>
      )}
      {app.can.recordFee && (
        <Button variant="secondary" onClick={() => setDialog('fee')}>
          Record admission fee
        </Button>
      )}
      {app.can.extendOffer && (
        <Button variant="secondary" onClick={() => setDialog('extend')}>
          Extend offer
        </Button>
      )}
      {early && (
        <Button iconLeft={<Send size={16} aria-hidden="true" />} loading={sending} disabled={!app.can.sendToPrincipal} title={app.reasons.sendToPrincipal} onClick={() => void send()}>
          Send to Principal
        </Button>
      )}
      {app.decision.canDecide && (
        <Button iconLeft={<Gavel size={16} aria-hidden="true" />} onClick={() => setDialog('decision')}>
          Decision
        </Button>
      )}
      {app.stage === 'offer_sent' && (
        <Button iconLeft={<UserCheck size={16} aria-hidden="true" />} disabled={!app.can.confirm || !app.confirm || !!app.confirm.reason} title={app.confirm?.reason ?? undefined} onClick={() => setDialog('confirm')}>
          Confirm admission
        </Button>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title={app.child.name}
        subtitle={
          <span className={styles.tags}>
            <span>
              Application {app.number} · {app.child.classLabel} · {app.yearName}
            </span>
            <StageBadge stage={app.stage} label={app.stageLabel} />
            <QuotaBadge quota={app.quota} />
            <AgeBadge status={app.age.status} flag={app.age.status === 'eligible' ? null : app.age.status === 'below_minimum' ? 'Below minimum age' : 'Above usual age'} />
            {app.noSeat && <Badge tone="danger">No seat</Badge>}
          </span>
        }
        breadcrumb={[...(isTrust ? [{ label: 'Schools', to: '/schools' }] : []), { label: 'Applications', to: `/schools/${schoolId}/admissions/applications` }, { label: app.child.name }]}
        actions={actions}
      />

      {app.readOnlyReason && <Alert tone="info">{app.readOnlyReason}</Alert>}
      {problem && <Alert tone="danger">{problem}</Alert>}
      {app.stage === 'admitted' && app.admission && (
        <Alert
          tone="success"
          title={`Admitted. Admission no. ${app.admission.admissionNo}`}
          action={
            <ButtonLink to={`/schools/${schoolId}/students/${app.admission.studentId}`} variant="secondary" size="sm">
              Open student profile
            </ButtonLink>
          }
        >
          {app.child.name} is in {app.admission.divisionLabel} since {formatDate(app.admission.at)}. Confirmed by {app.admission.by}.
        </Alert>
      )}
      {closed && app.closedReason && (
        <Alert tone={app.stage === 'rejected' ? 'danger' : 'warning'} title={app.stageLabel}>
          {app.closedReason}
        </Alert>
      )}
      {!closed && app.stage !== 'admitted' && (
        <Alert tone="info" title={`Next step: ${app.nextStep}`}>
          {off.length > 0 ? (
            <ul className={styles.bullets}>
              {off.map((o) => (
                <li key={o.label}>
                  {o.label} is off. {o.reason}
                </li>
              ))}
            </ul>
          ) : undefined}
        </Alert>
      )}
      {app.noSeat && !closed && app.stage !== 'admitted' && app.stage !== 'waitlisted' && (
        <Alert tone="warning">No seat in {app.seat.classLabel}. The Principal can waitlist or reject this child{rte ? ' (RTE children need one of the reserved RTE seats)' : ''}.</Alert>
      )}
      {app.ageRelaxation && (
        <Alert tone={app.ageRelaxation.decided === 'granted' ? 'success' : app.ageRelaxation.decided === 'refused' ? 'danger' : 'warning'} title="Age relaxation">
          {app.age.belowMessage ?? app.age.line} Reason: {app.ageRelaxation.reason}.{' '}
          {app.ageRelaxation.decided ? `${app.ageRelaxation.decided === 'granted' ? 'Granted' : 'Refused'} by ${app.ageRelaxation.decidedBy ?? 'the Principal'}.` : 'Waiting for the Principal.'}
        </Alert>
      )}

      <div className={styles.detailGrid}>
        <div className={styles.stack}>
          <DocumentsCard app={app} schoolId={schoolId} />
          <InteractionCard key={`${app.interaction.record?.date ?? 'none'}-${app.interaction.record?.result ?? ''}`} app={app} schoolId={schoolId} />

          <Card title="Decision">
            <div className={styles.stack}>
              {app.decisions.length === 0 && !app.waitlist && !app.offer && <p className={styles.muted}>No decision yet.</p>}
              {app.decisions.map((d) => (
                <div key={`${d.at}-${d.by}`} className={styles.stackTight}>
                  <span className={styles.inline}>
                    <Badge tone={d.kind === 'approve' ? 'success' : d.kind === 'reject' ? 'danger' : 'warning'}>{DECISION_VERB[d.kind]}</Badge>
                    <span className={styles.docMeta}>
                      by {d.byName} ({d.by === 'trustee' ? 'Trustee' : 'Principal'}) on {formatDateTime(d.at)}
                    </span>
                    {d.outOfOrder && <Badge tone="warning">Offered out of order</Badge>}
                  </span>
                  {d.note && <p className={styles.decisionNote}>{d.note}</p>}
                </div>
              ))}
              {app.waitlist && (
                <p className={styles.muted}>
                  Waitlist position {app.waitlist.position} since {formatDate(app.waitlist.since)}. {app.waitlist.reason}{' '}
                  <Link to={`/schools/${schoolId}/admissions/waitlist?classKey=${app.child.classKey}`}>Open the waitlist</Link>
                </p>
              )}
              {app.offer && (
                <KeyValueList
                  items={[
                    { label: 'Offer', value: <Badge tone={app.offer.status === 'active' ? 'accent' : app.offer.status === 'accepted' ? 'success' : 'neutral'}>{app.offer.status === 'active' ? 'Active' : app.offer.status === 'accepted' ? 'Accepted' : app.offer.status === 'expired' ? 'Expired' : 'Withdrawn'}</Badge> },
                    { label: 'Letter language', value: app.offer.language },
                    { label: 'Valid until', value: `${formatDate(app.offer.validUntil)}${app.offer.status === 'active' ? ` (${app.offer.daysLeft} ${app.offer.daysLeft === 1 ? 'day' : 'days'} left)` : ''}` },
                    { label: 'Admission fee', value: rte || app.offer.amount <= 0 ? 'No fee (RTE)' : formatINR(app.offer.amount) },
                    { label: 'Payment', value: app.offer.paid ? `Received by ${app.offer.paid.mode} (${app.offer.paid.reference}) on ${formatDate(app.offer.paid.at)}` : rte || app.offer.amount <= 0 ? 'Not needed' : 'Not paid yet' },
                    { label: 'Extended by', value: app.offer.extendedBy },
                  ]}
                />
              )}
              {offerLive && <p className={styles.small}>The parent pays and sees the offer on their own page: {app.links.offer}</p>}
              {app.decision.canDecide && (
                <div>
                  <Button onClick={() => setDialog('decision')}>Decision</Button>
                </div>
              )}
            </div>
          </Card>

          <Card title="Timeline">
            {app.timeline.length === 0 ? (
              <p className={styles.muted}>Nothing has happened yet.</p>
            ) : (
              <ol className={styles.timeline}>
                {app.timeline.map((t) => (
                  <li key={`${t.at}-${t.text}`} className={styles.timelineItem}>
                    <span>{t.text}</span>
                    <span className={styles.docMeta}>
                      {t.by} · {formatDateTime(t.at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className={styles.stack}>
          <Card title="Child">
            <KeyValueList
              items={[
                { label: 'Name', value: app.child.name },
                { label: 'Gender', value: STUDENT_GENDER_LABELS[app.child.gender] },
                { label: 'Date of birth', value: formatDate(app.child.dob) },
                { label: 'Age', value: app.age.line },
                { label: 'Class', value: `${app.child.classLabel} (${app.child.medium})` },
                { label: 'Quota', value: QUOTA_LABELS[app.quota] },
                { label: 'Previous school', value: app.previousSchool ? `${app.previousSchool.name}${app.previousSchool.tcNo ? `, TC ${app.previousSchool.tcNo}` : ''}` : null },
                { label: 'RTE allotment no.', value: app.rteAllotmentNo },
                ...app.extras.map((x) => ({ label: x.label, value: x.value })),
              ]}
            />
          </Card>

          <Card title="Parents and address">
            <KeyValueList
              items={[
                { label: 'Father', value: parentLine(app.father) },
                { label: 'Mother', value: parentLine(app.mother) },
                { label: 'Guardian', value: parentLine(app.guardian) },
                { label: 'Contact mobile', value: app.mobile.length === 10 ? formatMobile(app.mobile) : app.mobile },
                { label: 'Address', value: app.address },
                { label: 'Heard about us', value: app.source },
              ]}
            />
          </Card>

          <Card title="Registration">
            <KeyValueList
              items={[
                { label: 'Registered', value: `${formatDateTime(app.createdAt)} by ${app.createdBy}` },
                {
                  label: 'Registration fee',
                  value: app.fee ? `${formatINR(app.fee.amount)} by ${app.fee.mode}${app.fee.reference ? ` (${app.fee.reference})` : ''}, receipt ${app.fee.receiptNo}` : rte ? 'No fee (RTE)' : 'Not recorded',
                },
                {
                  label: 'Enquiry',
                  value: app.enquiry ? <Link to={`/schools/${schoolId}/admissions/enquiries/${app.enquiry.id}`}>{app.enquiry.number}</Link> : null,
                },
              ]}
            />
          </Card>

          <Card title="Parent links">
            <div className={styles.stack}>
              <p className={styles.small}>The parent needs no login. Send these links again on WhatsApp if the first message was lost.</p>
              {[
                { label: 'Upload papers', path: app.links.documents },
                { label: 'Offer and payment', path: app.links.offer },
              ].map((l) => (
                <div key={l.label} className={styles.stackTight}>
                  <strong>{l.label}</strong>
                  <span className={styles.docMeta}>{l.path}</span>
                  <div>
                    <Button size="sm" variant="secondary" iconLeft={<Copy size={14} aria-hidden="true" />} onClick={() => void copy(l.path)}>
                      Copy link
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <DecisionDrawer app={app} schoolId={schoolId} open={dialog === 'decision'} onClose={close} />
      <ExtendOfferModal app={app} schoolId={schoolId} open={dialog === 'extend'} onClose={close} />
      <RecordFeeModal app={app} schoolId={schoolId} open={dialog === 'fee'} onClose={close} />
      <ConfirmAdmissionModal app={app} schoolId={schoolId} open={dialog === 'confirm'} onClose={close} />
      <WithdrawModal app={app} schoolId={schoolId} open={dialog === 'withdraw'} onClose={close} />
    </>
  );
}
