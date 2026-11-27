import { MessageSquareText, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getDb } from '@/mock';
import styles from './DemoSms.module.css';

const POLL_MS = 500;
const AUTO_HIDE_MS = 60_000;

interface Sms {
  id: string;
  to: string;
  code: string;
  body: string;
}

/** "98250 30001" from a 10-digit mobile, the way a phone shows the number. */
const spaced = (mobile: string) => (/^\d{10}$/.test(mobile) ? `+91 ${mobile.slice(0, 5)} ${mobile.slice(5)}` : mobile);

/**
 * Fills the code the way the phone's keyboard does with an SMS code: it sets the `one-time-code`
 * input, and OtpField spreads the six digits over its cells and submits.
 */
function fillCode(code: string): boolean {
  const input = document.querySelector<HTMLInputElement>('input[autocomplete="one-time-code"]');
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (!input || input.disabled || !setValue) return false;
  input.focus();
  setValue.call(input, code);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/**
 * Demo stand-in for the phone in your pocket (mock mode only): when the simulated backend sends a
 * sign-in code, it slides in as an SMS notification with "Fill code", so a demo needs no developer panel.
 */
export default function DemoSms() {
  const [sms, setSms] = useState<Sms | null>(null);
  // Messages already in the outbox when the page loaded are old news; only new ones pop up.
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    seen.current ??= new Set(getDb().outbox.map((m) => m.id));
    const t = setInterval(() => {
      const known = seen.current ?? new Set<string>();
      const fresh = getDb().outbox.filter((m) => !known.has(m.id));
      if (fresh.length === 0) return;
      for (const m of fresh) known.add(m.id);
      // Sign-in sends the same code by SMS and WhatsApp: show it once, newest first.
      const latest = fresh.filter((m) => m.body.includes('sign-in code')).sort((a, b) => b.sentAt - a.sentAt)[0];
      if (!latest) return;
      const code = latest.body.match(/\b\d{6}\b/)?.[0];
      if (code) setSms({ id: latest.id, to: latest.to, code, body: latest.body });
    }, POLL_MS);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!sms) return;
    const t = setTimeout(() => setSms(null), AUTO_HIDE_MS);
    return () => clearTimeout(t);
  }, [sms]);

  if (!sms) return null;

  return (
    <div key={sms.id} className={styles.sms} role="status" aria-live="polite" aria-label="Demo SMS">
      <div className={styles.top}>
        <span className={styles.app}>
          <span className={styles.appIcon}>
            <MessageSquareText size={14} aria-hidden="true" />
          </span>
          Messages
        </span>
        <span className={styles.when}>now</span>
        <button type="button" className={styles.close} onClick={() => setSms(null)} aria-label="Dismiss message">
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.body}>
        <strong className={styles.sender}>VM-CMPSLY</strong>
        <p className={styles.text}>{sms.body}</p>
        <p className={styles.to}>To {spaced(sms.to)}</p>
      </div>
      <div className={styles.footer}>
        <span className={styles.code} aria-label={`Code ${sms.code.split('').join(' ')}`}>
          {sms.code}
        </span>
        <button
          type="button"
          className={styles.fill}
          onClick={() => {
            if (fillCode(sms.code)) setSms(null);
          }}
        >
          Fill code
        </button>
      </div>
      <p className={styles.demo}>Demo preview · in real use this arrives on your phone</p>
    </div>
  );
}
