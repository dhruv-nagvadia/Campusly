import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ReceiptDto } from '@/api/dto/collection';
import { useGetReceiptQuery, usePrintReceiptMutation, useSendReceiptMutation } from '@/api/endpoints/collection';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, PageHeader, Skeleton, useToast } from '@/components/ui';
import { amountInWords } from '@/domain/collection';
import { formatDate, formatDateTime, formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { encodeQr, qrToSvg } from '@/lib/qr';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { CancelReceiptModal } from '../parts/CancelReceiptModal';
import { collectPath, receiptPath, ReceiptStatusBadge } from '../parts/ReceiptBits';
import { RefundDrawer } from '../parts/RefundDrawer';
import styles from '../receipt.module.css';
import feeStyles from '../fees.module.css';

/** Flow 12, screen 3: one receipt as the parent gets it. The sheet is also the print page (A5). Print, send, collect again, request cancel. */
export function ReceiptPage() {
  const { schoolId } = useSchoolArea();
  const { receiptId = '' } = useParams();
  const [params] = useSearchParams();
  const { data, isLoading, error, refetch } = useGetReceiptQuery({ schoolId, receiptId });
  useDocumentTitle(data ? `Receipt ${data.no}` : 'Receipt');
  const [printAll, setPrintAll] = useState(params.get('print') === 'all');
  const [cancelling, setCancelling] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [print] = usePrintReceiptMutation();
  const [send, { isLoading: sending }] = useSendReceiptMutation();
  const toast = useToast();
  const auto = useRef(params.get('print') === '1' || params.get('print') === 'all');

  // ?print=1 (from the Receipts list) opens the browser print dialog once the receipt is on screen
  useEffect(() => {
    if (!data || !auto.current) return;
    auto.current = false;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [data]);

  const doPrint = async (all = false) => {
    setPrintAll(all);
    await print({ schoolId, receiptId }).unwrap().catch(() => undefined);
    setTimeout(() => window.print(), all ? 500 : 0);
  };

  const doSend = async () => {
    try {
      const r = await send({ schoolId, receiptId }).unwrap();
      toast(`Sent to ${r.sentTo ?? 'the parent'}`);
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  const others = data?.samePayment ?? [];

  return (
    <div className={feeStyles.page}>
      <div className="no-print">
        <PageHeader
          title={data ? `Receipt ${data.no}` : 'Receipt'}
          breadcrumb={[{ label: 'Receipts', to: `/schools/${schoolId}/fees/receipts` }, { label: data?.no ?? 'Receipt' }]}
          actions={
            data && (
              <>
                {data.can.collect && (
                  <ButtonLink to={collectPath(schoolId, data.student.id)} variant="secondary">
                    Collect again
                  </ButtonLink>
                )}
                {data.can.refund && (
                  <Button variant="secondary" onClick={() => setRefunding(true)}>
                    Refund
                  </Button>
                )}
                <Button variant="secondary" loading={sending} onClick={() => void doSend()}>
                  Send to parent
                </Button>
                <Button onClick={() => void doPrint()}>Print</Button>
              </>
            )
          }
        />
      </div>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <div className={styles.layout}>
            <div className={styles.sheets}>
              <Sheet data={data} />
              {printAll && others.map((o) => <OtherSheet key={o.id} schoolId={schoolId} receiptId={o.id} />)}
            </div>
            <div className={`${styles.side} no-print`}>
              {data.can.cancelReason && !data.can.cancel && data.can.collect && <Alert tone="info">{data.can.cancelReason}</Alert>}
              {data.can.collect && (
                <Button variant="secondary" disabled={!data.can.cancel} title={data.can.cancel ? undefined : (data.can.cancelReason ?? undefined)} onClick={() => setCancelling(true)}>
                  Request cancel
                </Button>
              )}
              {others.length > 0 && (
                <Card title={`Part of payment: ${others.length + 1} receipts`}>
                  <div className={styles.strip}>
                    {others.map((o) => (
                      <Link key={o.id} to={receiptPath(schoolId, o.id)}>
                        {o.no}
                      </Link>
                    ))}
                    <Button size="sm" variant="secondary" onClick={() => void doPrint(true)}>
                      Print all
                    </Button>
                  </div>
                </Card>
              )}
              <Card title="History">
                <ul className={styles.history} aria-label="History of this receipt">
                  {data.history.map((h, i) => (
                    <li key={`${h.at}-${i}`}>
                      <strong>{h.text}</strong>
                      <span className={styles.small}>{`${formatDateTime(h.at)}${h.by ? ` · ${h.by}` : ''}`}</span>
                    </li>
                  ))}
                </ul>
              </Card>
              <Link to={`/schools/${schoolId}/students/${data.student.id}?tab=fees`}>Ledger of {data.student.name}</Link>
            </div>
          </div>
        )}
      </QueryState>
      {cancelling && <CancelReceiptModal schoolId={schoolId} receiptId={receiptId} onClose={() => setCancelling(false)} />}
      {refunding && data && <RefundDrawer schoolId={schoolId} studentId={data.student.id} onClose={() => setRefunding(false)} />}
    </div>
  );
}

function OtherSheet({ schoolId, receiptId }: { schoolId: string; receiptId: string }) {
  const { data } = useGetReceiptQuery({ schoolId, receiptId });
  return data ? <Sheet data={data} /> : <Skeleton lines={8} />;
}

/** The printed part. Tokens only; greys and one danger mark, so it prints well without colour. */
export function Sheet({ data }: { data: ReceiptDto }) {
  const qr = useMemo(() => {
    try {
      const link = `${window.location.origin}/receipt-check?no=${encodeURIComponent(data.no)}`;
      return `data:image/svg+xml;utf8,${encodeURIComponent(qrToSvg(encodeQr(link), { title: `Check receipt ${data.no}` }))}`;
    } catch {
      return null;
    }
  }, [data.no]);
  const cancelled = data.status === 'Cancelled';
  const fromCredit = data.total > 0 && data.creditUsed >= data.total;
  const cheque = data.cheque;
  const reference = cheque ? `Cheque ${cheque.number}, ${cheque.bank}, ${formatDate(cheque.date)}` : data.reference;

  return (
    <article className={styles.sheet} aria-label={`Receipt ${data.no}`}>
      {cancelled && <span className={styles.stamp}>CANCELLED</span>}
      <div className={styles.school}>
        <span className={styles.schoolName}>{data.school.name}</span>
        {data.school.address && <span className={styles.small}>{data.school.address}</span>}
        {data.school.phone && <span className={styles.small}>{data.school.phone}</span>}
      </div>
      <span className={styles.title}>Fee receipt</span>
      <p className={styles.small} style={{ textAlign: 'center' }}>{`Received for: ${data.accountHolder}`}</p>
      <div className={`${styles.marks} no-print`}>
        <ReceiptStatusBadge status={data.status} chequePending={data.chequePending} />
        {fromCredit && <Badge tone="info">Paid from credit</Badge>}
      </div>
      {(data.status === 'Cheque bounced' || data.chequePending) && (
        <p className={styles.small}>{data.status === 'Cheque bounced' ? 'Cheque bounced' : 'Cheque pending'}</p>
      )}
      <dl className={styles.facts}>
        <div>
          <dt>Receipt no.</dt>
          <dd>{data.no}</dd>
        </div>
        <div>
          <dt>Date and time</dt>
          <dd>{formatDateTime(data.at)}</dd>
        </div>
        <div>
          <dt>Mode</dt>
          <dd>{data.mode}</dd>
        </div>
        <div>
          <dt>Reference</dt>
          <dd>{reference || '-'}</dd>
        </div>
        <div className={styles.wide}>
          <dt>Student</dt>
          <dd>{`${data.student.name} · ${data.student.className} · Admission no. ${data.student.admissionNo}`}</dd>
        </div>
        <div>
          <dt>Parent</dt>
          <dd>{data.student.parent || '-'}</dd>
        </div>
        <div>
          <dt>Academic year</dt>
          <dd>{data.yearName}</dd>
        </div>
      </dl>
      <table className={styles.lines}>
        <caption className="sr-only">{`Lines of receipt ${data.no}`}</caption>
        <thead>
          <tr>
            <th scope="col">Fee head</th>
            <th scope="col">Period</th>
            <th scope="col" className={styles.money}>
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((l, i) => (
            <tr key={`${l.head}-${i}`}>
              <td>
                {l.head}
                {l.refunded > 0 && <div className={styles.refunded}>{`Refunded ${formatPaise(l.refunded)}`}</div>}
              </td>
              <td>{l.period}</td>
              <td className={styles.money}>{formatPaise(l.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2}>
              Total
            </th>
            <td className={styles.money}>{formatPaise(data.total)}</td>
          </tr>
        </tfoot>
      </table>
      <div className={styles.totals}>
        <span className={styles.words}>{`Total in words: ${data.totalWords || amountInWords(data.total)}`}</span>
        {data.creditUsed > 0 && (
          <div className={styles.totalRow}>
            <span>Credit used</span>
            <span>{formatPaise(data.creditUsed)}</span>
          </div>
        )}
        <div className={styles.totalRow}>
          <span>Balance after this receipt</span>
          <strong>{formatPaise(data.balanceAfter)}</strong>
        </div>
        {data.remark && <span className={styles.small}>{`Remark: ${data.remark}`}</span>}
      </div>
      {data.cancel && (
        <Alert tone={cancelled ? 'danger' : 'warning'}>
          {cancelled && data.cancel.decidedAt
            ? `Cancelled on ${formatDate(data.cancel.decidedAt)}. Request ${data.cancel.no}. Reason: ${data.cancel.reason}.`
            : data.cancel.approved === false
              ? `The cancel request ${data.cancel.no} was refused${data.cancel.note ? `: ${data.cancel.note}` : '.'}`
              : `A cancel request is waiting (${data.cancel.no}). Reason: ${data.cancel.reason}.`}
        </Alert>
      )}
      <div className={styles.foot}>
        <div className={feeStyles.stackTight}>
          <span>{`Collected by ${data.collectedBy}`}</span>
          <span className={styles.small}>Computer generated receipt. No signature required.</span>
        </div>
        {qr && <img className={styles.qr} src={qr} alt={`QR code to check receipt ${data.no}`} width={88} height={88} />}
      </div>
    </article>
  );
}
