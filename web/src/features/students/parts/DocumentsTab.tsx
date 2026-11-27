import { BellRing, CheckCircle2, FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { StudentDocItemDto } from '@/api/dto/students';
import {
  useGetStudentDocumentsQuery,
  useRemindParentMutation,
  useReviewStudentDocumentMutation,
  useUploadStudentDocumentMutation,
} from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, DataTable, Form, Modal, TextField, useToast, type BadgeTone, type Column } from '@/components/ui';
import { checkStudentDoc, STUDENT_DOC_ACCEPT, STUDENT_DOC_STATUS_LABELS, type StudentDocStatus } from '@/domain/students';
import { formatDate, formatFileSize } from '@/lib/format';
import { cn } from '@/lib/cn';
import { serverFields } from '../forms';
import styles from '../students.module.css';

const TONE: Record<StudentDocStatus, BadgeTone> = { missing: 'danger', uploaded: 'warning', verified: 'success' };

interface DocumentsTabProps {
  schoolId: string;
  studentId: string;
  studentName: string;
}

/** Flow 9, screen 5: which papers a student needs, who uploaded them and who checked them against the original. */
export function DocumentsTab({ schoolId, studentId, studentName }: DocumentsTabProps) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetStudentDocumentsQuery({ schoolId, studentId });
  const [upload, uploading] = useUploadStudentDocumentMutation();
  const [review, reviewing] = useReviewStudentDocumentMutation();
  const [remind, reminding] = useRemindParentMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const [notMatching, setNotMatching] = useState<StudentDocItemDto | null>(null);
  const busy = uploading.isLoading || reviewing.isLoading;

  const onFile = async (item: StudentDocItemDto, file: File) => {
    const bad = checkStudentDoc(file.name, file.size);
    if (bad) {
      setProblem(`${item.label}: ${bad}`);
      return;
    }
    setProblem(null);
    try {
      await upload({ schoolId, studentId, body: { type: item.type, fileName: file.name, size: file.size } }).unwrap();
      toast('Uploaded. Verify it against the original.');
    } catch (e) {
      setProblem(`${item.label}: ${errorMessage(e)}`);
    }
  };

  const onVerify = async (item: StudentDocItemDto) => {
    setProblem(null);
    try {
      await review({ schoolId, studentId, body: { type: item.type, decision: 'verify' } }).unwrap();
      toast(`${item.label} verified`);
    } catch (e) {
      setProblem(`${item.label}: ${errorMessage(e)}`);
    }
  };

  const onRemind = async () => {
    setProblem(null);
    try {
      const r = await remind({ schoolId, studentId }).unwrap();
      toast(`Reminder sent to ${r.sentTo} for ${r.count} ${r.count === 1 ? 'paper' : 'papers'}`);
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
      {data && (
        <div className={styles.stack}>
          {data.uploadReason && !data.can.upload && <Alert tone="info">{data.uploadReason}</Alert>}
          {data.can.upload && !data.can.verify && data.verifyReason && <Alert tone="info">{data.verifyReason}</Alert>}
          {problem && <Alert tone="danger">{problem}</Alert>}
          {data.missing === 0 && data.items.length > 0 && data.items.every((i) => i.status === 'verified' || !i.required) && <Alert tone="success">All papers are in and verified.</Alert>}

          {data.can.remind && (
            <div>
              <Button
                variant="secondary"
                iconLeft={<BellRing size={16} aria-hidden="true" />}
                onClick={() => void onRemind()}
                loading={reminding.isLoading}
                disabled={data.missing === 0}
                title={data.missing === 0 ? 'Nothing is missing' : undefined}
              >
                Remind parent
              </Button>
              {data.missing > 0 && <p className={styles.small}>Please submit these documents for {studentName}: {data.items.filter((i) => i.required && i.status === 'missing').map((i) => i.label).join(', ')}.</p>}
            </div>
          )}

          <div className={styles.wideTableOnly}>
            <DataTable
              caption="Documents"
              rows={data.items}
              rowKey={(i) => i.type}
              columns={
                [
                  {
                    key: 'doc',
                    header: 'Document',
                    cell: (i) => (
                      <span className={styles.docName}>
                        <strong>{i.label}</strong>
                        <span className={styles.docMeta}>{i.required ? i.why : 'Kept from before. Not needed now.'}</span>
                      </span>
                    ),
                  },
                  { key: 'status', header: 'Status', cell: (i) => <Badge tone={TONE[i.status]}>{STUDENT_DOC_STATUS_LABELS[i.status]}</Badge> },
                  { key: 'file', header: 'File', cell: (i) => <FileCell item={i} /> },
                  {
                    key: 'actions',
                    header: 'Actions',
                    cell: (i) => (
                      <RowActions item={i} can={data.can} busy={busy} verifyReason={data.verifyReason} onFile={onFile} onVerify={onVerify} onNotMatching={setNotMatching} />
                    ),
                  },
                ] satisfies Column<StudentDocItemDto>[]
              }
            />
          </div>
          <div className={cn(styles.wideCardsOnly)}>
            {data.items.map((i) => (
              <div key={i.type} className={styles.itemCard}>
                <span className={styles.itemHead}>
                  <span className={styles.docName}>
                    <strong>{i.label}</strong>
                    <span className={styles.docMeta}>{i.required ? i.why : 'Kept from before. Not needed now.'}</span>
                  </span>
                  <Badge tone={TONE[i.status]}>{STUDENT_DOC_STATUS_LABELS[i.status]}</Badge>
                </span>
                <FileCell item={i} />
                <RowActions item={i} can={data.can} busy={busy} verifyReason={data.verifyReason} onFile={onFile} onVerify={onVerify} onNotMatching={setNotMatching} />
              </div>
            ))}
          </div>

          {notMatching && <NotMatchingModal schoolId={schoolId} studentId={studentId} item={notMatching} onClose={() => setNotMatching(null)} />}
        </div>
      )}
    </QueryState>
  );
}

