import { ClipboardCheck, Lock } from 'lucide-react';
import { useState } from 'react';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { NoteCheckRowDto, NoteDecideManyResultDto } from '@/api/dto/diaryNotes';
import {
  useApproveNotesMutation,
  useDecideNoteMutation,
  useGetNotesToCheckQuery,
} from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Checkbox,
  EmptyState,
  Modal,
  PageHeader,
  useToast,
} from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { lengthText } from './HomeworkUi';
import { DiaryTabStrip } from './DiaryTabStrip';
import { NoteReasonDialog } from './NoteReasonDialog';
import { CATEGORY_LABEL, LANG_ATTR, LANGUAGE_LABEL, plural } from './noteHelpers';
import notes from './note.module.css';
import styles from './noteLeaders.module.css';

/** Flow 14b-II, screen B14: the notes that wait for a check, with the full text, Approve, Return with a reason, and Approve selected. Mounted by DiaryOverviewPage (`?tab=check`). */
export function NoteCheckTab() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Check before sending');
  const toast = useToast();
  const { data, isLoading, isFetching, error, refetch } = useGetNotesToCheckQuery({ schoolId });
  const [decide] = useDecideNoteMutation();
  const [approveMany, { isLoading: approvingMany }] = useApproveNotesMutation();
  const [picked, setPicked] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [returnFor, setReturnFor] = useState<NoteCheckRowDto | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkResult, setBulkResult] = useState<NoteDecideManyResultDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const header = (
    <PageHeader
      title="Diary"
      subtitle={
        data?.scopeLine
          ? `Notes that wait for a check before a parent sees them. ${data.scopeLine}`
          : 'Notes that wait for a check before a parent sees them.'
      }
    />
  );

  if (isApiError(error) && (error.status === 403 || error.status === 404) && !data) {
    return (
      <div className={notes.page}>
        {header}
        <DiaryTabStrip active="check" />
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  const items = data?.items ?? [];
  const decidable = items.filter((r) => r.canDecide);
  // A tick only counts while its note is still on the list and the person may still decide it.
  const ticked = picked.filter((id) => decidable.some((r) => r.noteId === id));
  const tickedRows = decidable.filter((r) => ticked.includes(r.noteId));
  const toggle = (id: string, on: boolean) =>
    setPicked((p) => (on ? [...p.filter((x) => x !== id), id] : p.filter((x) => x !== id)));

  // A refusal about the state of the note means the list is out of date: read it again.
  const refused = (e: unknown) => {
    setActionError(errorMessage(e));
    const code = errorCode(e);
    if (code === 'ALREADY_DECIDED' || code === 'REQUEST_CHANGED' || code === 'YEAR_CLOSED')
      void refetch();
  };

  const approve = async (row: NoteCheckRowDto) => {
    if (busyId) return;
    setActionError(null);
    setBusyId(row.noteId);
    try {
      const r = await decide({
        schoolId,
        noteId: row.noteId,
        body: { decision: 'approve' },
      }).unwrap();
      toast(r.message || 'Approved. Note sent to the parent.');
    } catch (e) {
      refused(e);
    } finally {
      setBusyId(null);
    }
  };

  const approveSelected = async () => {
    setActionError(null);
    try {
      const r = await approveMany({
        schoolId,
        body: { noteIds: tickedRows.map((x) => x.noteId), decision: 'approve' },
      }).unwrap();
      setBulkResult(r.failed.length > 0 ? r : null);
      setPicked([]);
      setBulkOpen(false);
      toast(r.message);
    } catch (e) {
      setBulkOpen(false);
      refused(e);
    }
  };

  return (
    <div className={notes.page}>
      {header}
      <DiaryTabStrip active="check" />
      {data?.readOnlyReason && <p className={notes.reasonLine}>{data.readOnlyReason}</p>}
      <QueryState
        loading={isLoading}
        error={data ? undefined : error}
        retry={() => void refetch()}
        lines={8}
      >
        {data && (
          <>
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
            {actionError && <Alert tone="danger">{actionError}</Alert>}
            {bulkResult && bulkResult.failed.length > 0 && (
              <Alert
                tone="warning"
                title={`${plural(bulkResult.failed.length, 'note', 'notes')} could not be approved`}
              >
                <ul className={styles.failures}>
                  {bulkResult.failed.map((f) => (
                    <li key={f.noteId}>{`${f.studentName}: ${f.message}`}</li>
                  ))}
                </ul>
              </Alert>
            )}
            {items.length === 0 ? (
              <EmptyState icon={ClipboardCheck} title="Nothing is waiting for your check." />
            ) : (
              <>
                <p
                  className={notes.body}
                >{`${plural(data.total, 'note waits', 'notes wait')} for a check. You can decide ${data.decidable}${data.decidable === data.total ? '' : ` of them`}.`}</p>
                {decidable.length > 0 && (
                  <div className={styles.bar}>
                    <span className={notes.small} aria-live="polite">
                      {ticked.length === 0
                        ? 'Tick the notes you want to approve.'
                        : `${ticked.length} selected`}
                    </span>
                    <span className={styles.barButtons}>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={ticked.length === decidable.length}
                        onClick={() => setPicked(decidable.map((r) => r.noteId))}
                      >
                        Select all I can decide
                      </Button>
                      {ticked.length > 0 && (
                        <Button size="sm" variant="secondary" onClick={() => setPicked([])}>
                          Select none
                        </Button>
                      )}
                      <Button
                        size="sm"
                        disabled={ticked.length === 0}
                        loading={approvingMany}
                        onClick={() => setBulkOpen(true)}
                      >
                        {`Approve selected (${ticked.length})`}
                      </Button>
                    </span>
                  </div>
                )}
                <ul
                  className={styles.checkList}
                  aria-label="Notes to check"
                  aria-busy={isFetching || undefined}
                >
                  {items.map((r) => (
                    <li key={r.noteId} className={styles.checkCard}>
                      <div className={styles.checkHead}>
                        {r.canDecide ? (
                          <Checkbox
                            label={`${r.studentName} · ${r.divisionLabel}`}
                            checked={ticked.includes(r.noteId)}
                            onChange={(e) => toggle(r.noteId, e.target.checked)}
                          />
                        ) : (
                          <span>{`${r.studentName} · ${r.divisionLabel}`}</span>
                        )}
                        <span className={notes.chipRow}>
                          <Badge tone="accent">{CATEGORY_LABEL[r.category]}</Badge>
                          <span className={notes.small}>{`Written by ${r.writer.name}`}</span>
                          <span
                            className={notes.small}
                          >{`Sent for a check ${formatDate(r.at)} · ${r.requestNo}`}</span>
                        </span>
                      </div>
                      <div className={styles.checkText}>
                        {r.text ? (
                          <p className={notes.text} lang={LANG_ATTR[r.language]}>
                            {r.text}
                          </p>
                        ) : (
                          <p className={notes.small}>
                            This is a voice note. It has no written text.
                          </p>
                        )}
                        {(r.voice || r.language !== 'en') && (
                          <p className={notes.small}>
                            {[
                              r.voice ? `Voice note, ${lengthText(r.voice.durationSec)}` : '',
                              r.language !== 'en' ? `Language: ${LANGUAGE_LABEL[r.language]}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <div className={styles.checkActions}>
                        <Button
                          loading={busyId === r.noteId}
                          disabled={!r.canDecide || busyId !== null}
                          onClick={() => void approve(r)}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={!r.canDecide || busyId !== null}
                          onClick={() => setReturnFor(r)}
                        >
                          Return
                        </Button>
                        <ButtonLink
                          to={`/schools/${schoolId}/diary/notes/${r.noteId}`}
                          variant="ghost"
                        >
                          Open note
                        </ButtonLink>
                      </div>
                      {!r.canDecide && r.reason && <p className={notes.reasonLine}>{r.reason}</p>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </QueryState>

      {returnFor && (
        <NoteReasonDialog
          title="Return this note?"
          description={`${returnFor.writer.name} is told your reason and can edit the note about ${returnFor.studentName}. The parent never sees it.`}
          confirmLabel="Return note"
          cancelLabel="Not now"
          submit={async (reason) => {
            setActionError(null);
            try {
              const r = await decide({
                schoolId,
                noteId: returnFor.noteId,
                body: { decision: 'return', reason },
              }).unwrap();
              toast(r.message || 'Returned. The teacher is told your reason.');
            } catch (e) {
              const code = errorCode(e);
              if (code === 'ALREADY_DECIDED' || code === 'REQUEST_CHANGED') void refetch();
              throw e;
            }
          }}
          onClose={() => setReturnFor(null)}
        />
      )}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        locked={approvingMany}
        title={`Approve ${plural(tickedRows.length, 'note', 'notes')}?`}
        description="The parents of these children will see them now."
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkOpen(false)} disabled={approvingMany}>
              Not now
            </Button>
            <Button loading={approvingMany} onClick={() => void approveSelected()}>
              Approve
            </Button>
          </>
        }
      >
        <ul className={styles.nameList} aria-label="Notes to approve">
          {tickedRows.map((r) => (
            <li key={r.noteId}>{`${r.studentName} · ${CATEGORY_LABEL[r.category]}`}</li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
