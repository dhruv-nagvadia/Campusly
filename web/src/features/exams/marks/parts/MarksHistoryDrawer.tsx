import { ArrowRightLeft, CheckCircle2, FilePen, FileUp, HandHelping, Lock, Pencil, RotateCcw, Save, Undo2, Unlock, UserCog, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { isApiError } from '@/api/dto/common';
import type { MarkHistoryRowDto } from '@/api/dto/marks';
import { useGetMarkSheetHistoryQuery } from '@/api/endpoints/marks';
import { QueryState } from '@/components/layout/QueryState';
import { Button, Drawer, EmptyState } from '@/components/ui';
import { MARKS_TEXTS, type MarkHistoryAction } from '@/domain/marks';
import { stamp, valueWords } from '../marksGridUi';
import styles from '../marksHistory.module.css';

export interface MarksHistoryDrawerProps {
  schoolId: string;
  sheetId: string;
  onClose: () => void;
}

const ICONS: Record<MarkHistoryAction, LucideIcon> = {
  saved_draft: Save,
  submitted: CheckCircle2,
  edited_after_submit: Pencil,
  sent_back: Undo2,
  entered_on_behalf: UserCog,
  imported: FileUp,
  owner_changed: ArrowRightLeft,
  locked: Lock,
  unlocked: Unlock,
  change_requested: FilePen,
  change_approved: CheckCircle2,
  change_rejected: FilePen,
  change_withdrawn: FilePen,
  grace_given: HandHelping,
  grace_removed: HandHelping,
  reopened_by_setup: RotateCcw,
};

/** "Anjali Mehta for Isha Menon" or just the name. */
const who = (row: MarkHistoryRowDto): string => (row.onBehalfOf ? `${row.byName} for ${row.onBehalfOf}` : row.byName);

/** The sentence a screen reader hears for one line: "Submitted by Isha Menon on 8 Dec 2026 at 4:42 pm, version 2". */
const sentence = (row: MarkHistoryRowDto): string => `${row.actionLabel} by ${who(row)} on ${stamp(row.at).replace(', ', ' at ')}, version ${row.version}. ${row.summary}`;

function HistoryLine({ row }: { row: MarkHistoryRowDto }) {
  const Icon = ICONS[row.action] ?? Pencil;
  return (
    <li className={styles.line} aria-label={sentence(row)}>
      <span className={styles.icon}>
        <Icon size={16} aria-hidden="true" />
      </span>
      <div className={styles.body}>
        <p className={styles.head}>
          <strong>{row.actionLabel}</strong>
          <span className={styles.version}>{`Version ${row.version}`}</span>
        </p>
        <p className={styles.who}>{`${who(row)}, ${stamp(row.at)}`}</p>
        <p className={styles.summary}>{row.summary}</p>
        {row.note && <p className={styles.note}>{row.note}</p>}
        {row.cells.length > 0 && (
          <ul className={styles.cells} aria-label="Changed marks">
            {row.cells.map((c) => (
              <li key={`${c.studentId}-${c.componentName}`}>{`${c.studentName}, ${c.componentName}: ${valueWords(c.oldValue)} to ${valueWords(c.newValue)}`}</li>
            ))}
            {row.moreCells > 0 && <li className={styles.moreCells}>{`and ${row.moreCells} more ${row.moreCells === 1 ? 'change' : 'changes'}`}</li>}
          </ul>
        )}
      </div>
    </li>
  );
}

/** One page of the history (30 lines). The drawer stacks pages as the person presses Load more. */
function HistoryPage({ schoolId, sheetId, page, last, onMore }: { schoolId: string; sheetId: string; page: number; last: boolean; onMore: () => void }) {
  const { data, isLoading, isFetching, error, refetch } = useGetMarkSheetHistoryQuery({ schoolId, sheetId, page });
  const denied = isApiError(error) && error.status === 403;
  if (denied) return <EmptyState title={MARKS_TEXTS.denied} tone="warning" />;
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
      {data && (
        <>
          {page === 1 && data.items.length === 0 && <EmptyState title="No history yet. Lines appear when marks are saved." />}
          {data.items.length > 0 && (
            <ol className={styles.lines}>
              {data.items.map((row) => (
                <HistoryLine key={row.id} row={row} />
              ))}
            </ol>
          )}
          {last && data.page * data.pageSize < data.total && (
            <div className={styles.more}>
              <Button variant="secondary" loading={isFetching} onClick={onMore}>
                Load more
              </Button>
            </div>
          )}
        </>
      )}
    </QueryState>
  );
}

/** Screen b15: who did what to a sheet and when, newest first, read only. Nothing in a sheet is ever deleted. */
export function MarksHistoryDrawer({ schoolId, sheetId, onClose }: MarksHistoryDrawerProps) {
  const [pages, setPages] = useState(1);
  return (
    <Drawer open onClose={onClose} title="Sheet history" subtitle="Every save, submit and correction of this sheet, newest first.">
      <div className={styles.wrap}>
        {Array.from({ length: pages }, (_, i) => (
          <HistoryPage key={i + 1} schoolId={schoolId} sheetId={sheetId} page={i + 1} last={i + 1 === pages} onMore={() => setPages((p) => p + 1)} />
        ))}
      </div>
    </Drawer>
  );
}
