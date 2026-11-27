import { ReceiptText, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { CollectStudentDto, PayInput, PayLineDto } from '@/api/dto/collection';
import { collectionApi, useCollectPaymentMutation, useGetCollectStudentQuery, usePreviewPaymentMutation } from '@/api/endpoints/collection';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Avatar, Button, ButtonLink, Card, EmptyState, PageHeader, Switch, TextField, useToast } from '@/components/ui';
import { rupeeText } from '@/domain/fees';
import { selectSession } from '@/features/session/sessionSlice';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import {
  coverText,
  deskLines,
  EMPTY_MONEY,
  groupViews,
  moneyErrors,
  newKey,
  parsePay,
  payText,
  pickAll,
  pickAmount,
  pickUpTo,
  rebasePicks,
  receiptsSentence,
  totalsOf,
  viewsOf,
  collectLabel,
  type MoneyForm,
  type Picks,
} from '../collectModel';
import { CollectFamily } from '../parts/CollectFamily';
import { CollectLines, CollectQuick, type ChildBlock } from '../parts/CollectLines';
import { CollectSearch } from '../parts/CollectSearch';
import { CollectSummary } from '../parts/CollectSummary';
import { receiptPath } from '../parts/ReceiptBits';
import { istDay } from '../parts/today';
import styles from '../fees.module.css';
import collect from '../collect.module.css';

/** Flow 12a, screen 2: find a student, pick what is being paid, take the money and issue the receipt. */
export function CollectPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Collect fees');
  const [params] = useSearchParams();
  const fixed = params.get('student') ?? '';
  const [chosen, setChosen] = useState('');
  const studentId = fixed || chosen;
  return (
    <div className={styles.page}>
      <PageHeader title="Collect fees" subtitle="Find a student, pick what is being paid and take the money." />
      {studentId ? <CollectDesk key={studentId} schoolId={schoolId} studentId={studentId} fixed={!!fixed} onChange={() => setChosen('')} /> : <CollectSearch schoolId={schoolId} onPick={(h) => setChosen(h.id)} />}
    </div>
  );
}

function CollectDesk({ schoolId, studentId, fixed, onChange }: { schoolId: string; studentId: string; fixed: boolean; onChange: () => void }) {
  const { data, isLoading, error, refetch } = useGetCollectStudentQuery({ schoolId, studentId });
  // a role that cannot collect sees the server's message as the page body
  if (errorCode(error) === 'NOT_ALLOWED') return <Alert tone="warning">{errorMessage(error)}</Alert>;
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
      {data && <CollectBoard schoolId={schoolId} student={data} fixed={fixed} onChange={onChange} reload={() => refetch().unwrap()} />}
    </QueryState>
  );
}

interface SibState {
  status: 'loading' | 'ready' | 'error';
  dto?: CollectStudentDto;
  message?: string;
}

