import { Link } from 'react-router-dom';
import { useGetParentSchoolCalendarQuery } from '@/api/endpoints/calendar';
import { useAppSelector } from '@/app/hooks';
import { Badge, ButtonLink, Card } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { PARENT_CALENDAR_PATH, parentCalendarPath } from '../calendarUi';
import { itemHeading, itemTypeLabel, ITEM_TYPE_TONES, monthOf, rangeText, relativeDay, upcomingItems } from '../parentCalendarText';
import styles from '../parentCalendarHome.module.css';

/** How many dates the card lists. */
const SHOWN = 4;

/**
 * Flow 14a-3, screen a17: "Coming up" on a Parent's Home, the next dates of the family's classes (cancelled ones left out). Nothing is shown while it
 * loads, when it cannot be read, when no child is linked and when the school has no Current year; the Calendar explains problems. When this month has
 * fewer than four dates ahead, the next month is read as well.
 */
export function ParentCalendarHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const isParent = workspace?.kind === 'parent';
  const { data } = useGetParentSchoolCalendarQuery(undefined, { skip: !isParent });
  const thisMonth = data ? upcomingItems(data.items, data.today) : [];
  const needMore = !!data && data.next !== null && thisMonth.length < SHOWN;
  const { data: next } = useGetParentSchoolCalendarQuery(needMore && data?.next ? { month: data.next } : undefined, { skip: !isParent || !needMore });
  if (!isParent || !data || data.children.length === 0 || !data.yearName) return null;

  const upcoming = [...thisMonth, ...(needMore && next ? upcomingItems(next.items, data.today) : [])].slice(0, SHOWN);
  return (
    <Card
      title="Coming up"
      actions={
        <ButtonLink to={PARENT_CALENDAR_PATH} size="sm" variant="secondary">
          Open calendar
        </ButtonLink>
      }
    >
      {upcoming.length === 0 ? (
        <p className={styles.muted}>Nothing is planned for the next few weeks.</p>
      ) : (
        <ul className={styles.list} aria-label="Coming up">
          {upcoming.map((item) => {
            const when = relativeDay(item.from, data.today);
            return (
              <li key={item.key} className={styles.row}>
                <span className={styles.when}>
                  <span className={styles.date}>{rangeText(item.from, item.to)}</span>
                  {when && <span className={styles.small}>{when}</span>}
                </span>
                <span className={styles.what}>
                  <Link to={parentCalendarPath(`month=${monthOf(item.from)}`)} className={styles.title}>
                    {itemHeading(item)}
                  </Link>
                  <span className={styles.tags}>
                    <Badge tone={ITEM_TYPE_TONES[item.type]}>{itemTypeLabel(item.type)}</Badge>
                    {item.change?.kind === 'moved' && <Badge tone="warning">Date changed</Badge>}
                    {item.forLabel && <span className={styles.small}>{`For ${item.forLabel}`}</span>}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
