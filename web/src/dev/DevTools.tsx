import { Wrench, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { baseApi } from '@/api/baseApi';
import { useAppDispatch } from '@/app/hooks';
import { sessionCleared } from '@/features/session/sessionSlice';
import { ROLE_LABELS } from '@/domain/roles';
import { DEMO_PASSWORD, failNextRequest, getDb, resetMockDb, setMockLatency, totpCode } from '@/mock';
import { HttpError } from '@/mock/http';
import { formatTime } from '@/lib/format';
import { PHONE_LOCATIONS, PHONE_LOCATION_LABELS } from '@/domain/staffAttendance';
import { resetPhone, setPhoneLocation, setPhoneOnline, setPhoneSkew, usePhone } from '@/lib/phoneSim';
import styles from './DevTools.module.css';

const VISIBLE_KEY = 'campusly.devtools';

const readVisible = (): boolean => {
  try {
    return localStorage.getItem(VISIBLE_KEY) === 'shown';
  } catch {
    return false;
  }
};

/**
 * Developer panel, shown only in mock mode during development (or when VITE_SHOW_DEV_TOOLS=true).
 * It stands in for the things a real phone or inbox would give you: the SMS with the OTP, and the list
 * of demo accounts. It never ships to production: App.tsx loads it lazily behind that flag.
 * The wrench stays hidden so a demo screen looks clean (sign-in codes arrive through DemoSms);
 * Alt+Shift+D shows or hides it, and the choice is remembered in this browser.
 */
export default function DevTools() {
  const dispatch = useAppDispatch();
  const [visible, setVisible] = useState(readVisible);
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  const [slow, setSlow] = useState(false);
  const phone = usePhone();

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.altKey && e.shiftKey && e.code === 'KeyD')) return;
      e.preventDefault();
      setVisible((v) => {
        try {
          localStorage.setItem(VISIBLE_KEY, v ? 'hidden' : 'shown');
        } catch {
          // Storage blocked: the choice lasts for this page only.
        }
        if (v) setOpen(false);
        return !v;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!visible) return null;

  if (!open) {
    return (
      <button type="button" className={styles.fab} onClick={() => setOpen(true)} aria-label="Open developer tools">
        <Wrench size={18} aria-hidden="true" />
      </button>
    );
  }

  const db = getDb();
  // Newest first by time. Sign-in codes get their own block on top, so a burst of reminder messages cannot push a new code out of the list.
  const newest = [...db.outbox].sort((x, y) => y.sentAt - x.sentAt);
  const isCode = (body: string) => body.includes('sign-in code');
  const codes = newest.filter((m) => isCode(m.body)).slice(0, 3);
  const outbox = newest.filter((m) => !isCode(m.body)).slice(0, 8);
  const accounts = db.people
    .filter((p) => p.mobile || p.email)
    .map((p) => ({
      person: p,
      roles: db.assignments.filter((a) => a.personId === p.id).map((a) => ROLE_LABELS[a.roleKey] + (a.level ? ` (${a.level})` : '')),
    }));
  const consoleUser = db.people.find((p) => p.authenticatorSecret);

  const reset = () => {
    resetMockDb();
    dispatch(sessionCleared());
    dispatch(baseApi.util.resetApiState());
    window.location.assign('/sign-in');
  };

  return (
    <aside className={styles.panel} aria-label="Developer tools">
      <header className={styles.header}>
        <strong>Dev tools · simulated backend</strong>
        <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close developer tools">
          <X size={16} aria-hidden="true" />
        </button>
      </header>

      <section>
        <h3>Latest sign-in codes</h3>
        {codes.length === 0 ? (
          <p className={styles.muted}>No code yet. Ask for an OTP on the sign-in page.</p>
        ) : (
          <ul className={styles.list}>
            {codes.map((m) => (
              <li key={m.id}>
                <span className={styles.muted}>
                  {formatTime(m.sentAt)} · {m.channel} · {m.to}
                </span>
                <span>{m.body}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3>Other messages sent (SMS, WhatsApp, email)</h3>
        {outbox.length === 0 ? (
          <p className={styles.muted}>Nothing else sent yet.</p>
        ) : (
          <ul className={styles.list}>
            {outbox.map((m) => (
              <li key={m.id}>
                <span className={styles.muted}>
                  {formatTime(m.sentAt)} · {m.channel} · {m.to}
                </span>
                <span>{m.body}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {consoleUser?.authenticatorSecret && (
        <section>
          <h3>Authenticator code ({consoleUser.name})</h3>
          <p className={styles.code}>{totpCode(consoleUser.authenticatorSecret)}</p>
          <p className={styles.muted}>Key: {consoleUser.authenticatorSecret}. Changes every 30 seconds.</p>
        </section>
      )}

      <section>
        <h3>Demo accounts</h3>
        <p className={styles.muted}>Email accounts use the password {DEMO_PASSWORD}. OTPs appear above.</p>
        <ul className={styles.list}>
          {accounts.map(({ person, roles }) => (
            <li key={person.id}>
              <strong>{person.name}</strong>
              <span className={styles.muted}>
                {person.mobile || 'no mobile'}
                {person.email ? ` · ${person.email}` : ''}
              </span>
              <span className={styles.muted}>{roles.join(', ') || person.status}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.phone}>
        <h3>My phone (staff punch)</h3>
        <p className={styles.muted}>Stands in for the GPS, the network and the clock of the phone that presses Punch In.</p>
        <label>
          Location
          <select value={phone.location} onChange={(e) => setPhoneLocation(e.target.value as (typeof PHONE_LOCATIONS)[number])}>
            {PHONE_LOCATIONS.map((l) => (
              <option key={l} value={l}>
                {PHONE_LOCATION_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Network
          <select value={phone.online ? 'online' : 'offline'} onChange={(e) => setPhoneOnline(e.target.value === 'online')}>
            <option value="online">Online</option>
            <option value="offline">Offline (punches wait on the phone)</option>
          </select>
        </label>
        <label>
          Phone clock
          <select value={String(phone.skewMin)} onChange={(e) => setPhoneSkew(Number(e.target.value))}>
            <option value="0">Correct</option>
            <option value="10">10 minutes ahead</option>
            <option value="-10">10 minutes behind</option>
          </select>
        </label>
        <p className={styles.muted}>Waiting to send: {phone.queue.length}</p>
        <button type="button" onClick={resetPhone}>
          Reset the phone
        </button>
      </section>

      <section className={styles.actions}>
        <h3>Simulate</h3>
        <button type="button" onClick={() => failNextRequest(new HttpError(500, 'SERVER_ERROR', 'Something went wrong. Please try again.'))}>
          Fail the next request
        </button>
        <button
          type="button"
          onClick={() => {
            setMockLatency(slow ? 300 : 2500);
            setSlow(!slow);
          }}
        >
          {slow ? 'Normal speed' : 'Slow network (2.5 s)'}
        </button>
        <button type="button" onClick={reset}>
          Reset demo data and sign out
        </button>
      </section>
    </aside>
  );
}
