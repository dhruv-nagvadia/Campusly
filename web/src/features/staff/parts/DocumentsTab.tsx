import { FilePlus, FileText } from 'lucide-react';
import { useState } from 'react';
import type { StaffDocumentDto } from '@/api/dto/staff';
import { useDeleteStaffDocumentMutation, useGetStaffDocumentsQuery } from '@/api/endpoints/staff';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, EmptyState, type BadgeTone } from '@/components/ui';
import { DOCUMENT_STATUS_LABELS, type StaffDocumentStatus } from '@/domain/staff';
import { formatDate, formatFileSize } from '@/lib/format';
import styles from '../staff.module.css';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { DocumentDrawer } from './DocumentDrawer';

const TONE: Record<StaffDocumentStatus, BadgeTone> = { ok: 'success', expiring: 'warning', expired: 'danger', missing: 'danger' };

interface DocumentsTabProps {
  schoolId: string;
  staffId: string;
  staffName: string;
}

/** Flow 5, screen 9: Documents of one person. Police verification is flagged when the designation needs it and none is on file. */
export function DocumentsTab({ schoolId, staffId, staffName }: DocumentsTabProps) {
  const { data, isLoading, error, refetch } = useGetStaffDocumentsQuery({ schoolId, staffId });
  const [remove] = useDeleteStaffDocumentMutation();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<StaffDocumentDto | null>(null);

  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={4}>
      {data && (
        <div className={styles.stack}>
          {data.missing && (
            <Alert
              tone="warning"
              title="Police verification is missing"
              action={
                data.can.upload ? (
                  <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
                    Add it
                  </Button>
                ) : undefined
              }
            >
              A {data.missing.designation} needs a police verification certificate on file.
            </Alert>
          )}
          {data.can.upload && (
            <div>
              <Button iconLeft={<FilePlus size={16} aria-hidden="true" />} onClick={() => setAdding(true)}>
                Add document
              </Button>
            </div>
          )}
          {data.items.length === 0 ? (
            <EmptyState icon={FileText} title="No documents yet.">
              {data.can.upload ? 'Add an ID proof, qualification certificate or police verification.' : 'Nothing has been added for this person.'}
            </EmptyState>
          ) : (
            <div>
              {data.items.map((d) => (
                <div key={d.id} className={styles.docRow}>
                  <div className={styles.itemHead}>
                    <span className={styles.docName}>
                      <strong>{d.typeLabel}</strong>
                      <span className={styles.docMeta}>
                        {d.fileName} · {formatFileSize(d.size)}
                      </span>
                    </span>
                    <Badge tone={TONE[d.status]}>{DOCUMENT_STATUS_LABELS[d.status]}</Badge>
                  </div>
                  <span className={styles.docMeta}>
                    {d.issuedOn ? `Issued ${formatDate(d.issuedOn)}` : ''}
                    {d.issuedOn && d.validUntil ? ' · ' : ''}
                    {d.validUntil ? `Valid until ${formatDate(d.validUntil)}` : ''}
                  </span>
                  <span className={styles.docMeta}>
                    Added {formatDate(d.uploadedAt)} by {d.uploadedBy}
                    {d.remarks ? ` · ${d.remarks}` : ''}
                  </span>
                  {data.can.remove && (
                    <div>
                      <Button size="sm" variant="ghost" onClick={() => setRemoving(d)} aria-label={`Delete ${d.typeLabel} ${d.fileName}`}>
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {adding && <DocumentDrawer schoolId={schoolId} staffId={staffId} staffName={staffName} type={data.missing?.type} onClose={() => setAdding(false)} />}
          {removing && (
            <ConfirmDeleteModal
              title={`Delete ${removing.typeLabel}?`}
              body={`${removing.fileName} is removed from ${staffName}'s record. The deletion is logged.`}
              action="Delete document"
              done="Document deleted"
              onConfirm={() => remove({ schoolId, staffId, documentId: removing.id }).unwrap()}
              onClose={() => setRemoving(null)}
            />
          )}
        </div>
      )}
    </QueryState>
  );
}
