// Display helpers shared by the Site Accounts screens. Dates are ISO
// 'yyyy-MM-dd' strings (what Postgres DATE columns return) and are handled
// as UTC calendar dates so a browser's time zone never shifts a day.

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const inrFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹12,34,567 (Indian grouping); negative values get a minus sign. */
export function formatInr(value: number): string {
  const sign = value < 0 ? '−' : '';
  return `${sign}₹${inrFormatter.format(Math.abs(Math.round(value)))}`;
}

/** Short form for tight spaces: ₹2.45 Cr, ₹12.3L, ₹9.4k, ₹850. */
export function formatInrCompact(value: number): string {
  const abs = Math.abs(value);
  let body: string;
  if (abs >= 1e7) body = `${(abs / 1e7).toFixed(2)} Cr`;
  else if (abs >= 1e5) body = `${(abs / 1e5).toFixed(1)}L`;
  else if (abs >= 1e3) body = `${(abs / 1e3).toFixed(1)}k`;
  else body = String(Math.round(abs));
  return `${value < 0 ? '−' : ''}₹${body}`;
}

function parseIso(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`);
}

export function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today's calendar date in the browser's local time zone, as ISO. */
export function localTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIso(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

export function weekdayIndex(iso: string): number {
  return parseIso(iso).getUTCDay();
}

/** '4 Dec' */
export function formatDayMonth(iso: string): string {
  const d = parseIso(iso);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
}

/** '4 Dec 2026' */
export function formatDate(iso: string): string {
  const d = parseIso(iso);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** 'Thu 4 Dec' */
export function formatWeekdayDate(iso: string): string {
  return `${WEEKDAYS[weekdayIndex(iso)]} ${formatDayMonth(iso)}`;
}

export function netTone(value: number): string {
  return value >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400';
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Spending category colours, chosen to differ in lightness as well as hue. */
export const CATEGORY_COLORS = {
  labour: '#24507A',
  material: '#E0A23B',
  expenses: '#8FA6B8',
} as const;
