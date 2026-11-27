import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { PublicDocDto } from '@/api/dto/admissions';
import { useGetPublicApplicationQuery, useUploadPublicDocMutation } from '@/api/endpoints/admissions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, ButtonLink, ProgressBar, type BadgeTone } from '@/components/ui';
import type { AppDocStatus } from '@/domain/admissions';
import { useDocumentTitle } from '@/lib/hooks';
import { UploadButton } from '../parts/UploadButton';
import { PublicShell } from './PublicShell';
import styles from '../admissions.module.css';

const TONE: Record<AppDocStatus, BadgeTone> = { missing: 'neutral', uploaded: 'info', verified: 'success', rejected: 'danger' };

/** Flow 10, screen 19: a parent sees which papers the school needs and uploads photos from the phone. No sign in; the link is the key. */
export function PublicDocumentsPage() {
  const { token = '' } = useParams();
  useDocumentTitle('Documents needed');
  const { data, isLoading, error, refetch } = useGetPublicApplicationQuery(token);
  const [upload] = useUploadPublicDocMutation();
  const [busy, setBusy] = useState<string | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});

  const send = async (d: PublicDocDto, file: File) => {
    setProblems((p) => ({ ...p, [d.id]: '' }));
    setBusy(d.id);
    try {
      await upload({ token, docId: d.id, body: { fileName: file.name, size: file.size } }).unwrap();
    } catch (e) {
      setProblems((p) => ({ ...p, [d.id]: errorMessage(e) }));
    } finally {
      setBusy(null);
    }
  };

  const invalid = error ? errorCode(error) === 'LINK_INVALID' : false;
  const total = data?.documents.filter((d) => d.mandatory).length ?? 0;
  const done = data ? data.documents.filter((d) => d.mandatory && (d.status === 'uploaded' || d.status === 'verified')).length : 0;

  return (
    <PublicShell school={data?.schoolName} title="Documents needed" subtitle={data ? `${data.childName} · ${data.classLabel} · Application ${data.number}` : undefined}>
      <QueryState loading={isLoading} error={invalid ? null : error} retry={() => void refetch()} lines={6}>
        {invalid && <Alert tone="danger">This link is not valid. Ask the school for a new link.</Alert>}
        {data && (
          <>
            {!data.uploadOpen && <Alert tone="info">{data.statusText || 'The school is not taking papers for this application now.'}</Alert>}
            {data.uploadOpen && data.documentsLeft === 0 && (
              <Alert tone="success" title="All papers are uploaded">
                <span className={styles.inline}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  The school will check them and tell you if anything is needed.
                </span>
              </Alert>
            )}
            {data.uploadOpen && data.documentsLeft > 0 && (
              <Alert tone="warning">
                {data.documentsLeft} required {data.documentsLeft === 1 ? 'paper is' : 'papers are'} still to upload.
              </Alert>
            )}
            <div className={styles.stackTight}>
              <ProgressBar value={done} max={Math.max(total, 1)} label="Required papers uploaded" tone="success" />
              <span className={styles.small}>
                {done} of {total} required papers uploaded
              </span>
            </div>
            <ul className={styles.parentList}>
              {data.documents.map((d) => (
                <li key={d.id} className={styles.parentRow}>
                  <div className={styles.docTop}>
                    <span className={styles.docName}>
                      <strong>{d.label}</strong>
                      <span className={styles.docMeta}>{d.mandatory ? 'Required' : 'Optional'}</span>
                    </span>
                    <Badge tone={TONE[d.status]}>{d.statusLabel}</Badge>
                  </div>
                  {d.fileName && <span className={styles.docMeta}>{d.fileName}</span>}
                  {d.status === 'rejected' && d.rejectReason && <Alert tone="danger">Rejected: {d.rejectReason}</Alert>}
                  {d.status === 'verified' && <span className={styles.docMeta}>The school has checked this paper. It cannot be replaced.</span>}
                  {problems[d.id] && <Alert tone="danger">{problems[d.id]}</Alert>}
                  {d.canUpload && (
                    <UploadButton
                      paper={d.label}
                      label={d.status === 'missing' ? 'Upload' : 'Upload again'}
                      variant={d.status === 'missing' || d.status === 'rejected' ? 'primary' : 'secondary'}
                      fullWidth
                      loading={busy === d.id}
                      disabled={busy !== null}
                      onFile={(f) => void send(d, f)}
                      onProblem={(m) => setProblems((p) => ({ ...p, [d.id]: m }))}
                    />
                  )}
                </li>
              ))}
            </ul>
            <p className={styles.small}>JPG, PNG or PDF, up to 5 MB each. You can take a photo with your phone camera.</p>
            {data.offer && (
              <ButtonLink to={`/admission/offer/${token}`} variant="secondary" fullWidth>
                See the admission offer
              </ButtonLink>
            )}
          </>
        )}
      </QueryState>
    </PublicShell>
  );
}
