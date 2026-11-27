import { Lock, Mic, SearchX } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { NoteDetailDto, NoteHistoryDto } from '@/api/dto/diaryNotes';
import {
  useDecideNoteMutation,
  useGetNoteQuery,
  useSendNoteAgainMutation,
  useWithdrawNoteMutation,
} from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  useToast,
} from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { lengthText } from '../parts/HomeworkUi';
import { InformByPhoneDrawer } from '../parts/InformByPhoneDrawer';
import { NoteStatusChips } from '../parts/NoteCards';
import { NoteReasonDialog } from '../parts/NoteReasonDialog';
import { NoteThread } from '../parts/NoteThread';
import {
  CATEGORY_LABEL,
  HISTORY_LABEL,
  LANG_ATTR,
  LANGUAGE_LABEL,
  plural,
} from '../parts/noteHelpers';
import styles from '../parts/note.module.css';

type Dialog = 'return' | 'withdraw' | 'phone' | null;

/** Flow 14b-II, screen B10: one note with who has seen it, what was delivered, the conversation and the history, and the one action that fits its state. */
export function NoteDetailPage() {
  const { schoolId } = useSchoolArea();
  const { noteId = '' } = useParams();
  const { data, isLoading, isFetching, error, refetch } = useGetNoteQuery({ schoolId, noteId });
  useDocumentTitle(data ? `Note about ${data.studentName}` : 'Note');
  const back = `/schools/${schoolId}/diary/notes`;
  const status = isApiError(error) ? error.status : 0;
  const crumbs = [{ label: 'Notes to parents', to: back }, { label: 'Note' }];

  if (status === 404 && !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Note" breadcrumb={crumbs} />
        <EmptyState
          icon={SearchX}
          title="This note was not found."
          actions={
            <ButtonLink to={back} variant="secondary" size="sm">
              Back to notes
            </ButtonLink>
          }
        />
      </div>
    );
  }
  if (status === 403 && !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Note" breadcrumb={crumbs} />
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <QueryState
        loading={isLoading}
        error={data ? undefined : error}
        retry={() => void refetch()}
        lines={10}
      >
        {data && (
          <Body
            schoolId={schoolId}
            note={data}
            refreshError={error ? errorMessage(error) : null}
            refresh={() => void refetch()}
            fetching={isFetching}
          />
        )}
      </QueryState>
    </div>
  );
}

interface BodyProps {
  schoolId: string;
  note: NoteDetailDto;
  refreshError: string | null;
  refresh: () => void;
  fetching: boolean;
}

