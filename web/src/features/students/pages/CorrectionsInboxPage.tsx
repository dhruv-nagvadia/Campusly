import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { StudentCorrectionDto } from '@/api/dto/students';
import { useDecideCorrectionMutation, useGetCorrectionInboxQuery } from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, EmptyState, Form, Modal, PageHeader, Tabs, TextField, useToast, type BadgeTone } from '@/components/ui';
import { CORRECTION_STATUS_LABELS, type CorrectionStatus } from '@/domain/students';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { serverFields } from '../forms';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../students.module.css';

const TONE: Record<CorrectionStatus, BadgeTone> = { pending: 'warning', approved: 'success', rejected: 'danger' };

/** Flow 9, screen 9: Record corrections. The Principal or an Owner trustee decides each request with the old value, the new value and the document in front of them. */
export function CorrectionsInboxPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Record corrections');
  const toast = useToast();
  const [tab, setTab] = useState<'pending' | 'decided'>('pending');
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error, refetch } = useGetCorrectionInboxQuery({ schoolId, tab, page });
  const [decide, deciding] = useDecideCorrectionMutation();
  const [rejecting, setRejecting] = useState<StudentCorrectionDto | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const approve = async (k: StudentCorrectionDto) => {
    setProblem(null);
    setBusyId(k.id);
    try {
      await decide({ schoolId, correctionId: k.id, body: { decision: 'approve' } }).unwrap();
      toast(`${k.fieldLabel} of ${k.studentName} corrected`);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? 25;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Record corrections"
        subtitle={data?.schoolName ?? 'Changes of name, date of birth or gender wait here for approval'}
        breadcrumb={[...(isTrust ? [{ label: 'Schools', to: '/schools' }] : []), { label: 'Students', to: `/schools/${schoolId}/students` }, { label: 'Record corrections' }]}
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {data.issuedWarning && <Alert tone="warning">{data.issuedWarning}</Alert>}
            {problem && <Alert tone="danger">{problem}</Alert>}

            <Tabs
              label="Requests"
              value={tab}
              onChange={(id) => {
                setTab(id === 'decided' ? 'decided' : 'pending');
                setPage(1);
                setProblem(null);
              }}
              items={[
                { id: 'pending', label: 'Pending', count: data.counts.pending },
                { id: 'decided', label: 'Decided', count: data.counts.decided },
              ]}
            />

            <div role="tabpanel" className={styles.stack} aria-busy={isFetching}>
              {data.items.length === 0 ? (
                <Card>
                  <EmptyState icon={ClipboardCheck} title={tab === 'pending' ? 'Nothing to decide.' : 'No decided requests yet.'}>
                    {tab === 'pending' ? 'When the office asks to change a name, date of birth or gender, the request appears here.' : 'Approved and rejected requests are listed here.'}
                  </EmptyState>
                </Card>
              ) : (
                <ul className={styles.timeline}>
                  {data.items.map((k) => (
                    <li key={k.id} className={styles.itemCard}>
                      <span className={styles.itemHead}>
                        <span className={styles.docName}>
                          <Link to={`/schools/${schoolId}/students/${k.studentId}?tab=corrections`}>
                            <strong>{k.studentName}</strong>
                          </Link>
                          <span className={styles.docMeta}>
                            {k.admissionNo} · {k.classLabel}
                          </span>
                        </span>
                        <Badge tone={TONE[k.status]}>{CORRECTION_STATUS_LABELS[k.status]}</Badge>
                      </span>
                      <strong>{k.fieldLabel}</strong>
                      <div className={styles.compare}>
                        <span className={styles.compareBox}>
                          <span className={styles.docMeta}>Now</span>
                          <span>{k.oldDisplay || 'Empty'}</span>
                        </span>
                        <span className={`${styles.compareBox} ${styles.compareNew}`}>
                          <span className={styles.docMeta}>Correct value</span>
                          <strong>{k.newDisplay}</strong>
                        </span>
                      </div>
                      <span>{k.reason}</span>
                      <span className={styles.docMeta}>
                        Raised by {k.raisedBy} on {formatDate(k.raisedAt)} · Document: {k.documentName}
                      </span>
                      {k.status !== 'pending' && k.decidedBy && (
                        <span className={styles.docMeta}>
                          {CORRECTION_STATUS_LABELS[k.status]} by {k.decidedBy}
                          {k.decidedAt ? ` on ${formatDate(k.decidedAt)}` : ''}
                          {k.decisionReason ? `. ${k.decisionReason}` : ''}
                        </span>
                      )}
                      {k.status === 'pending' && (
                        <>
                          <div className={styles.rowActions}>
                            <Button variant="danger" iconLeft={<XCircle size={16} aria-hidden="true" />} onClick={() => setRejecting(k)} disabled={!k.canDecide || deciding.isLoading} aria-label={`Reject the ${k.fieldLabel} request for ${k.studentName}`}>
                              Reject
                            </Button>
                            <Button
                              iconLeft={<CheckCircle2 size={16} aria-hidden="true" />}
                              onClick={() => void approve(k)}
                              loading={busyId === k.id}
                              disabled={!k.canDecide || deciding.isLoading}
                              aria-label={`Approve the ${k.fieldLabel} request for ${k.studentName}`}
                            >
                              Approve
                            </Button>
                          </div>
                          {k.decideReason && <span className={styles.docMeta}>{k.decideReason}</span>}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {total > 0 && (
                <div className={styles.pager}>
                  <span className={styles.muted}>
                    Showing {from} to {to} of {total}
                  </span>
                  <span className={styles.pagerButtons}>
                    <Button variant="secondary" onClick={() => setPage(page - 1)} disabled={page <= 1}>
                      Previous
                    </Button>
                    <Button variant="secondary" onClick={() => setPage(page + 1)} disabled={to >= total}>
                      Next
                    </Button>
                  </span>
                </div>
              )}
            </div>
          </>
        )}
      </QueryState>

      {rejecting && <RejectModal schoolId={schoolId} item={rejecting} onClose={() => setRejecting(null)} />}
    </div>
  );
}

function RejectModal({ schoolId, item, onClose }: { schoolId: string; item: StudentCorrectionDto; onClose: () => void }) {
  const toast = useToast();
  const [decide, { isLoading }] = useDecideCorrectionMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async () => {
    setFormError(null);
    if (reason.trim().length < 3) {
      setError('Reason is required');
      return;
    }
    setError(undefined);
    try {
      await decide({ schoolId, correctionId: item.id, body: { decision: 'reject', reason: reason.trim() } }).unwrap();
      toast('Request rejected');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) setError(fields.reason);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Reject request"
      description={`${item.fieldLabel} of ${item.studentName}: ${item.oldDisplay || 'Empty'} to ${item.newDisplay}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" type="submit" form="student-reject-form" loading={isLoading}>
            Reject
          </Button>
        </div>
      }
    >
      <Form
        id="student-reject-form"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <TextField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={error} maxLength={200} helper="The office and the parent are told why." />
        </div>
      </Form>
    </Modal>
  );
}