function FileCell({ item }: { item: StudentDocItemDto }) {
  if (!item.fileName) return <span className={styles.docMeta}>Nothing uploaded</span>;
  return (
    <span className={styles.docName}>
      <span className={styles.inline}>
        <FileText size={16} aria-hidden="true" />
        {item.fileName}
        {item.size !== null && <span className={styles.docMeta}>{formatFileSize(item.size)}</span>}
      </span>
      <span className={styles.docMeta}>
        Version {item.version ?? 1}
        {item.previousVersions > 0 ? ` (${item.previousVersions} earlier kept)` : ''} · Uploaded by {item.uploadedBy ?? 'unknown'}
        {item.uploadedAt ? ` on ${formatDate(item.uploadedAt)}` : ''}
      </span>
      {item.verifiedBy && (
        <span className={styles.docMeta}>
          Verified by {item.verifiedBy}
          {item.verifiedAt ? ` on ${formatDate(item.verifiedAt)}` : ''}
        </span>
      )}
    </span>
  );
}

interface RowActionsProps {
  item: StudentDocItemDto;
  can: { upload: boolean; verify: boolean };
  busy: boolean;
  verifyReason: string | null;
  onFile: (item: StudentDocItemDto, file: File) => void;
  onVerify: (item: StudentDocItemDto) => void;
  onNotMatching: (item: StudentDocItemDto) => void;
}

function RowActions({ item, can, busy, verifyReason, onFile, onVerify, onNotMatching }: RowActionsProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <span className={styles.rowActions}>
      {can.upload && (
        <>
          <input
            ref={input}
            type="file"
            accept={STUDENT_DOC_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-label={`Choose the file for ${item.label}`}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(item, file);
              e.target.value = '';
            }}
          />
          <Button size="sm" variant="secondary" iconLeft={<Upload size={16} aria-hidden="true" />} onClick={() => input.current?.click()} disabled={busy} aria-label={`${item.status === 'missing' ? 'Upload' : 'Replace'} ${item.label}`}>
            {item.status === 'missing' ? 'Upload' : 'Replace'}
          </Button>
        </>
      )}
      {item.status === 'uploaded' && (
        <>
          <Button
            size="sm"
            iconLeft={<CheckCircle2 size={16} aria-hidden="true" />}
            onClick={() => onVerify(item)}
            disabled={!can.verify || busy}
            title={can.verify ? undefined : (verifyReason ?? undefined)}
            aria-label={`Verify ${item.label}`}
          >
            Verify
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNotMatching(item)} disabled={!can.verify || busy} title={can.verify ? undefined : (verifyReason ?? undefined)} aria-label={`Mark ${item.label} as not matching the original`}>
            Not matching
          </Button>
        </>
      )}
    </span>
  );
}

function NotMatchingModal({ schoolId, studentId, item, onClose }: { schoolId: string; studentId: string; item: StudentDocItemDto; onClose: () => void }) {
  const toast = useToast();
  const [review, { isLoading }] = useReviewStudentDocumentMutation();
  const [remark, setRemark] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async () => {
    setFormError(null);
    if (remark.trim().length < 3) {
      setError('Write what does not match the original');
      return;
    }
    setError(undefined);
    try {
      await review({ schoolId, studentId, body: { type: item.type, decision: 'not_matching', remark: remark.trim() } }).unwrap();
      toast(`${item.label} sent back to Missing`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.remark) setError(fields.remark);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Does not match the original"
      description={`${item.label}: the file goes back to Missing and the parent is asked again.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form="student-doc-remark-form" loading={isLoading}>
            Send back
          </Button>
        </div>
      }
    >
      <Form
        id="student-doc-remark-form"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <TextField label="What does not match" required value={remark} onChange={(e) => setRemark(e.target.value)} error={error} maxLength={200} />
        </div>
      </Form>
    </Modal>
  );
}
