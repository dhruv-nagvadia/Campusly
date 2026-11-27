import { Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ReportExportInputDto } from '@/api/dto/syllabusProgress';
import { useExportCoverageReportMutation } from '@/api/endpoints/syllabusProgress';
import { Button, useToast } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { id } from '@/lib/ids';
import { CSV_BOM, DATE_RE } from '../progressUi';
import type { BoardFilters } from './boardFilters';

interface Props {
  schoolId: string;
  filters: BoardFilters;
  /** The date the report is drawn for; sent so the file matches the sheet, whatever the box says now. */
  asOf: string;
  disabled: boolean;
  onError: (message: string | null) => void;
}

const body = (format: 'csv' | 'print', f: BoardFilters, asOf: string): ReportExportInputDto => ({
  format,
  clientRequestId: id('cov'),
  ...(f.classId ? { classId: f.classId } : {}),
  ...(f.subjectId ? { subjectId: f.subjectId } : {}),
  ...(f.teacherId ? { teacherId: f.teacherId } : {}),
  ...(f.status !== 'all' ? { status: f.status } : {}),
  ...(DATE_RE.test(asOf) ? { asOf } : {}),
});

/** Download CSV (the server writes the file text and the audit event) and Print (the audit event first, then the print dialog). */
export function ReportActions({ schoolId, filters, asOf, disabled, onError }: Props) {
  const toast = useToast();
  const [exportReport, { isLoading }] = useExportCoverageReportMutation();
  const [action, setAction] = useState<'csv' | 'print' | null>(null);

  const csv = async () => {
    onError(null);
    setAction('csv');
    try {
      const res = await exportReport({ schoolId, body: body('csv', filters, asOf) }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      toast(res.message);
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setAction(null);
    }
  };

  const print = async () => {
    onError(null);
    setAction('print');
    try {
      await exportReport({ schoolId, body: body('print', filters, asOf) }).unwrap();
    } catch (e) {
      // The sheet is still printed; the person is told it was not logged.
      onError(`${errorMessage(e)} The print was not logged.`);
    } finally {
      setAction(null);
    }
    setTimeout(() => window.print(), 0);
  };

  return (
    <>
      <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={isLoading && action === 'csv'} disabled={disabled || isLoading} onClick={() => void csv()}>
        Download CSV
      </Button>
      <Button iconLeft={<Printer size={16} aria-hidden="true" />} loading={isLoading && action === 'print'} disabled={disabled || isLoading} onClick={() => void print()}>
        Print
      </Button>
    </>
  );
}
