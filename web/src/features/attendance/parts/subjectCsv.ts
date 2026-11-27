import type { SubjectReportDto, SubjectCellDto } from '@/api/dto/attendancePeriod';
import { ATT_STATE_LABELS } from '@/domain/attendance';

const csvCell = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
/** A name that starts like a formula is kept as text when the file opens in a spreadsheet. */
const csvText = (value: string): string => csvCell(/^[=+\-@]/.test(value) ? `'${value}` : value);

const percentOf = (c: SubjectCellDto | undefined): string => (c && c.marked > 0 ? c.percent : '');
const stateOf = (c: SubjectCellDto | undefined): string => (c && c.marked > 0 && c.state ? ATT_STATE_LABELS[c.state] : '');

/** The table of the report as a file: one line per child, the percent and state of each subject, then Overall. */
export function subjectCsv(data: SubjectReportDto): string {
  const head = ['Roll', 'Student', ...data.subjects.flatMap((s) => [`${s.name} percent`, `${s.name} state`]), 'Overall percent', 'Overall state'];
  const lines = data.rows.map((r) =>
    [
      r.roll === null ? '' : String(r.roll),
      csvText(r.name),
      ...data.subjects.flatMap((s) => {
        const c = r.cells.find((x) => x.subjectId === s.id);
        return [csvCell(percentOf(c)), csvCell(stateOf(c))];
      }),
      csvCell(percentOf(r.overall)),
      csvCell(stateOf(r.overall)),
    ].join(','),
  );
  // The byte order mark lets a spreadsheet read the text as UTF-8.
  return `${String.fromCharCode(0xfeff)}${[head.map(csvText).join(','), ...lines].join('\n')}\n`;
}
