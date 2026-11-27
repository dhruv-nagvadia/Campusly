import { Link } from 'react-router-dom';
import type { EnquiryCardDto } from '@/api/dto/enquiries';
import { Avatar, Badge } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatMobile } from '@/lib/format';
import { DueText } from './EnquiryBadges';
import styles from '../enquiries.module.css';

interface EnquiryCardProps {
  schoolId: string;
  item: EnquiryCardDto;
}

/** One enquiry on the board: child, class wanted, parent, mobile, source, owner and the follow-up state. */
export function EnquiryCard({ schoolId, item }: EnquiryCardProps) {
  return (
    <Link
      to={`/schools/${schoolId}/admissions/enquiries/${item.id}`}
      className={cn(styles.enqCard, item.due === 'overdue' && styles.enqCardLate, item.due === 'today' && styles.enqCardToday)}
      aria-label={`${item.childName}, ${item.parentName}`}
    >
      <span className={styles.enqName}>{item.childName}</span>
      <span className={styles.docMeta}>{item.classLabel ? `Wants ${item.classLabel}` : 'Class not chosen'}</span>
      <span className={styles.docMeta}>
        {item.parentName} · {formatMobile(item.mobile)}
      </span>
      <span className={styles.enqFoot}>
        <Badge>{item.source}</Badge>
        <span className={styles.enqOwner}>
          <Avatar name={item.ownerName} size="sm" />
          {item.ownerName}
        </span>
      </span>
      <DueText due={item.due} days={item.overdueDays} />
    </Link>
  );
}
