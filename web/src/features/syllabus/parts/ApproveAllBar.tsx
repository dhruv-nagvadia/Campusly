import { CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { ApproveAllResultDto, ApprovableDto } from '@/api/dto/lessonPlans';
import { useApproveAllLessonPlansMutation } from '@/api/endpoints/lessonPlans';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { plural } from '../syllabusUi';
import { weekStart } from './lessonPlanReviewUi';
import styles from '../lessonPlanReview.module.css';

interface Props {
  schoolId: string;
  /** Monday of the week shown, and its label ("19 Oct to 25 Oct"). */
  week: string;
  weekLabel: string;
  approvable: ApprovableDto;
  /** The list is out of date (the server said nothing is left to approve): read it again. */
  onStale: () => void;
  /** The result of the call, shown by the page under the bar with a line for each skipped plan. */
  onResult: (result: ApproveAllResultDto) => void;
}

/** The skipped plans of an Approve all, one line each, or an empty list when nothing was left. */
export function skippedLines(r: ApproveAllResultDto): string[] {
  const out: string[] = [];
  if (r.skippedChanged > 0) out.push(`${plural(r.skippedChanged, 'plan changed', 'plans changed')} after you opened this page and ${r.skippedChanged === 1 ? 'was' : 'were'} left for you to read.`);
  if (r.skippedDecided > 0) out.push(`${plural(r.skippedDecided, 'plan was', 'plans were')} already decided by someone else.`);
  if (r.skippedOwn > 0) out.push(`${plural(r.skippedOwn, 'plan is', 'plans are')} your own and cannot be approved by you.`);
  if (r.skippedOutOfScope > 0) out.push(`${plural(r.skippedOutOfScope, 'plan is', 'plans are')} outside your classes.`);
  return out;
}

/** "Approve all N" on the Submitted tab: one confirmation, then the plans the person saw (with the version of each) are sent to the server. */
export function ApproveAllBar({ schoolId, week, weekLabel, approvable, onStale, onResult }: Props) {
  const toast = useToast();
  const [approveAll, { isLoading }] = useApproveAllLessonPlansMutation();
  // The plans on screen when the button was pressed: a plan the teacher changes meanwhile is left alone by the server.
  const [snapshot, setSnapshot] = useState<ApprovableDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const when = `the week of ${weekStart(weekLabel)}`;

  const close = () => {
    setSnapshot(null);
    setError(null);
  };

  const confirm = async () => {
    if (!snapshot) return;
    setError(null);
    try {
      const res = await approveAll({ schoolId, body: { week, seen: snapshot.seen, clientRequestId: id('lpa') } }).unwrap();
      toast(res.message);
      onResult(res);
      close();
    } catch (e) {
      if (errorCode(e) === 'NOTHING_TO_APPROVE') onStale();
      setError(errorMessage(e));
    }
  };

  return (
    <>
      <div className={styles.approveBar}>
        <span>{`${plural(approvable.count, 'plan is', 'plans are')} ready to approve for ${when}.`}</span>
        <Button iconLeft={<CheckCheck size={16} aria-hidden="true" />} onClick={() => setSnapshot(approvable)}>{`Approve all ${approvable.count}`}</Button>
      </div>
      {snapshot && (
        <Modal
          open
          onClose={close}
          locked={isLoading}
          title={`Approve all ${snapshot.count}?`}
          description={`Approve ${plural(snapshot.count, 'lesson plan')} for ${when}? Plans changed since you opened this page are left for you to read.`}
          footer={
            <div className={styles.footerButtons}>
              <Button variant="secondary" onClick={close} disabled={isLoading}>
                Cancel
              </Button>
              <Button loading={isLoading} onClick={() => void confirm()}>{`Approve all ${snapshot.count}`}</Button>
            </div>
          }
        >
          {error && <Alert tone="danger">{error}</Alert>}
        </Modal>
      )}
    </>
  );
}
