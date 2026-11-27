import { Download } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ReviewWeekChoiceDto } from '@/api/dto/lessonPlans';
import { useExportLessonPlanComplianceMutation } from '@/api/endpoints/lessonPlans';
import { Alert, Button, Modal, Select, useToast } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { id } from '@/lib/ids';
import { CSV_BOM } from '../progressUi';
import { addDays } from './progressUi';
import styles from '../lessonPlanReview.module.css';

const MAX_WEEKS = 26;
const weeksBetween = (from: string, to: string): number => {
  let n = 0;
  for (let d = from; d <= to && n <= MAX_WEEKS + 1; d = addDays(d, 7)) n += 1;
  return n;
};

interface Props {
  schoolId: string;
  /** The weeks of the page, newest first. */
  weeks: ReviewWeekChoiceDto[];
  /** The week shown on the page: the default last week of the range. */
  week: string;
  classId: string;
  teacherId: string;
  onClose: () => void;
}

/** The compliance file: one CSV row per week and teacher for a range of at most 26 weeks. Defaults to the last four weeks up to the week shown. */
export function ComplianceDialog({ schoolId, weeks, week, classId, teacherId, onClose }: Props) {
  const toast = useToast();
  const [exportFile, { isLoading }] = useExportLessonPlanComplianceMutation();
  const oldestFirst = [...weeks].sort((a, b) => a.week.localeCompare(b.week));
  const options = oldestFirst.map((w) => ({ value: w.week, label: w.label }));
  const shownIdx = Math.max(0, oldestFirst.findIndex((w) => w.week === week));
  const [from, setFrom] = useState(oldestFirst[Math.max(0, shownIdx - 3)]?.week ?? week);
  const [to, setTo] = useState(oldestFirst[shownIdx]?.week ?? week);
  const [serverError, setServerError] = useState<{ from?: string; to?: string; text?: string } | null>(null);

  const problem = from > to ? 'The first week must come before the last week.' : weeksBetween(from, to) > MAX_WEEKS ? `Choose at most ${MAX_WEEKS} weeks.` : null;

  const download = async () => {
    setServerError(null);
    try {
      const res = await exportFile({
        schoolId,
        body: { format: 'csv', from, to, ...(classId ? { classId } : {}), ...(teacherId ? { teacherId } : {}), clientRequestId: id('lpc') },
      }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      toast(res.message);
      onClose();
    } catch (e) {
      const fields = isApiError(e) ? e.data.fields : undefined;
      setServerError({ ...(fields?.from ? { from: fields.from } : {}), ...(fields?.to ? { to: fields.to } : {}), ...(!fields?.from && !fields?.to ? { text: errorMessage(e) } : {}) });
    }
  };

  const filtered = classId !== '' || teacherId !== '';
  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      size="md"
      title="Compliance file"
      description="One row for each teacher and week: state, whether it was late, when it was sent, the version and who decided."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button iconLeft={<Download size={16} aria-hidden="true" />} loading={isLoading} disabled={problem !== null || options.length === 0} onClick={() => void download()}>
            Download CSV
          </Button>
        </div>
      }
    >
      <div className={styles.dialogStack}>
        {serverError?.text && <Alert tone="danger">{serverError.text}</Alert>}
        <div className={styles.weekPair}>
          <Select label="From week" value={from} onChange={(e) => setFrom(e.target.value)} options={options} error={serverError?.from} disabled={isLoading} />
          <Select label="To week" value={to} onChange={(e) => setTo(e.target.value)} options={options} error={serverError?.to ?? problem ?? undefined} disabled={isLoading} />
        </div>
        {filtered && <p className={styles.small}>The class and teacher filters of this page are used.</p>}
      </div>
    </Modal>
  );
}
