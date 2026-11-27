import type { UndeliveredRowDto } from '@/api/dto/communication';

const csvCell = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
/** A name that starts like a formula is kept as text when the file opens in a spreadsheet. */
const csvText = (value: string): string => csvCell(/^[=+\-@]/.test(value) ? `'${value}` : value);

const HEAD = ['Family', 'Guardian', 'Relation', 'Mobile', 'Reason', 'Circular'];

/** The "could not deliver" list as the office sees it: the mobile is exactly what the server gave (full for the office, masked otherwise). */
export function undeliveredCsv(rows: UndeliveredRowDto[]): string {
  const lines = rows.map((r) => [csvText(r.studentLabels), csvText(r.guardianName), csvText(r.relation), csvText(r.mobile), csvText(r.reasonText), csvText(r.circularTitle ?? '')].join(','));
  // The byte order mark lets a spreadsheet read the text as UTF-8.
  return `${String.fromCharCode(0xfeff)}${[HEAD.join(','), ...lines].join('\n')}\n`;
}
