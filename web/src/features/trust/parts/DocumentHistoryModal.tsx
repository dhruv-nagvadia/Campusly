import type { DocumentStatus } from '@/domain/documents';
import { DOCUMENT_STATUS_LABELS } from '@/domain/documents';
import { useGetDocumentHistoryQuery } from '@/api/endpoints/trust';
import { Badge, Button, DataTable, Modal } from '@/components/ui';
import { formatDateTime, formatFileSize } from '@/lib/format';
import { QueryState } from '@/components/layout/QueryState';
import { STATUS_TONE } from './statusTone';
import styles from '../trust.module.css';

interface DocumentHistoryModalProps {
  typeKey: string;
  label: string;
  onClose: () => void;
}

/** Every file ever uploaded for one document, newest first. Replace never deletes the old file. */
export function DocumentHistoryModal({ typeKey, label, onClose }: DocumentHistoryModalProps) {
  const { data, isLoading, error, refetch } = useGetDocumentHistoryQuery(typeKey);
  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={`History: ${label}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={3}>
        <DataTable
          caption={`Files uploaded for ${label}`}
          rows={data ?? []}
          rowKey={(v) => `${v.fileName}-${v.uploadedAt}`}
          columns={[
            {
              key: 'file',
              header: 'File',
              cell: (v) => (
                <span className={styles.docName}>
                  {v.fileName}
                  <span className={styles.docMeta}>{formatFileSize(v.size)}</span>
                </span>
              ),
            },
            { key: 'when', header: 'Uploaded', cell: (v) => `${formatDateTime(v.uploadedAt)} by ${v.uploadedBy}` },
            {
              key: 'status',
              header: 'Status',
              cell: (v) => <Badge tone={STATUS_TONE[v.status as DocumentStatus]}>{v.current ? DOCUMENT_STATUS_LABELS[v.status] : 'Replaced'}</Badge>,
            },
          ]}
        />
      </QueryState>
    </Modal>
  );
}
