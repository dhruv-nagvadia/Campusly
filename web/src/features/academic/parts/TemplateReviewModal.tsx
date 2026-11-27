import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useGetHolidayTemplateQuery, useLoadHolidayTemplateMutation } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Checkbox, Modal, useToast } from '@/components/ui';
import { HOLIDAY_TYPE_LABELS, weekDayName } from '@/domain/academic';
import { formatDate } from '@/lib/format';
import styles from '../academic.module.css';

/**
 * Flow 6, screen 5b: The Gujarat holiday list is a draft the platform publishes. The person who edits the
 * calendar reviews it here, unticks what the school does not follow and accepts the rest.
 */
export function TemplateReviewModal({ schoolId, yearId, yearName, onClose }: { schoolId: string; yearId: string; yearName: string; onClose: () => void }) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetHolidayTemplateQuery({ schoolId, yearId });
  const [accept, { isLoading: saving }] = useLoadHolidayTemplateMutation();
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [failure, setFailure] = useState<string | null>(null);

  const fresh = data?.items.filter((i) => !i.added) ?? [];
  const chosen = fresh.filter((i) => !unticked.has(i.date));

  const toggle = (date: string, on: boolean) =>
    setUnticked((prev) => {
      const next = new Set(prev);
      if (on) next.delete(date);
      else next.add(date);
      return next;
    });

  const run = async () => {
    setFailure(null);
    try {
      const res = await accept({ schoolId, yearId, body: { dates: chosen.map((i) => i.date) } }).unwrap();
      toast(res.added === 0 ? 'No holidays were added' : `${res.added} holidays added to ${yearName}`);
      onClose();
    } catch (e) {
      setFailure(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={saving}
      size="md"
      title={`Review the Gujarat holiday list for ${yearName}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={saving} disabled={chosen.length === 0}>
            {chosen.length === 0 ? 'Nothing to add' : `Accept ${chosen.length} ${chosen.length === 1 ? 'holiday' : 'holidays'}`}
          </Button>
        </div>
      }
    >
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        <div className={styles.stack}>
          {failure && <Alert tone="danger">{failure}</Alert>}
          <Alert tone="info">
            This is a draft list from the platform. Check each date, untick the days your school does not follow, then accept. Nothing is added until you accept, and the school can still add or remove holidays later.
          </Alert>
          {data?.note && <Alert tone="warning">{data.note}</Alert>}
          {data && data.items.length === 0 && <p className={styles.muted}>The list has no holidays that fall in {yearName}.</p>}
          <ul className={styles.reviewList}>
            {data?.items.map((i) => (
              <li key={i.date} className={styles.reviewItem}>
                <Checkbox
                  label={`${i.name}, ${formatDate(i.date)} (${weekDayName(i.date)})`}
                  checked={i.added || !unticked.has(i.date)}
                  disabled={i.added || saving}
                  onChange={(e) => toggle(i.date, e.target.checked)}
                />
                {i.added ? <Badge tone="neutral">Already added</Badge> : <Badge tone="info">{HOLIDAY_TYPE_LABELS[i.type]}</Badge>}
              </li>
            ))}
          </ul>
        </div>
      </QueryState>
    </Modal>
  );
}
