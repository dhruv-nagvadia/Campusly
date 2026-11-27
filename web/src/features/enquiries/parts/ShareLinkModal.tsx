import { Copy, Download } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useGetShareLinkQuery } from '@/api/endpoints/enquiries';
import { Alert, Badge, Button, Modal, Skeleton, TextField, useToast } from '@/components/ui';
import { SHARE_CLOSED } from '@/domain/enquiries';
import { downloadText } from '@/features/staff/importFile';
import { encodeQr, qrToSvg, QrTooLongError, type QrCode } from '@/lib/qr';
import { linkTagSchema } from '@/lib/validationEnquiries';
import { errorMessage } from '@/api/dto/common';
import styles from '../enquiries.module.css';

interface ShareLinkModalProps {
  schoolId: string;
  onClose: () => void;
}

/** Flow 10, screen 5: the branch's enquiry link and QR code, with an optional source tag such as "hoarding". */
export function ShareLinkModal({ schoolId, onClose }: ShareLinkModalProps) {
  const toast = useToast();
  const [typed, setTyped] = useState('');
  const [tag, setTag] = useState('');
  const tagCheck = linkTagSchema.safeParse(typed);
  const tagError = tagCheck.success ? undefined : tagCheck.error.issues[0]?.message;

  // The link follows the tag after a short pause in typing, and only when the tag is valid.
  useEffect(() => {
    if (!tagCheck.success) return;
    const t = setTimeout(() => setTag(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed, tagCheck.success]);

  const { data, isLoading, isFetching, error, refetch } = useGetShareLinkQuery({ schoolId, tag });
  const link = data ? `${window.location.origin}${data.path}` : '';

  const qr = useMemo<{ code: QrCode } | { problem: string } | null>(() => {
    if (!link) return null;
    try {
      return { code: encodeQr(link) };
    } catch (e) {
      return { problem: e instanceof QrTooLongError ? 'This link is too long for a QR code. Use a shorter tag.' : 'The QR code could not be made. Copy the link instead.' };
    }
  }, [link]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Link copied');
    } catch {
      toast('Could not copy. Select the link and copy it by hand.');
    }
  };

  const download = () => {
    if (!qr || !('code' in qr) || !data) return;
    const name = `enquiry-qr-${data.schoolCode.toLowerCase()}${data.tag ? `-${data.tag.toLowerCase()}` : ''}.svg`;
    downloadText(name, qrToSvg(qr.code, { title: `Enquiry link for ${data.schoolName}`, pixels: 1024 }), 'image/svg+xml');
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Share enquiry link"
      description={data ? `One link and QR code for ${data.schoolName}. Parents open it on a phone, no sign in.` : undefined}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {isLoading && <Skeleton lines={5} />}
        {error && !data && (
          <Alert
            tone="danger"
            title="We could not load the link"
            action={
              <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                Try again
              </Button>
            }
          >
            {errorMessage(error)}
          </Alert>
        )}
        {data && (
          <>
            <div className={styles.inline}>
              <Badge tone={data.open ? 'success' : 'warning'}>{data.open ? 'Admissions are open' : 'Admissions are closed'}</Badge>
            </div>
            {!data.open && <Alert tone="warning">{SHARE_CLOSED}</Alert>}
            <TextField
              label="Source tag"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              maxLength={30}
              autoComplete="off"
              placeholder="hoarding"
              helper="Optional. Adds the tag to the link so the board shows where the enquiry came from. Letters, digits and dashes only."
              error={tagError}
            />
            <div className={styles.linkBox} aria-busy={isFetching} aria-label="Enquiry link" role="textbox" aria-readonly="true">
              {link}
            </div>
            {qr && 'code' in qr && (
              <div className={styles.qrBox}>
                <img
                  className={styles.qr}
                  alt={`QR code of the enquiry link for ${data.schoolName}`}
                  src={`data:image/svg+xml;utf8,${encodeURIComponent(qrToSvg(qr.code))}`}
                />
              </div>
            )}
            {qr && 'problem' in qr && <Alert tone="warning">{qr.problem}</Alert>}
            <div className={styles.pageActions}>
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={download} disabled={!qr || !('code' in qr)}>
                Download QR
              </Button>
              <Button iconLeft={<Copy size={16} aria-hidden="true" />} onClick={() => void copy()}>
                Copy link
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
