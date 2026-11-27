/**
 * Simulated authenticator codes for the mock backend. Not real TOTP (no HMAC): a real backend uses
 * RFC 6238. The dev tools panel shows the current code so the console flow can be tried by hand.
 */

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

const STEP_MS = 30_000;

export function totpCode(secret: string, now: number = Date.now()): string {
  const step = Math.floor(now / STEP_MS);
  return String(hash(`${secret}:${step}`) % 1_000_000).padStart(6, '0');
}

/** 30 s window, one step either side is accepted (flow 1 brief, screen 15). */
export function totpValid(secret: string, code: string, now: number = Date.now()): boolean {
  return [-1, 0, 1].some((d) => totpCode(secret, now + d * STEP_MS) === code);
}
