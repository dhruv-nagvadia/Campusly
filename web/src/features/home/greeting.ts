/** "Good morning" before noon, "Good afternoon" until 5 pm, then "Good evening". */
export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** "Mon, 23 Nov 2026" */
export function longDate(now = new Date()): string {
  const day = now.toLocaleDateString('en-GB', { weekday: 'short' });
  const rest = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day}, ${rest}`;
}
