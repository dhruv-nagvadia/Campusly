import { NavLink } from 'react-router-dom';
import styles from './staffAttNav.module.css';

const TABS = [
  { to: '', label: 'Today', end: true },
  { to: '/shifts', label: 'Shifts and settings', end: false },
  { to: '/devices', label: 'Devices and import', end: false },
  { to: '/months', label: 'Months', end: false },
];

/** Flow 13d: the four staff attendance screens of the whole school, as one row of links under the page title. */
export function StaffAttNav({ schoolId }: { schoolId: string }) {
  return (
    <nav className={styles.nav} aria-label="Staff attendance">
      {TABS.map((t) => (
        <NavLink key={t.label} to={`/schools/${schoolId}/staff-attendance${t.to}`} end={t.end} className={({ isActive }) => (isActive ? `${styles.link} ${styles.active}` : styles.link)}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