interface Notice {
  tone: 'danger' | 'warning';
  text: string;
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

interface BoardProps {
  schoolId: string;
  student: CollectStudentDto;
  fixed: boolean;
  onChange: () => void;
  reload: () => Promise<CollectStudentDto>;
}

function CollectBoard({ schoolId, student, fixed, onChange, reload }: BoardProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const cashier = useAppSelector(selectSession)?.user.name ?? '';
  const now = useNow();
  const today = istDay(now);
  // the lazy variant of the student query is not exported as a named hook, so it is taken from the endpoint
  const [loadChild] = collectionApi.endpoints.getCollectStudent.useLazyQuery();
  const [previewPayment] = usePreviewPaymentMutation();
  const [collectPayment, { isLoading: submitting }] = useCollectPaymentMutation();

  const [picks, setPicks] = useState<Picks>({});
  const [upTo, setUpTo] = useState('');
  const [amountText, setAmountText] = useState('');
  const [useCredit, setUseCredit] = useState(true);
  const [familyOn, setFamilyOn] = useState(false);
  const [sibs, setSibs] = useState<Record<string, SibState>>({});
  const [form, setForm] = useState<MoneyForm>(EMPTY_MONEY);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [previewState, setPreviewState] = useState<{ sig: string; text?: string; error?: string } | null>(null);
  const keyRef = useRef<{ sig: string; key: string } | null>(null);
  const inFlight = useRef(false);

  /* ---------- what is on screen ---------- */

  const readySibs = Object.values(sibs).flatMap((s) => (s.status === 'ready' && s.dto ? [s.dto] : []));
  const payable = [student, ...readySibs].filter((c) => c.canCollect);
  const lines = deskLines(payable);
  const views = viewsOf(lines, picks);
  const family = payable.length > 1;
  const totalCredit = payable.reduce((s, c) => s + c.credit, 0);
  const creditOn = useCredit && totalCredit > 0;
  const totals = totalsOf(views, payable.map((c) => ({ id: c.id, name: c.name, credit: c.credit })), creditOn);
  const takesMoney = totals.count === 0 || totals.received > 0;

  const typedAmount = amountText ? parsePay(amountText) : null;
  const spread = typedAmount ? pickAmount(lines, typedAmount) : null;
  const amountError = !amountText ? undefined : !typedAmount ? 'Enter an amount.' : spread && spread.left > 0 ? `Pay no more than ${rupeeText(totals.balance)}.` : undefined;
  const covers = spread ? spread.covers.map((c) => coverText(c, family)) : [];

  const clientErrors = moneyErrors(form, takesMoney, today, totals.received);
  const errors: FormErrors = submitted ? { ...clientErrors, ...serverErrors } : serverErrors;

  /* ---------- changes ---------- */

  const touched = () => {
    setServerErrors({});
    setNotice(null);
  };
  const resetShortcuts = () => {
    setUpTo('');
    setAmountText('');
  };
  const onForm = (patch: Partial<MoneyForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    touched();
  };

  const onTickMany = (ids: string[], on: boolean) => {
    setPicks((p) => {
      const next = { ...p };
      for (const id of ids) {
        const line = lines.find((l) => l.itemId === id);
        if (on && line) next[id] = { text: payText(line.balance), seen: line.balance };
        else delete next[id];
      }
      return next;
    });
    resetShortcuts();
    touched();
  };
  const onText = (id: string, text: string) => {
    const line = lines.find((l) => l.itemId === id);
    setPicks((p) => ({ ...p, [id]: { text, seen: p[id]?.seen ?? line?.balance ?? 0 } }));
    resetShortcuts();
    touched();
  };
  const onUpTo = (no: number) => {
    setPicks(pickUpTo(lines, no));
    setUpTo(String(no));
    setAmountText('');
    touched();
  };
  const onAll = () => {
    setPicks(pickAll(lines));
    resetShortcuts();
    touched();
  };
  const onClear = () => {
    setPicks({});
    resetShortcuts();
    touched();
  };
  const onAmount = (text: string) => {
    setAmountText(text);
    setUpTo('');
    const paise = text ? parsePay(text) : null;
    setPicks(paise ? pickAmount(lines, paise).picks : {});
    touched();
  };
  const onCancel = () => {
    onClear();
    setSubmitted(false);
    setForm((f) => ({ ...f, tendered: '' }));
  };

  /* ---------- brothers and sisters ---------- */

  const fetchSibling = (id: string) => {
    setSibs((s) => ({ ...s, [id]: { status: 'loading' } }));
    loadChild({ schoolId, studentId: id }, false)
      .unwrap()
      .then((dto) => setSibs((s) => (id in s ? { ...s, [id]: { status: 'ready', dto } } : s)))
      .catch((e: unknown) => setSibs((s) => (id in s ? { ...s, [id]: { status: 'error', message: errorMessage(e) } } : s)));
  };
  const dropChildren = (ids: string[]) => {
    const gone = new Set(ids.flatMap((id) => sibs[id]?.dto?.lines.map((l) => l.itemId) ?? []));
    setPicks((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !gone.has(k))));
    setSibs((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !ids.includes(k))));
  };
  const onSelectSibling = (id: string, on: boolean) => {
    if (on) fetchSibling(id);
    else dropChildren([id]);
    resetShortcuts();
    touched();
  };
  const onToggleFamily = (on: boolean) => {
    setFamilyOn(on);
    if (!on) dropChildren(Object.keys(sibs));
    resetShortcuts();
    touched();
  };

  /* ---------- receipts preview (after a short pause) ---------- */

  const previewLines: PayLineDto[] = views.filter((v) => v.ticked && v.pay !== null && !v.over).map((v) => ({ itemId: v.line.itemId, pay: v.pay ?? 0, balance: v.line.balance }));
  const previewSig = totals.count > 0 && previewLines.length === totals.count ? JSON.stringify([previewLines, creditOn]) : '';
  useEffect(() => {
    if (!previewSig) return;
    let live = true;
    const t = setTimeout(() => {
      previewPayment({ schoolId, lines: previewLines, useCredit: creditOn })
        .unwrap()
        .then((r) => live && setPreviewState({ sig: previewSig, text: receiptsSentence(r, family) }))
        .catch((e: unknown) => live && setPreviewState({ sig: previewSig, error: errorMessage(e) }));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewSig]);
  const previewNow = previewState && previewState.sig === previewSig ? previewState : null;

  /* ---------- collect ---------- */

  /** Loads the child and the chosen brothers and sisters again, keeps what was typed, and takes the new balances. */
  const refreshAll = async () => {
    const fresh = [await reload()];
    for (const id of Object.keys(sibs)) {
      try {
        const dto = await loadChild({ schoolId, studentId: id }, false).unwrap();
        fresh.push(dto);
        setSibs((s) => (id in s ? { ...s, [id]: { status: 'ready', dto } } : s));
      } catch {
        // the old lines stay; the next Collect tells the truth
      }
    }
    const balances = new Map(fresh.flatMap((d) => d.lines.map((l): [string, number] => [l.itemId, l.balance])));
    setPicks((p) => rebasePicks(p, balances));
    resetShortcuts();
  };

  const keyFor = (sig: string): string => {
    if (keyRef.current?.sig !== sig) keyRef.current = { sig, key: newKey() };
    return keyRef.current.key;
  };

  const submit = async () => {
    if (inFlight.current) return;
    setSubmitted(true);
    setNotice(null);
    setServerErrors({});
    const ticked = views.filter((v) => v.ticked);
    const lineProblem = ticked.some((v) => v.over || v.missing);
    if (ticked.length === 0 || lineProblem || amountError || Object.keys(clientErrors).length > 0) {
      focusFirstError();
      return;
    }
    const mode = takesMoney ? form.mode : 'Cash';
    const reference = takesMoney && mode !== 'Cash' && mode !== 'Cheque' ? form.reference.trim() : '';
    const body: Omit<PayInput, 'key'> = {
      lines: ticked.map((v) => ({ itemId: v.line.itemId, pay: v.pay ?? 0, balance: v.line.balance })),
      mode,
      useCredit: creditOn,
      ...(reference ? { reference } : {}),
      ...(form.remark.trim() ? { remark: form.remark.trim() } : {}),
      ...(takesMoney && mode === 'Cheque' ? { cheque: { number: form.chequeNumber.trim(), bank: form.bank.trim(), date: form.chequeDate } } : {}),
    };
    // the same payment keeps its key (a double click or a retry); any change of what is paid makes a new one
    const key = keyFor(JSON.stringify([body.lines, body.mode, body.reference, body.cheque, body.useCredit]));
    inFlight.current = true;
    try {
      const r = await collectPayment({ schoolId, body: { ...body, key } }).unwrap();
      const first = r.receipts[0];
      toast(first ? `Receipt ${first.no} issued.` : 'Payment recorded.');
      if (first) navigate(receiptPath(schoolId, first.id));
    } catch (e) {
      const code = errorCode(e);
      const fields = serverFields(e);
      if (code === 'STALE_BALANCE') {
        setNotice({ tone: 'warning', text: errorMessage(e) });
        await refreshAll().catch(() => undefined);
      } else if (fields) {
        setServerErrors(fields);
        if (fields.lines || !Object.keys(fields).some((k) => ['reference', 'chequeNumber', 'bank', 'chequeDate', 'remark'].includes(k))) setNotice({ tone: 'danger', text: errorMessage(e) });
        focusFirstError();
      } else {
        setNotice({ tone: 'danger', text: errorMessage(e) });
        // a day or a year closed in the meantime: load the screen again so it shows the lock
        if (code === 'DAY_CLOSED' || code === 'YEAR_CLOSED') await refreshAll().catch(() => undefined);
      }
    } finally {
      inFlight.current = false;
    }
  };

  /* ---------- screen ---------- */

  const blocks: ChildBlock[] = [
    { id: student.id, name: student.name, status: 'ready', groups: groupViews(views.filter((v) => v.line.studentId === student.id)) },
    ...Object.entries(sibs).map(([id, s]): ChildBlock => {
      const name = student.siblings.find((x) => x.id === id)?.name ?? s.dto?.name ?? 'Brother or sister';
      const ready = s.status === 'ready' && s.dto;
      return {
        id,
        name,
        status: s.status,
        ...(s.message ? { message: s.message } : {}),
        ...(ready && !s.dto?.canCollect ? { reason: s.dto?.reason ?? 'Fees cannot be collected for this child.' } : {}),
        groups: groupViews(views.filter((v) => v.line.studentId === id)),
        onRetry: () => fetchSibling(id),
      };
    }),
  ];
  const nothingAtAll = lines.length === 0 && Object.keys(sibs).length === 0;
  const showSide = student.canCollect && !nothingAtAll;

  const goToMoney = () => {
    const mode = document.getElementById('collect-mode');
    if (mode) mode.focus();
    else document.getElementById('collect-summary')?.scrollIntoView({ block: 'start' });
  };

  const header = (
    <Card icon={UserRound} tone="accent" title="Student">
      <div className={styles.stack}>
        {fixed && <TextField label="Student" value={student.name} readOnly disabled helper="Fixed, because you opened this from the student's fees." />}
        <div className={collect.ident}>
          <Avatar name={student.name} size="lg" />
          <div className={collect.identText}>
            <strong className={collect.identName}>{student.name}</strong>
            <span className={styles.small}>{`${student.className} · Admission no. ${student.admissionNo}`}</span>
            <span className={styles.small}>{`Parent: ${student.parent}`}</span>
          </div>
          <dl className={collect.identDue}>
            <dt>Total due</dt>
            <dd className="tabular">{formatPaise(student.balance)}</dd>
            {student.credit > 0 && <dd className={styles.small}>{`Credit ${formatPaise(student.credit)}`}</dd>}
          </dl>
        </div>
        <div className={collect.identActions}>
          {!fixed && (
            <Button size="sm" variant="ghost" onClick={onChange} disabled={submitting}>
              Change student
            </Button>
          )}
          <ButtonLink size="sm" variant="secondary" to={`/schools/${schoolId}/students/${student.id}?tab=fees`}>
            View ledger
          </ButtonLink>
        </div>
        {student.banners.map((b) => (
          <Alert key={b.text} tone={b.tone}>
            {b.text}
          </Alert>
        ))}
        {!student.canCollect && student.reason && <Alert tone="warning">{student.reason}</Alert>}
      </div>
    </Card>
  );

  const dues = nothingAtAll ? (
    <Card icon={ReceiptText} tone="warning" title="Dues">
      <EmptyState title="Nothing is due.">There are no open fee lines for this student.</EmptyState>
    </Card>
  ) : (
    <Card icon={ReceiptText} tone="warning" title="Dues">
      <div className={styles.stack}>
        <CollectQuick
          upTo={student.upTo}
          upToValue={upTo}
          amountText={amountText}
          amountError={amountError}
          covers={covers}
          onUpTo={onUpTo}
          onAll={onAll}
          onClear={onClear}
          onAmount={onAmount}
        />
        {totalCredit > 0 && <Switch label={`Use ${rupeeText(totalCredit)} credit`} checked={useCredit} onChange={(e) => { setUseCredit(e.target.checked); touched(); }} helper="Taken from the first lines you pay, never more than the total." />}
        <CollectLines blocks={blocks} family={family || Object.keys(sibs).length > 0} submitted={submitted} onTickMany={onTickMany} onText={onText} />
      </div>
    </Card>
  );

  const body = (
    <>
      <div className={collect.main}>
        {header}
        {student.canCollect && student.siblings.length > 0 && <CollectFamily siblings={student.siblings} on={familyOn} selected={Object.keys(sibs)} onToggle={onToggleFamily} onSelect={onSelectSibling} />}
        {student.canCollect && dues}
        {showSide && totals.count > 0 && (
          <div className={collect.miniBar}>
            <span className={collect.miniText}>
              <span className={styles.small}>Total to collect</span>
              <span className={collect.miniTotal}>{formatPaise(totals.total)}</span>
            </span>
            <Button onClick={goToMoney}>{collectLabel(totals) === 'Pay from credit' ? 'Review' : 'Take the money'}</Button>
          </div>
        )}
      </div>
      {showSide && (
        <div className={collect.side}>
          <CollectSummary
            form={form}
            errors={errors}
            totals={totals}
            family={family}
            notice={notice}
            preview={{ text: previewNow?.text ?? null, error: previewNow?.error ?? null, loading: !!previewSig && !previewNow }}
            now={now}
            cashier={cashier}
            submitting={submitting}
            onChange={onForm}
            onSubmit={() => void submit()}
            onCancel={onCancel}
          />
        </div>
      )}
    </>
  );

  return showSide ? <div className={collect.layout}>{body}</div> : body;
}
