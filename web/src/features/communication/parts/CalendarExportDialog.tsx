import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { CalendarItemType, SchoolCalendarDto } from '@/api/dto/calendar';
import { useExportSchoolCalendarMutation } from '@/api/endpoints/calendar';
import { downloadText } from '@/features/staff/importFile';
import { Alert, Button, Modal, TextField, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import { CSV_BOM } from '../calendarStaffUi';
import styles from '../calendar.module.css';

interface Props {
  schoolId: string;
  data: SchoolCalendarDto;
  filters: { type: CalendarItemType | ''; classId: string; visibility: 'shown' | 'hidden' | '' };
  onClose: () => void;
}

/** Download CSV: the whole year or a range (From, To), with the filters of the page. The server writes the file text; the page adds the byte order mark. */
export function CalendarExportDialog({ schoolId, data, filters, onClose }: Props) {
  const toast = useToast();
  const [exportCalendar, { isLoading }] = useExportSchoolCalendarMutation();
  const [from, setFrom] = useState(data.yearStart);
  const [to, setTo] = useState(data.yearEnd);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const submit = async () => {
    setError(null);
    const found: Record<string, string> = {};
    if (!from) found.from = 'Pick a date';
    if (!to) found.to = 'Pick a date';
    if (from && to && to < from) found.to = 'The end date cannot be before the start';
    setFieldErrors(found);
    if (Object.keys(found).length > 0) return;
    try {
      const res = await exportCalendar({
        schoolId,
        body: {
          format: 'csv',
          yearId: data.yearId,
          from,
          to,
          clientRequestId: id('calx'),
          ...(filters.type ? { type: filters.type } : {}),
          ...(filters.classId ? { classId: filters.classId } : {}),
          ...(filters.visibility ? { visibility: filters.visibility } : {}),
        },
      }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      toast('The calendar was downloaded.');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields && (fields.from || fields.to)) setFieldErrors({ ...(fields.from ? { from: fields.from } : {}), ...(fields.to ? { to: fields.to } : {}) });
      else setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Download CSV"
      description={`The dates of ${data.yearName}, with the filters you chose. A file can cover one year at most.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Download CSV
          </Button>
        </>
      }
    >
      <div className={styles.dialogBody}>
        {error && <Alert tone="danger">{error}</Alert>}
        <div className={styles.dialogDates}>
          <TextField label="From" type="date" required value={from} min={data.yearStart} max={data.yearEnd} onChange={(e) => setFrom(e.target.value)} error={fieldErrors.from} />
          <TextField label="To" type="date" required value={to} min={data.yearStart} max={data.yearEnd} onChange={(e) => setTo(e.target.value)} error={fieldErrors.to} />
        </div>
      </div>
    </Modal>
  );
}
