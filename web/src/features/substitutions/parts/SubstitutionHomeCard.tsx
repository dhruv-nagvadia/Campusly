import { AlertTriangle, Shuffle } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SubHomeDto } from '@/api/dto/substitutions';
import { useGetSubstitutionHomeQuery } from '@/api/endpoints/substitutions';
import { useAppSelector } from '@/app/hooks';
import { Button, ButtonLink, Card, Skeleton } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { periodsText } from '@/domain/substitution';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import styles from '../homeCard.module.css';

/** The roles that normally have something here: the card shows a skeleton or a retry line for them; other roles draw nothing until the server says so. */
const USUAL_ROLES: readonly RoleKey[] = ['teacher', 'principal', 'vice_principal', 'coordinator', 'section_head', 'administrative_officer'];

/**
 * Flow 13e, screen E5: substitutions on Home. A manager sees Away today, Still open and Starting soon with a link to the board;
 * a person with a proxy today sees "Your proxies today" with the next period and a link to My proxies. Anyone else, or a quiet day, sees nothing.
 * The card never blocks Home: loading is a skeleton and a failure is one small retry line.
 */
export function SubstitutionHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const inSchool = workspace?.kind === 'school' && workspace.roleKey !== 'parent' && workspace.roleKey !== 'student';
  const schoolId = inSchool ? (workspace.school?.id ?? '') : '';
  const usual = inSchool && USUAL_ROLES.includes(workspace.roleKey);
  const { data, isLoading, isError, refetch } = useGetSubstitutionHomeQuery({ schoolId }, { skip: !schoolId });
  if (!schoolId) return null;

  if (isLoading) {
    return usual ? (
      <Card icon={Shuffle} tone="info" title="Substitutions today">
        <Skeleton lines={3} />
      </Card>
    ) : null;
  }
  if (isError || !data) {
    if (!usual) return null;
    return (
      <Card icon={Shuffle} tone="info" title="Substitutions today">
        <div className={styles.stack}>
          <p className={styles.muted}>Substitutions could not be loaded.</p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  const chart = data.chart && (data.chart.away > 0 || data.chart.open > 0) ? data.chart : null;
  const mine = data.mine && data.mine.today > 0 ? data.mine : null;
  if (!chart && !mine) return null;
  const board = `/schools/${schoolId}/substitutions`;
  const mayOpenBoard = data.can.manage || data.can.log;

  return (
    <Card icon={Shuffle} tone="info" title={chart ? 'Substitutions today' : 'Your proxies today'}>
      <div className={styles.stack}>
        {chart && <ChartPart chart={chart} board={board} mayOpenBoard={mayOpenBoard} />}
        {mine && <MinePart mine={mine} withHeading={!!chart} />}
        <div className={styles.buttons}>
          {chart && mayOpenBoard && (
            <ButtonLink to={board} size="sm" variant="secondary">
              Open substitutions
            </ButtonLink>
          )}
          {mine && data.can.mine && (
            <ButtonLink to={`${board}/mine`} size="sm" variant="secondary">
              Open my proxies
            </ButtonLink>
          )}
        </div>
      </div>
    </Card>
  );
}

function ChartPart({ chart, board, mayOpenBoard }: { chart: NonNullable<SubHomeDto['chart']>; board: string; mayOpenBoard: boolean }) {
  return (
    <div className={styles.section}>
      <ul className={styles.tiles} aria-label="Substitutions today">
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Away today</span>
          <span className={styles.tileValue}>{chart.away}</span>
        </li>
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Still open</span>
          {chart.open > 0 && mayOpenBoard ? (
            <Link to={board} className={styles.tileLink}>
              {chart.open}
              <span className="sr-only">{` still open: ${periodsText(chart.open)}. Open substitutions`}</span>
            </Link>
          ) : (
            <span className={styles.tileValue}>{chart.open}</span>
          )}
        </li>
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Starting soon</span>
          <span className={styles.tileValue}>{chart.openSoon}</span>
        </li>
      </ul>
      {chart.openSoon > 0 && (
        <p className={styles.line}>
          <AlertTriangle size={16} aria-hidden="true" />{' '}
          {`${periodsText(chart.openSoon)} ${chart.openSoon === 1 ? 'starts' : 'start'} soon and ${chart.openSoon === 1 ? 'has' : 'have'} nobody to take ${chart.openSoon === 1 ? 'it' : 'them'}.`}
        </p>
      )}
    </div>
  );
}

function MinePart({ mine, withHeading }: { mine: NonNullable<SubHomeDto['mine']>; withHeading: boolean }) {
  return (
    <div className={styles.section}>
      {withHeading && <h3 className={styles.subTitle}>Your proxies today</h3>}
      <p className={styles.line}>{`You have ${mine.today} ${mine.today === 1 ? 'proxy' : 'proxies'} today.`}</p>
      <p className={styles.muted}>{mine.next ? `Next: ${mine.next.timeText}, ${mine.next.divisionLabel}, for ${mine.next.absentName}.` : 'That was the last one for today.'}</p>
    </div>
  );
}
