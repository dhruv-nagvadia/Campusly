import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { AppDocumentDto, ApplicationDto } from '@/api/dto/admissions';
import { useRejectApplicationDocMutation, useUploadApplicationDocMutation, useVerifyApplicationDocMutation } from '@/api/endpoints/admissions';
import { Alert, Badge, Button, Card, Modal, ProgressBar, TextArea, useToast, type BadgeTone } from '@/components/ui';
import type { AppDocStatus } from '@/domain/admissions';
import { formatDateTime, formatFileSize } from '@/lib/format';
import { docRejectSchema } from '@/lib/validationAdmissions';
import { UploadButton } from './UploadButton';
import styles from '../admissions.module.css';

const DOC_TONE: Record<AppDocStatus, BadgeTone> = { missing: 'neutral', uploaded: 'info', verified: 'success', rejected: 'danger' };

/** Documents card of screen 10: a checklist with Verify, Reject (with a reason) and Upload. */
export function DocumentsCard({ app, schoolId }: { app: ApplicationDto; schoolId: string }) {
  const toast = useToast();
  const ref = { schoolId, applicationId: app.id };
  const [upload, { isLoading: uploading }] = useUploadApplicationDocMutation();
  const [verify, { isLoading: verifying }] = useVerifyApplicationDocMutation();
  const [reject, { isLoading: rejecting }] = useRejectApplicationDocMutation();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [rejectDoc, setRejectDoc] = useState<AppDocumentDto | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [rejectFailed, setRejectFailed] = useState<string | null>(null);

  const s = app.docsSummary;
  const canAny = app.can.uploadDocs || app.can.verifyDocs;
  const lockedWhy = app.readOnlyReason ?? (canAny ? null : 'Papers cannot be changed now. They are locked once the application is with the Principal, or your role cannot change them.');

  const doUpload = async (d: AppDocumentDto, file: File) => {
    setProblem(null);
    setBusy(d.id);
    try {
      await upload({ ...ref, docId: d.id, body: { fileName: file.name, size: file.size } }).unwrap();
      toast(`${d.label} uploaded`);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const doVerify = async (d: AppDocumentDto) => {
    setProblem(null);
    setBusy(d.id);
    try {
      await verify({ ...ref, docId: d.id }).unwrap();
      toast(`${d.label} verified`);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const closeReject = () => {
    setRejectDoc(null);
    setReason('');
    setReasonError(undefined);
    setRejectFailed(null);
  };

  const doReject = async () => {
    if (!rejectDoc) return;
    const parsed = docRejectSchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message);
      return;
    }
    setReasonError(undefined);
    setRejectFailed(null);
    try {
      await reject({ ...ref, docId: rejectDoc.id, body: { reason: parsed.data.reason } }).unwrap();
      toast(`${rejectDoc.label} rejected. The parent can upload it again.`);
      closeReject();
    } catch (e) {
      setRejectFailed(errorMessage(e));
    }
  };

  return (
    <Card title="Documents" actions={<Badge tone={s.verified >= s.mandatory ? 'success' : 'warning'}>{`${s.verified} of ${s.mandatory} required verified`}</Badge>}>
      <div className={styles.stack}>
        <ProgressBar value={s.verified} max={Math.max(s.mandatory, 1)} label="Required papers verified" tone="success" />
        {lockedWhy && <Alert tone="info">{lockedWhy}</Alert>}
        {problem && <Alert tone="danger">{problem}</Alert>}
        <div>
          {app.documents.map((d) => (
            <div key={d.id} className={styles.docRow}>
              <div className={styles.docTop}>
                <span className={styles.docName}>
                  <strong>{d.label}</strong>
                  <span className={styles.docMeta}>{d.mandatory ? 'Required' : 'Optional'}</span>
                </span>
                <Badge tone={DOC_TONE[d.status]}>{d.statusLabel}</Badge>
              </div>
              {d.fileName && (
                <span className={styles.docMeta}>
                  {d.fileName}
                  {d.size ? ` · ${formatFileSize(d.size)}` : ''}
                  {d.uploadedBy && d.uploadedAt ? ` · uploaded by ${d.uploadedBy} on ${formatDateTime(d.uploadedAt)}` : ''}
                </span>
              )}
              {d.status === 'verified' && d.verifiedBy && d.verifiedAt && (
                <span className={styles.inline}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span className={styles.docMeta}>
                    Verified by {d.verifiedBy} on {formatDateTime(d.verifiedAt)}. A verified paper cannot be replaced.
                  </span>
                </span>
              )}
              {d.status === 'rejected' && d.rejectReason && <span className={styles.docMeta}>Rejected: {d.rejectReason}</span>}
              {(d.canUpload || d.canVerify || d.canReject) && (
                <div className={styles.rowActions}>
                  {d.canVerify && (
                    <Button size="sm" loading={verifying && busy === d.id} onClick={() => void doVerify(d)} disabled={uploading || verifying}>
                      Verify
                    </Button>
                  )}
                  {d.canReject && (
                    <Button size="sm" variant="dangerSoft" onClick={() => setRejectDoc(d)} disabled={uploading || verifying}>
                      Reject
                    </Button>
                  )}
                  {d.canUpload && (
                    <UploadButton
                      paper={d.label}
                      label={d.status === 'missing' ? 'Upload' : 'Upload again'}
                      loading={uploading && busy === d.id}
                      disabled={uploading || verifying}
                      onFile={(f) => void doUpload(d, f)}
                      onProblem={setProblem}
                    />
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={!!rejectDoc}
        onClose={closeReject}
        title={`Reject ${rejectDoc?.label ?? 'paper'}`}
        description="The parent sees this reason on the upload page and can upload the paper again."
        footer={
          <>
            <Button variant="secondary" onClick={closeReject} disabled={rejecting}>
              Cancel
            </Button>
            <Button variant="danger" loading={rejecting} onClick={() => void doReject()}>
              Reject paper
            </Button>
          </>
        }
      >
        <div className={styles.stack}>
          {rejectFailed && <Alert tone="danger">{rejectFailed}</Alert>}
          <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={reasonError} helper="For example: the photo is blurred" />
        </div>
      </Modal>
    </Card>
  );
}
