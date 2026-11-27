import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ResultCorrectionKind, ResultsDivisionRowDto } from '@/api/dto/results';
import { useExportResultsReportMutation, useGetResultCorrectionsQuery } from '@/api/endpoints/results';
import { Alert, Badge, Button, Drawer, EmptyState, Select, useToast } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { newRequestId } from '../../examsUi';
import { stamp } from '../resultsFormat';
import { ResultsQueryState } from './ResultsQueryState';
import page from '../../marks/marks.module.css';
import styles from '../results.module.css';

interface Props {
  schoolId: string;
  examId: string;
  division: ResultsDivisionRowDto;
  classLabel: string;
  onClose: () => void;
}

const KIND_LABEL: Record<ResultCorrectionKind, string> = { mark: 'Mark', remark: 'Remark' };

/** c8: the corrections log of one publication: a mark changed after publishing, a remark corrected by the Principal. Newest first, with an export. */
export function ResultCorrectionsDrawer({ schoolId, examId, division, classLabel, onClose }: Props) {
  const toast = useToast();
  const publicationId = division.publicationId ?? '';
  const { data, isLoading, error, refetch } = useGetResultCorrectionsQuery({ schoolId, publicationId }, { skip: !publicationId });
  const [exportReport, { isLoading: exporting }] = useExportResultsReportMutation();
  const [kind, setKind] = useState<'all' | ResultCorrectionKind>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const items = useMemo(() => [...(data?.items ?? [])].filter((i) => kind === 'all' || i.kind === kind).sort((a, b) => b.at - a.at), [data, kind]);

  const doExport = async () => {
    setNotice(null);
    try {
      const res = await exportReport({ schoolId, body: { kind: 'corrections', examId, publicationId, format: 'csv', clientRequestId: newRequestId() } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, res.csv);
      toast(res.message || 'Corrections exported.');
    } catch (e) {
      setNotice(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Corrections, ${classLabel} ${division.label}`}
      subtitle="Changes to marks and remarks after the result was published."
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} disabled={!data || data.items.length === 0} onClick={() => void doExport()}>
            Export (CSV)
          </Button>
        </div>
      }
    >
      <ResultsQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={5}>
        {data && (
          <div className={page.stack}>
            {notice && <Alert tone="danger">{notice}</Alert>}
            {data.reissueNeeded && <Alert tone="warning">A published report card of this class uses this result and must be reissued.</Alert>}
            {data.items.length === 0 ? (
              <EmptyState title="No corrections yet." />
            ) : (
              <>
                <Select
                  label="Show"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as 'all' | ResultCorrectionKind)}
                  options={[
                    { value: 'all', label: 'All corrections' },
                    { value: 'mark', label: 'Marks' },
                    { value: 'remark', label: 'Remarks' },
                  ]}
                />
                {items.length === 0 ? (
                  <p className={page.muted}>No corrections of this kind.</p>
                ) : (
                  <ul className={styles.logList} aria-label="Corrections, newest first">
                    {items.map((c) => (
                      <li key={c.id} className={styles.logItem}>
                        <div className={styles.chipRow}>
                          <Badge tone={c.kind === 'mark' ? 'info' : 'neutral'}>{KIND_LABEL[c.kind]}</Badge>
                          <strong>{`${c.studentName}, ${c.subjectName}`}</strong>
                        </div>
                        <p className={styles.logChange}>
                          <span className={styles.logOld}>{c.oldText || 'empty'}</span>
                          <span aria-hidden="true">to</span>
                          <span className="sr-only">changed to</span>
                          <span className={styles.logNew}>{c.newText || 'empty'}</span>
                        </p>
                        {c.reason && <span className={page.small}>{c.reason}</span>}
                        <span className={page.small}>{`${stamp(c.at)}. ${c.byName}${c.requestNo ? `. ${c.requestNo}` : ''}`}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}
      </ResultsQueryState>
    </Drawer>
  );
}
