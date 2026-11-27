import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { DocumentDto } from '@/api/dto/trust';
import { useGetTrustDocumentsQuery, useOpenTrustDocumentMutation } from '@/api/endpoints/trust';
import { Alert, Badge, Button, Card, DataTable, PageHeader, ProgressBar, useToast, type Column } from '@/components/ui';
import { DOCUMENT_STATUS_LABELS, REGISTERED_AS_LABELS, type DocumentGroup } from '@/domain/documents';
import { formatDate, formatFileSize } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { DocumentHistoryModal } from '../parts/DocumentHistoryModal';
import { QueryState } from '@/components/layout/QueryState';
import { ReadOnlyBanner } from '../parts/ReadOnlyBanner';
import { STATUS_TONE } from '../parts/statusTone';
import { UploadDocumentDrawer } from '../parts/UploadDocumentDrawer';
import { useTrust } from '../useTrust';
import styles from '../trust.module.css';

/** Flow 3, screen 4: Trust documents. The list depends on how the Trust is registered. */
export function TrustDocumentsPage() {
  useDocumentTitle('Trust documents');
  const toast = useToast();
  const { caps } = useTrust();
  const { data, isLoading, error, refetch } = useGetTrustDocumentsQuery();
  const [open, { isLoading: opening }] = useOpenTrustDocumentMutation();
  const [uploading, setUploading] = useState<DocumentDto | null>(null);
  const [history, setHistory] = useState<DocumentDto | null>(null);

  const onOpen = async (doc: DocumentDto) => {
    try {
      await open(doc.typeKey).unwrap();
      toast('This demo does not keep file contents. A real link opens the file for 5 minutes and the view is logged.', 'info');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const actions = (doc: DocumentDto) => (
    <div className={styles.rowActions}>
      {caps.editSetup && doc.applies && (
        <Button size="sm" variant={doc.versions > 0 ? 'secondary' : 'primary'} onClick={() => setUploading(doc)}>
          {doc.versions > 0 ? 'Replace' : 'Upload'}
        </Button>
      )}
      {doc.versions > 0 && (
        <>
          <Button size="sm" variant="ghost" onClick={() => void onOpen(doc)} disabled={opening} aria-label={`Open ${doc.label}`}>
            Open
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setHistory(doc)} aria-label={`History of ${doc.label}`}>
            History
          </Button>
        </>
      )}
    </div>
  );

  const columns: Column<DocumentDto>[] = [
    {
      key: 'doc',
      header: 'Document',
      width: '28%',
      cell: (d) => (
        <span className={styles.docName}>
          <strong>{d.label}</strong>
          {d.hint && <span className={styles.docMeta}>{d.hint}</span>}
        </span>
      ),
    },
    {
      key: 'file',
      header: 'File',
      cell: (d) =>
        d.fileName ? (
          <span className={styles.docName}>
            {d.fileName}
            <span className={styles.docMeta}>{d.size ? formatFileSize(d.size) : ''}</span>
          </span>
        ) : (
          '-'
        ),
    },
    { key: 'on', header: 'Uploaded on', cell: (d) => (d.uploadedAt ? formatDate(d.uploadedAt) : '-') },
    { key: 'for', header: 'Needed for', cell: (d) => d.neededFor },
    { key: 'status', header: 'Status', cell: (d) => <StatusCell doc={d} /> },
    { key: 'actions', header: 'Actions', align: 'right', cell: actions },
  ];

  type Group = { id: DocumentGroup | 'notneeded'; title: string; items: DocumentDto[] };
  const groups: Group[] = data
    ? ([
        { id: 'common', title: 'Required for every Trust', items: data.items.filter((d) => d.applies && d.group === 'common') },
        {
          id: 'specific',
          title: data.registeredAs ? `For a ${REGISTERED_AS_LABELS[data.registeredAs]}` : 'For your kind of Trust',
          items: data.items.filter((d) => d.applies && d.group === 'specific'),
        },
        { id: 'option', title: 'Only if it applies', items: data.items.filter((d) => d.applies && d.group === 'option') },
        { id: 'notneeded', title: 'Not needed', items: data.items.filter((d) => !d.applies) },
      ] satisfies Group[]).filter((g) => g.items.length > 0)
    : [];

  return (
    <div className={styles.page}>
      <PageHeader title="Trust documents" subtitle="Kept once for the Trust. Reused for payment checks and audits." />
      <ReadOnlyBanner />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()}>
        {data && (
          <>
            <Card>
              <div className={styles.progress}>
                <div className={styles.progressRow}>
                  <strong>
                    {data.requiredUploaded} of {data.requiredTotal} required documents uploaded
                  </strong>
                  {data.requiredUploaded === data.requiredTotal && <Badge tone="success">All uploaded</Badge>}
                </div>
                <ProgressBar value={data.requiredUploaded} max={data.requiredTotal} label="Required documents uploaded" tone={data.requiredUploaded === data.requiredTotal ? 'success' : 'accent'} />
              </div>
            </Card>
            {!data.registeredAs && (
              <Alert tone="info" action={caps.editSetup ? <Link to="/trust/profile">Open Trust profile</Link> : undefined}>
                Choose how your Trust is registered to see the full list of documents.
              </Alert>
            )}
            {groups.map((g) => (
              <section key={g.id} className={styles.group} aria-labelledby={`grp-${g.id}`}>
                <h2 id={`grp-${g.id}`} className={styles.groupTitle}>
                  {g.title}
                </h2>
                {g.id === 'notneeded' && <p className={styles.muted}>These no longer apply to your kind of Trust. They are kept, not deleted.</p>}
                <div className={styles.tableOnly}>
                  <DataTable caption={g.title} columns={columns} rows={g.items} rowKey={(d) => d.typeKey} />
                </div>
                <div className={styles.cardsOnly}>
                  {g.items.map((d) => (
                    <article key={d.typeKey} className={styles.itemCard}>
                      <div className={styles.itemHead}>
                        <strong>{d.label}</strong>
                        <StatusBadge doc={d} />
                      </div>
                      {d.reason && <span className={styles.docMeta}>{d.reason}</span>}
                      {d.hint && <span className={styles.docMeta}>{d.hint}</span>}
                      <span className={styles.docMeta}>
                        {d.fileName ? `${d.fileName}, ${d.size ? formatFileSize(d.size) : ''}${d.uploadedAt ? `, uploaded ${formatDate(d.uploadedAt)}` : ''}` : `Needed for: ${d.neededFor}`}
                      </span>
                      {actions(d)}
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </QueryState>
      {uploading && <UploadDocumentDrawer doc={uploading} onClose={() => setUploading(null)} />}
      {history && <DocumentHistoryModal typeKey={history.typeKey} label={history.label} onClose={() => setHistory(null)} />}
    </div>
  );
}

function StatusBadge({ doc }: { doc: DocumentDto }) {
  return <Badge tone={STATUS_TONE[doc.status]}>{DOCUMENT_STATUS_LABELS[doc.status]}</Badge>;
}

function StatusCell({ doc }: { doc: DocumentDto }) {
  return (
    <span className={styles.docName}>
      <span>
        <StatusBadge doc={doc} />
      </span>
      {doc.reason && <span className={styles.docMeta}>{doc.reason}</span>}
    </span>
  );
}
