/** Small rules of Flow 14b-II screens b15 (templates), b18 (student Notes tab) and b19 (Do not send notes), checked on the device before the server answers. */

/** A template is 8 to 300 characters (the limits come from the server); null when fine. */
export function checkTemplateText(text: string, min: number, max: number): string | null {
  const n = text.trim().length;
  return n >= min && n <= max ? null : `Write a template of ${min} to ${max} characters.`;
}

export const BLOCK_REASON_MIN = 5;
export const BLOCK_REASON_MAX = 200;
export const LETTER_MAX = 60;

/** The reason for "Do not send notes": 5 to 200 characters; null when fine. */
export function checkBlockReason(text: string): string | null {
  const n = text.trim().length;
  return n >= BLOCK_REASON_MIN && n <= BLOCK_REASON_MAX ? null : `Write a reason of ${BLOCK_REASON_MIN} to ${BLOCK_REASON_MAX} characters.`;
}

/** The optional letter or order reference: up to 60 characters; null when fine. */
export const checkLetterRef = (text: string): string | null => (text.trim().length > LETTER_MAX ? `Use at most ${LETTER_MAX} characters.` : null);

/** "Voice note · Note.m4a · 0:45" for a voice note of the demo (name and length only). */
export function voiceText(v: { name: string; durationSec: number }): string {
  const sec = Math.max(0, Math.round(v.durationSec));
  return `Voice note · ${v.name} · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
