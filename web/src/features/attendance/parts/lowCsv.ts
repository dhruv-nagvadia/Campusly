import type { LowRowDto } from '@/api/dto/attendanceLeave';
import { ATT_STATE_LABELS } from '@/domain/attendance';

const csvCell = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
/** A name that starts like a formula is kept as text when the file opens in a spreadsheet. */
const csvText = (value: string): string => csvCell(/^[=+\-@]/.test(value) ? `'${value}` : value);

const HEAD = [
  'Student',
  'Admission no',
  'Class',
  'Division',
  'Marked days',
  'Present equivalent',
  'Absent days',
  'Percent',
  'State',
  'Days that can still be missed',
  'Explained days',
  'Documents',
];

/** The shortage worksheet: one line per child, with the explained days and the certificate state of each, for a condonation case. */
export function lowCsv(rows: LowRowDto[]): string {
  const lines = rows.map((r) =>
    [
      csvText(r.name),
      csvText(r.admissionNo),
      csvText(r.classLabel),
      csvText(r.divisionLabel),
      r.marked,
      r.presentEquivalent,
      r.absent,
      csvCell(r.percent),
      ATT_STATE_LABELS[r.state],
      csvText(r.missText),
      csvText(r.explained.map((d) => d.dateText).join('; ')),
      csvText(
        r.explained
          .map((d) => `${d.dateText}: ${d.reasonTypeLabel}, ${d.documentLabel}`)
          .join('; '),
      ),
    ].join(','),
  );
  // The byte order mark lets a spreadsheet read the text as UTF-8.
  return `${String.fromCharCode(0xfeff)}${[HEAD.join(','), ...lines].join('\n')}\n`;
}
