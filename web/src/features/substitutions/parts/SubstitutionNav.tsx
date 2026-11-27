import { NavLink } from 'react-router-dom';
import type { SubCan } from '@/api/dto/substitutions';
import styles from './subNav.module.css';

/** Flow 13e: the proxy screens of a school as one row of links under the page title. `can` hides the tabs a role cannot open. */
export function SubstitutionNav({ schoolId, can }: { schoolId: string; can?: Pick<SubCan, 'manage' | 'rules' | 'log'> | undefined }) {
  const base = `/schools/${schoolId}/substitutions`;
  const tabs = [
    { to: '', label: 'Board', end: true, show: !can || can.manage || can.log },
    { to: '/sheet', label: 'Printed sheet', end: false, show: !can || can.manage || can.log },
    { to: '/log', label: 'Log and allowance', end: false, show: !can || can.log },
    { to: '/rules', label: 'Rules', end: false, show: !can || can.rules || can.manage || can.log },
  ].filter((t) => t.show);
  return (
    <nav className={styles.nav} aria-label="Substitutions">
      {tabs.map((t) => (
        <NavLink key={t.label} to={`${base}${t.to}`} end={t.end} className={({ isActive }) => (isActive ? `${styles.link} ${styles.active}` : styles.link)}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
