import { ChevronLeft, ChevronRight, UserX } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { MyProxiesDto, MyProxyDto } from '@/api/dto/substitutions';
import { useCannotTakeProxyMutation, useGetMyProxiesQuery } from '@/api/endpoints/substitutions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, IconButton, Modal, PageHeader, Radio, RadioGroup, TextField, useToast } from '@/components/ui';
import { CANNOT_TAKE_OTHER_MAX, CANNOT_TAKE_REASONS, proxiesText, type CannotTakeReason } from '@/domain/substitution';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { cannotTakeSchema } from '@/lib/validationSubstitution';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { registerPath } from '../../attendance/attendanceUi';
import { addDays } from '../../fees/parts/today';
import { focusFirstError, serverFields, zodErrors } from '../../students/forms';
import styles from '../myProxies.module.css';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "20 Oct". */
const shortDate = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''}`;

/** Flow 13e, screen E4: the periods I am asked to take, today and in the next two weeks, with "I cannot take this". */
export function MyProxiesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('My proxies');
  const [params, setParams] = useSearchParams();
  const raw = params.get('date');
  const date = raw && DATE_RE.test(raw) ? raw : undefined;
  const [flag, setFlag] = useState<MyProxyDto | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useGetMyProxiesQuery({ schoolId, ...(date ? { date } : {}) });

  const goDate = (next: string) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        if (data && next === data.firstDate) out.delete('date');
        else out.set('date', next);
        return out;
      },
      { replace: false },
    );

  return (
    <div className={styles.page}>
      <PageHeader title="My proxies" subtitle="Periods you are asked to take, today and in the next two weeks." />

      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={6}>
        {data &&
          (data.can.mine ? (
            <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
              {error && (
                <Alert
                  tone="danger"
                  title="We could not refresh this"
                  action={
                    <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                      Try again
                    </Button>
                  }
                >
                  {errorMessage(error)}
                </Alert>
              )}
              <DayPicker data={data} onDate={goDate} />
              <div className={styles.layout}>
                <div className={styles.summary}>
                  <Summary data={data} />
                </div>
                <div className={styles.lists}>
                  <Proxies schoolId={schoolId} data={data} onFlag={setFlag} />
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={UserX}
              title="You have no staff record in this school."
              actions={
                <ButtonLink to="/home" variant="secondary">
                  Back to Home
                </ButtonLink>
              }
            >
              My proxies is for people on the staff list. Ask HR if this looks wrong.
            </EmptyState>
          ))}
      </QueryState>

      {flag && <CannotTakeDialog schoolId={schoolId} proxy={flag} onClose={() => setFlag(null)} />}
    </div>
  );
}

/* ---------- day picker ---------- */

function DayPicker({ data, onDate }: { data: MyProxiesDto; onDate: (date: string) => void }) {
  const atFirst = data.date <= data.firstDate;
  const atLast = data.date >= data.lastDate;
  return (
    <div className={styles.picker}>
      <div className={styles.pickerRow}>
        <IconButton variant="secondary" label="Previous day" icon={<ChevronLeft size={20} />} disabled={atFirst} onClick={() => onDate(addDays(data.date, -1))} />
        <TextField
          className={styles.pickerDate}
          label="Day"
          type="date"
          value={data.date}
          min={data.firstDate}
          max={data.lastDate}
          onChange={(e) => {
            const v = e.target.value;
            if (DATE_RE.test(v) && v >= data.firstDate && v <= data.lastDate) onDate(v);
          }}
        />
        <IconButton variant="secondary" label="Next day" icon={<ChevronRight size={20} />} disabled={atLast} onClick={() => onDate(addDays(data.date, 1))} />
        <Button variant="secondary" disabled={atFirst} onClick={() => onDate(data.firstDate)}>
          Today
        </Button>
      </div>
      <p className={styles.small}>{`You can look from ${shortDate(data.firstDate)} to ${shortDate(data.lastDate)}. ${data.dateText}.`}</p>
    </div>
  );
}

/* ---------- summary ---------- */

function Summary({ data }: { data: MyProxiesDto }) {
  if (data.exempt) {
    return (
      <Card title="This week">
        <p className={styles.line}>You are exempt from proxies, so the office will not ask you to cover a period.</p>
      </Card>
    );
  }
  return (
    <Card title="This week">
      <div className={styles.stack}>
        <div className={styles.figureRow}>
          <span className={styles.figure}>{data.weekText}</span>
          <span className={styles.figureLabel}>proxies this week</span>
        </div>
        {data.weekCount >= data.weekLimit && <p className={styles.line}>{`You are at the weekly limit of ${data.weekLimit}.`}</p>}
        <p className={styles.muted}>{`${proxiesText(data.monthCount)} this month.`}</p>
      </div>
    </Card>
  );
}

/* ---------- the periods ---------- */

/** The proxies after the chosen day, one group per date. */
function groupByDate(items: MyProxyDto[]): { date: string; dateText: string; items: MyProxyDto[] }[] {
  const out: { date: string; dateText: string; items: MyProxyDto[] }[] = [];
  for (const p of items) {
    const last = out[out.length - 1];
    if (last && last.date === p.date) last.items.push(p);
    else out.push({ date: p.date, dateText: p.dateText, items: [p] });
  }
  return out;
}

function Proxies({ schoolId, data, onFlag }: { schoolId: string; data: MyProxiesDto; onFlag: (p: MyProxyDto) => void }) {
  const isToday = data.date === data.firstDate;
  const upcoming = groupByDate(data.upcoming);
  if (data.today.length === 0 && upcoming.length === 0) {
    return (
      <EmptyState title={isToday ? 'You have no proxies in the next two weeks.' : 'You have no proxies on or after this day.'}>
        When the office asks you to cover a period, it shows here and you are told.
      </EmptyState>
    );
  }
  return (
    <>
      <section className={styles.group} aria-labelledby="proxies-day">
        <h2 id="proxies-day" className={styles.groupTitle}>
          {isToday ? 'Today' : data.dateText}
        </h2>
        {data.today.length === 0 ? <p className={styles.muted}>{isToday ? 'You have no proxies today.' : 'You have no proxies on this day.'}</p> : <ProxyList schoolId={schoolId} items={data.today} today={data.firstDate} onFlag={onFlag} />}
      </section>
      {upcoming.length > 0 && (
        <section className={styles.group} aria-labelledby="proxies-coming">
          <h2 id="proxies-coming" className={styles.groupTitle}>
            Coming days
          </h2>
          {upcoming.map((g) => (
            <div key={g.date} className={styles.group}>
              <h3 className={styles.itemTitle}>{g.dateText}</h3>
              <ProxyList schoolId={schoolId} items={g.items} today={data.firstDate} onFlag={onFlag} />
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function ProxyList({ schoolId, items, today, onFlag }: { schoolId: string; items: MyProxyDto[]; today: string; onFlag: (p: MyProxyDto) => void }) {
  return (
    <ul className={styles.list}>
      {items.map((p) => (
        <ProxyCard key={p.substitutionId} schoolId={schoolId} proxy={p} today={today} onFlag={onFlag} />
      ))}
    </ul>
  );
}

function ProxyCard({ schoolId, proxy: p, today, onFlag }: { schoolId: string; proxy: MyProxyDto; today: string; onFlag: (p: MyProxyDto) => void }) {
  const name = `${p.period.divisionLabel}, ${p.period.slotText}`;
  const supervisor = p.period.cover !== null && p.period.cover !== 'Teacher';
  const needs = p.state === 'Needs attention';
  return (
    <li className={styles.item} aria-label={`${name}, ${p.period.timeText}, ${p.dateText}, covering for ${p.absentName}`}>
      <div className={styles.itemTop}>
        <p className={styles.itemTitle}>{`${name} · ${p.period.timeText}`}</p>
        <Badge tone={needs ? 'warning' : 'success'}>{needs ? 'Needs attention' : 'Assigned to you'}</Badge>
      </div>
      {p.period.subject && <p className={styles.line}>{p.period.subject}</p>}
      <p className={styles.line}>{`Covering for ${p.absentName} (${p.absentText})`}</p>
      {supervisor && <p className={styles.muted}>{`Cover type: ${p.period.cover}. You are named as the supervisor.`}</p>}
      {p.period.attention && <p className={styles.note}>{p.period.attention}</p>}
      {p.period.late && <p className={styles.muted}>Assigned after the period had started.</p>}
      {p.cannotTake && <p className={styles.muted}>{`You told the office you cannot take this (${p.cannotTake}). The office will pick someone else.`}</p>}
      {(p.canFlag || (p.marksRegister && p.date === today)) && (
        <div className={styles.actions}>
          {p.marksRegister && p.date === today && (
            <ButtonLink to={registerPath(schoolId, p.period.divisionId)} variant="secondary">
              Take attendance
              <span className="sr-only">{` for ${p.period.divisionLabel}`}</span>
            </ButtonLink>
          )}
          {p.canFlag && (
            <Button variant="secondary" onClick={() => onFlag(p)}>
              I cannot take this
              <span className="sr-only">{` ${name} on ${shortDate(p.date)}`}</span>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/* ---------- I cannot take this ---------- */

type Errors = Record<string, string>;
const FIELDS = ['reason', 'text'];

function CannotTakeDialog({ schoolId, proxy, onClose }: { schoolId: string; proxy: MyProxyDto; onClose: () => void }) {
  const toast = useToast();
  const [send, { isLoading: sending }] = useCannotTakeProxyMutation();
  const [reason, setReason] = useState<CannotTakeReason | ''>('');
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const other = reason === 'Other';
  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  const submit = async () => {
    setFormError(null);
    const note = text.trim();
    const parsed = cannotTakeSchema.safeParse({ reason: reason === '' ? undefined : reason, ...(note ? { text: note } : {}) });
    if (!parsed.success || reason === '') {
      setErrors(parsed.success ? { reason: 'Pick a reason' } : zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const res = await send({ schoolId, substitutionId: proxy.substitutionId, body: { reason, ...(note ? { text: note } : {}) } }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const fields = serverFields(err);
      if (fields) {
        const next: Errors = {};
        const rest: string[] = [];
        for (const [k, v] of Object.entries(fields)) {
          if (FIELDS.includes(k)) next[k] ??= v;
          else rest.push(v);
        }
        setErrors(next);
        if (rest.length > 0) setFormError(rest.join(' '));
        focusFirstError();
      } else {
        setFormError(errorCode(err) === 'NOT_YOURS' || errorCode(err) === 'ALREADY_ENDED' ? `${errorMessage(err)} Close this and refresh the page.` : errorMessage(err));
      }
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      locked={sending}
      title="I cannot take this"
      description={`${proxy.period.divisionLabel}, ${proxy.period.slotText}, ${proxy.period.timeText}, ${shortDate(proxy.date)}, covering for ${proxy.absentName}. The office is told straight away and picks someone else. The period stays yours until they do.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button loading={sending} onClick={() => void submit()}>
            Send
          </Button>
        </>
      }
    >
      <form
        noValidate
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {formError && (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" disabled={sending} onClick={() => void submit()}>
                Try again
              </Button>
            }
          >
            {formError}
          </Alert>
        )}
        <RadioGroup legend="Why can you not take it?" error={errors.reason}>
          {CANNOT_TAKE_REASONS.map((r) => (
            <Radio
              key={r}
              name="cannot-take-reason"
              value={r}
              label={r}
              checked={reason === r}
              disabled={sending}
              onChange={() => {
                setReason(r);
                clear('reason', 'text');
              }}
            />
          ))}
        </RadioGroup>
        <TextField
          label={other ? 'Tell us the reason' : 'Note'}
          required={other}
          value={text}
          maxLength={CANNOT_TAKE_OTHER_MAX}
          onChange={(e) => {
            setText(e.target.value);
            clear('text');
          }}
          error={errors.text}
          helper={other ? `Up to ${CANNOT_TAKE_OTHER_MAX} characters.` : `Optional. Up to ${CANNOT_TAKE_OTHER_MAX} characters.`}
          disabled={sending}
        />
      </form>
    </Modal>
  );
}
