import { ChevronRight, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar, Badge, Button, Drawer, EmptyState, TextField } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { ROLE_LABELS } from '@/domain/roles';
import { getDb } from '@/mock';
import styles from './DemoAccounts.module.css';

/** Groups in the order a pitch usually walks through them. Platform roles sign in on the console, so they are left out. */
const GROUPS: { title: string; roles: RoleKey[] }[] = [
  { title: 'Trust', roles: ['trustee'] },
  { title: 'School leadership', roles: ['principal', 'vice_principal', 'section_head', 'coordinator'] },
  { title: 'Office', roles: ['administrative_officer', 'counsellor', 'receptionist', 'accountant', 'cashier', 'hr_executive'] },
  { title: 'Teachers', roles: ['teacher'] },
  { title: 'Support staff', roles: ['department_staff', 'staff', 'driver'] },
  { title: 'Parents and students', roles: ['parent', 'student'] },
];
const RANK = new Map(GROUPS.flatMap((g, gi) => g.roles.map((r, ri) => [r, gi * 100 + ri] as const)));
const PREVIEW = 5;

interface Account {
  id: string;
  name: string;
  mobile: string;
  roles: string;
  invited: boolean;
  group: number;
  rank: number;
}

const spaced = (m: string) => `${m.slice(0, 5)} ${m.slice(5)}`;

function loadAccounts(): Account[] {
  const db = getDb();
  const schoolName = new Map(db.schools.map((s) => [s.id, s.name]));
  const out: Account[] = [];
  for (const p of db.people) {
    if (!p.mobile || p.status === 'left' || p.status === 'no_login') continue;
    const mine = db.assignments.filter((a) => a.personId === p.id && RANK.has(a.roleKey));
    if (mine.length === 0) continue;
    mine.sort((a, b) => (RANK.get(a.roleKey) ?? 0) - (RANK.get(b.roleKey) ?? 0));
    const labels = [
      ...new Set(
        mine.map((a) => {
          if (a.roleKey === 'trustee') return `Trustee${a.level ? ` (${a.level})` : ''}`;
          const school = a.schoolId ? schoolName.get(a.schoolId) : undefined;
          return school ? `${ROLE_LABELS[a.roleKey]} · ${school}` : ROLE_LABELS[a.roleKey];
        }),
      ),
    ];
    const rank = RANK.get(mine[0]?.roleKey ?? 'parent') ?? 0;
    out.push({ id: p.id, name: p.name, mobile: p.mobile, roles: labels.join(', '), invited: p.status === 'invited', group: Math.floor(rank / 100), rank });
  }
  return out.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}

interface DemoAccountsProps {
  /** Puts the chosen mobile number into the sign-in form. */
  onPick: (mobile: string) => void;
}

/** Sign-in page helper (mock mode only): the demo people, their roles and numbers, one tap to use a number. */
export default function DemoAccounts({ onPick }: DemoAccountsProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const accounts = useMemo(() => (open ? loadAccounts() : []), [open]);

  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const shown = q ? accounts.filter((a) => a.name.toLowerCase().includes(q) || a.roles.toLowerCase().includes(q) || (digits && a.mobile.includes(digits))) : accounts;

  const pick = (mobile: string) => {
    onPick(mobile);
    setOpen(false);
  };

  return (
    <>
      <div className={styles.divider}>
        <span>For the demo</span>
      </div>
      <Button variant="secondary" fullWidth onClick={() => setOpen(true)}>
        <Users size={18} aria-hidden="true" />
        View demo accounts
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Demo accounts"
        subtitle="Pick a person to sign in as. Their number goes into the form; the code then arrives as an SMS on screen."
        confirmClose={false}
      >
        <div className={styles.list}>
          <TextField
            label="Search"
            hideLabel
            placeholder="Search by name, role or number"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            prefixNode={<Search size={16} aria-hidden="true" />}
          />
          {shown.length === 0 && (
            <EmptyState icon={Search} title="No one matches">
              Try a name like Kiran, a role like Principal, or part of a number.
            </EmptyState>
          )}
          {GROUPS.map((g, gi) => {
            const rows = shown.filter((a) => a.group === gi);
            if (rows.length === 0) return null;
            const all = q !== '' || expanded.has(gi) || rows.length <= PREVIEW + 1;
            return (
              <section key={g.title} className={styles.group} aria-label={g.title}>
                <h3 className={styles.groupTitle}>
                  {g.title}
                  <span className={styles.count}>{rows.length}</span>
                </h3>
                <ul className={styles.rows}>
                  {(all ? rows : rows.slice(0, PREVIEW)).map((a) => (
                    <li key={a.id}>
                      <button type="button" className={styles.row} onClick={() => pick(a.mobile)}>
                        <Avatar name={a.name} />
                        <span className={styles.who}>
                          <span className={styles.name}>
                            {a.name}
                            {a.invited && <Badge tone="warning">Invite pending</Badge>}
                          </span>
                          <span className={styles.role}>{a.roles}</span>
                        </span>
                        <span className={styles.mobile}>{spaced(a.mobile)}</span>
                        <ChevronRight size={18} aria-hidden="true" className={styles.chevron} />
                      </button>
                    </li>
                  ))}
                </ul>
                {!all && (
                  <Button variant="ghost" size="sm" onClick={() => setExpanded((s) => new Set(s).add(gi))}>
                    Show all {rows.length}
                  </Button>
                )}
              </section>
            );
          })}
        </div>
      </Drawer>
    </>
  );
}
