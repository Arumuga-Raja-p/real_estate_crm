import { MONTHS_LONG, addDaysIso, formatDayMonth, weekdayIndex } from './site-accounts-format';

/** An inclusive range of ISO dates. */
export interface DateRange {
  from: string;
  to: string;
}

export type RangePreset = 'thisWeek' | 'lastWeek' | 'thisMonth';

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthEnd(iso: string): string {
  const day = lastDayOfMonth(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)));
  return `${iso.slice(0, 8)}${String(day).padStart(2, '0')}`;
}

/** True when the range is exactly one calendar month (1st to last day). */
function isWholeMonth(range: DateRange): boolean {
  return range.from.slice(8) === '01' && range.to === monthEnd(range.from);
}

/**
 * This week and last week are Monday to Sunday; this month is the whole
 * calendar month. Both can include days after today.
 */
export function presetRange(preset: RangePreset, today: string): DateRange {
  if (preset === 'thisMonth') {
    const from = `${today.slice(0, 8)}01`;
    return { from, to: monthEnd(from) };
  }
  const monday = weekStart(today);
  const from = preset === 'thisWeek' ? monday : addDaysIso(monday, -7);
  return { from, to: addDaysIso(from, 6) };
}

/** The preset that shows exactly this range, or null for a custom range. */
export function matchingPreset(range: DateRange, today: string): RangePreset | null {
  const presets: RangePreset[] = ['thisWeek', 'lastWeek', 'thisMonth'];
  return presets.find((p) => {
    const r = presetRange(p, today);
    return r.from === range.from && r.to === range.to;
  }) ?? null;
}

/** Number of days in the range, counting both ends. */
export function rangeLength(range: DateRange): number {
  const ms = Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

/** Every date in the range, oldest first. */
export function rangeDays(range: DateRange): string[] {
  return Array.from({ length: Math.max(0, rangeLength(range)) }, (_, i) => addDaysIso(range.from, i));
}

/**
 * The range just before (-1) or after (+1) this one: a whole month moves by
 * one calendar month, anything else by its own length.
 */
export function shiftRange(range: DateRange, dir: -1 | 1): DateRange {
  if (isWholeMonth(range)) {
    const from = dir === -1 ? `${addDaysIso(range.from, -1).slice(0, 8)}01` : addDaysIso(range.to, 1);
    return { from, to: monthEnd(from) };
  }
  const days = rangeLength(range) * dir;
  return { from: addDaysIso(range.from, days), to: addDaysIso(range.to, days) };
}

/** '8 – 14 Dec 2026', '28 Dec 2026 – 3 Jan 2027', or 'December 2026'. */
export function rangeLabel(range: DateRange): string {
  if (isWholeMonth(range)) return `${MONTHS_LONG[Number(range.from.slice(5, 7)) - 1]} ${range.from.slice(0, 4)}`;
  if (range.from === range.to) return `${formatDayMonth(range.from)} ${range.from.slice(0, 4)}`;
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4);
  return `${formatDayMonth(range.from)}${sameYear ? '' : ` ${range.from.slice(0, 4)}`} – ${formatDayMonth(range.to)} ${range.to.slice(0, 4)}`;
}

/** Why a typed From–To range can't be used, or null when it's fine. */
export function validateRange(from: string, to: string, today: string, maxDays?: number): string | null {
  if (!from || !to) return 'Choose both a from and a to date.';
  if (from > to) return 'The from date must be on or before the to date.';
  if (to > today) return 'The to date cannot be in the future.';
  if (maxDays && rangeLength({ from, to }) > maxDays) return `Choose ${maxDays} days or fewer.`;
  return null;
}

/** Monday of the week containing `iso` (matches Postgres date_trunc('week')). */
export function weekStart(iso: string): string {
  const offset = (weekdayIndex(iso) + 6) % 7;
  return addDaysIso(iso, -offset);
}

export interface WeekSpend {
  weekStart: string;
  labour: number;
  material: number;
  expenses: number;
}

/**
 * The last `count` Monday-start weeks ending with the week containing
 * `today`, oldest first, filled from `rows` (weeks with no entries are 0).
 */
export function fillWeeks(
  rows: { week_start: string; labour: number | string | null; material: number | string | null; expenses: number | string | null }[],
  today: string,
  count: number
): WeekSpend[] {
  const byWeek = new Map(rows.map((r) => [r.week_start.slice(0, 10), r]));
  const current = weekStart(today);
  const weeks: WeekSpend[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const start = addDaysIso(current, -7 * i);
    const row = byWeek.get(start);
    weeks.push({
      weekStart: start,
      labour: Number(row?.labour ?? 0) || 0,
      material: Number(row?.material ?? 0) || 0,
      expenses: Number(row?.expenses ?? 0) || 0,
    });
  }
  return weeks;
}

export type ReportPeriod = 'month' | 'quarter' | 'all';

/** Inclusive date range for an overall-report period; null means all time. */
export function reportRange(period: ReportPeriod, today: string): { from: string; to: string } | null {
  if (period === 'all') return null;
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (period === 'month') return { from: `${today.slice(0, 8)}01`, to: today };
  // This month and the two before it.
  const startMonth = month - 2;
  const y = startMonth <= 0 ? year - 1 : year;
  const m = startMonth <= 0 ? startMonth + 12 : startMonth;
  return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: today };
}