function Body({ schoolId, note, refreshError, refresh, fetching }: BodyProps) {
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [decide, { isLoading: deciding }] = useDecideNoteMutation();
  const [sendAgain, { isLoading: sending }] = useSendNoteAgainMutation();
  const [withdraw] = useWithdrawNoteMutation();
  const base = `/schools/${schoolId}/diary/notes`;
  const busy = deciding || sending;
  const showDelivery = note.status === 'sent' || note.status === 'withdrawn';
  const noAction =
    !note.can.edit && !note.can.send && !note.can.decide && !note.can.withdraw && !note.can.phone;
  const writerBlocked =
    note.status === 'awaiting' && !note.can.decide && note.decideReason !== null;

  // A refusal about the state of the note (someone decided first, the writer changed it) means the page is out of date: read it again.
  const refused = (e: unknown) => {
    setActionError(errorMessage(e));
    const code = errorCode(e);
    if (
      code === 'REQUEST_CHANGED' ||
      code === 'ALREADY_DECIDED' ||
      code === 'NOTE_NOT_EDITABLE' ||
      code === 'ALREADY_WITHDRAWN' ||
      code === 'YEAR_CLOSED'
    )
      refresh();
  };

  const approve = async () => {
    setActionError(null);
    try {
      const r = await decide({ schoolId, noteId: note.id, body: { decision: 'approve' } }).unwrap();
      toast(r.message || 'Approved. Note sent to the parent.');
    } catch (e) {
      refused(e);
    }
  };
  const again = async () => {
    setActionError(null);
    try {
      const r = await sendAgain({ schoolId, noteId: note.id }).unwrap();
      toast(r.message);
    } catch (e) {
      refused(e);
    }
  };

  const approvers = note.approverNames.length > 0 ? note.approverNames.join(', ') : null;
  const whenSent = note.sentAt ?? note.createdAt;

  return (
    <>
      <PageHeader
        title={`Note about ${note.studentName}`}
        subtitle={`${note.divisionLabel} · ${CATEGORY_LABEL[note.category]} · written by ${note.writer.name}, ${formatDate(note.createdAt)}`}
        breadcrumb={[{ label: 'Notes to parents', to: base }, { label: 'Note' }]}
      />
      <div className={styles.stack}>
        <div className={styles.chips}>
          <NoteStatusChips row={note} />
          <Badge tone="neutral">{note.yearName}</Badge>
        </div>
        <div className={`${styles.actionRow} no-print`}>
          {note.can.edit && <ButtonLink to={`${base}/${note.id}/edit`}>Edit</ButtonLink>}
          {note.can.send && (
            <Button loading={sending} disabled={busy} onClick={() => void again()}>
              Send again
            </Button>
          )}
          {note.can.decide && (
            <>
              <Button loading={deciding} disabled={busy} onClick={() => void approve()}>
                Approve
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setDialog('return')}>
                Return
              </Button>
            </>
          )}
          {writerBlocked && <Button disabled>Approve</Button>}
          {note.can.phone && (
            <Button variant="secondary" onClick={() => setDialog('phone')}>
              Informed by phone
            </Button>
          )}
          {note.can.withdraw && (
            <Button variant="dangerSoft" onClick={() => setDialog('withdraw')}>
              Withdraw
            </Button>
          )}
        </div>
        {writerBlocked && <p className={styles.reasonLine}>{note.decideReason}</p>}
        {noAction && !writerBlocked && note.actionReason && (
          <p className={styles.reasonLine}>{note.actionReason}</p>
        )}
      </div>

      {refreshError && (
        <Alert
          tone="danger"
          title="We could not refresh this"
          action={
            <Button size="sm" variant="secondary" onClick={refresh}>
              Try again
            </Button>
          }
        >
          {refreshError}
        </Alert>
      )}
      {actionError && <Alert tone="danger">{actionError}</Alert>}
      {note.readOnlyReason && <Alert tone="info">{note.readOnlyReason}</Alert>}
      {note.status === 'awaiting' && (
        <Alert tone="warning" title="Waiting for a check">
          {approvers
            ? `Waiting for a check by ${approvers}.`
            : (note.approval?.text ?? 'Waiting for a check.')}
          {note.requestNo ? ` ${note.requestNo}` : ''}
        </Alert>
      )}
      {note.status === 'returned' && (
        <Alert tone="warning" title="Returned">
          {`${note.returnedReason ? `Returned: ${note.returnedReason}. ` : ''}${note.can.edit ? 'Edit the note and send it again.' : ''}`}
        </Alert>
      )}
      {note.status === 'withdrawn' && (
        <Alert tone="warning" title="Withdrawn">
          {`Withdrawn${note.withdrawnBy ? ` by ${note.withdrawnBy}` : ''}${note.withdrawnAt ? `, ${formatDate(note.withdrawnAt)}` : ''}${note.withdrawnReason ? `: ${note.withdrawnReason}` : ''}.`}
        </Alert>
      )}
      {note.status === 'sent' && note.undelivered && (
        <Alert tone="danger" title="Could not deliver">
          This note could not be delivered. Please contact the family.
        </Alert>
      )}

      <div className={styles.detail} aria-busy={fetching || undefined}>
        <div className={styles.column}>
          <Card title="Note">
            <div className={styles.stack}>
              {note.text ? (
                <p className={styles.text} lang={LANG_ATTR[note.language]}>
                  {note.text}
                </p>
              ) : (
                <p className={styles.small}>This is a voice note. It has no written text.</p>
              )}
              {note.voice && (
                <p className={styles.small}>
                  <Mic size={14} aria-hidden="true" />{' '}
                  {`Voice note, ${lengthText(note.voice.durationSec)}. The demo keeps the length, not the sound.`}
                </p>
              )}
              <p className={styles.small}>{`Language: ${LANGUAGE_LABEL[note.language]}`}</p>
            </div>
          </Card>
          {(showDelivery || note.thread.length > 0) && (
            <NoteThread schoolId={schoolId} note={note} onStale={refresh} />
          )}
        </div>

        <div className={styles.column}>
          <Card title="Seen">
            <div className={styles.stack}>
              {note.acknowledgements
                .filter((a) => a.source !== 'phone')
                .map((a) => (
                  <p
                    key={`${a.guardianId ?? ''}-${a.at}`}
                    className={styles.body}
                  >{`Seen by ${a.name ?? 'a parent'}, ${formatDate(a.at)}, ${a.source === 'reply' ? 'by replying' : 'by tapping Acknowledge'}`}</p>
                ))}
              {note.phone && (
                <p
                  className={styles.body}
                >{`Informed by phone by ${note.phone.by} on ${formatDate(note.phone.at)}${note.phone.guardianName ? `, told ${note.phone.guardianName}` : ''}: ${note.phone.remark}`}</p>
              )}
              {note.status === 'sent' && note.acknowledgements.length === 0 && !note.phone && (
                <p className={styles.small}>
                  {note.undelivered
                    ? 'Nobody has seen it because it could not be delivered.'
                    : `Nobody has seen it yet.${note.daysSinceSent ? ` ${plural(note.daysSinceSent, 'school day', 'school days')} since it was sent.` : ''}`}
                </p>
              )}
              {note.status !== 'sent' && note.acknowledgements.length === 0 && !note.phone && (
                <p className={styles.small}>
                  {note.status === 'withdrawn'
                    ? 'Nobody saw this note.'
                    : 'The parent cannot see this note yet.'}
                </p>
              )}
            </div>
          </Card>

          {showDelivery && (
            <Card title="Delivery">
              {note.recipients.length === 0 ? (
                <p className={styles.small}>
                  {note.undelivered
                    ? 'No parent could be reached. Every guardian is limited or has no number.'
                    : 'No recipients.'}
                </p>
              ) : (
                <ul className={styles.plainList} aria-label="Delivery">
                  {note.recipients.map((r) => (
                    <li key={r.guardianId} className={styles.stack}>
                      <span className={styles.chipRow}>
                        <strong>{`${r.name} (${r.relation})`}</strong>
                        <Badge tone={r.status === 'delivered' ? 'success' : 'danger'}>
                          {r.status === 'delivered' ? 'Delivered' : 'Failed'}
                        </Badge>
                      </span>
                      <span
                        className={styles.small}
                      >{`${r.channel === 'app' ? 'App' : r.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} · ${r.readAt ? `Opened ${formatDateTime(r.readAt)}` : 'Not opened'}`}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card>
            <details className={styles.history}>
              <summary>{`History (${note.history.length})`}</summary>
              {note.history.length === 0 ? (
                <p className={styles.small}>Nothing has happened to this note yet.</p>
              ) : (
                <ol className={styles.timeline} aria-label="History">
                  {note.history.map((h) => (
                    <HistoryEvent key={`${h.at}-${h.kind}`} h={h} />
                  ))}
                </ol>
              )}
            </details>
          </Card>
        </div>
      </div>

      {dialog === 'return' && (
        <NoteReasonDialog
          title="Return this note?"
          description={`${note.writer.name} is told your reason and can edit the note. The parent never sees it.`}
          confirmLabel="Return note"
          cancelLabel="Not now"
          submit={async (reason) => {
            setActionError(null);
            try {
              const r = await decide({
                schoolId,
                noteId: note.id,
                body: { decision: 'return', reason },
              }).unwrap();
              toast(r.message || 'Returned. The teacher is told your reason.');
            } catch (e) {
              const code = errorCode(e);
              if (code === 'REQUEST_CHANGED' || code === 'ALREADY_DECIDED') refresh();
              throw e;
            }
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'withdraw' && (
        <NoteReasonDialog
          title="Withdraw this note?"
          description="The parent will see that the school withdrew this note. Their replies stay in the thread."
          confirmLabel="Withdraw"
          cancelLabel="Keep it"
          danger
          submit={async (reason) => {
            const r = await withdraw({ schoolId, noteId: note.id, body: { reason } }).unwrap();
            toast(
              r.notified > 0
                ? `${r.message} ${plural(r.notified, 'parent was', 'parents were')} told.`
                : r.message,
            );
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'phone' && (
        <InformByPhoneDrawer
          schoolId={schoolId}
          noteId={note.id}
          studentName={note.studentName}
          categoryLabel={CATEGORY_LABEL[note.category]}
          sentAt={whenSent}
          guardians={note.recipients.map((r) => ({
            guardianId: r.guardianId,
            name: r.name,
            relation: r.relation,
          }))}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function HistoryEvent({ h }: { h: NoteHistoryDto }) {
  return (
    <li className={styles.event}>
      <span>{`${HISTORY_LABEL[h.kind]} by ${h.by}, ${formatDateTime(h.at)}${h.reason ? `: ${h.reason}` : ''}`}</span>
      {h.before && (
        <div className={styles.before}>
          <span className={styles.small}>Before the change</span>
          <strong>{CATEGORY_LABEL[h.before.category]}</strong>
          {h.before.text && <span className={styles.text}>{h.before.text}</span>}
        </div>
      )}
    </li>
  );
}
