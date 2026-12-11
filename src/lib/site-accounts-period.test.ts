import { describe, it, expect } from 'vitest';
import {
  fillWeeks, matchingPreset, presetRange, rangeDays, rangeLabel, rangeLength, reportRange, shiftRange, validateRange, weekStart,
} from './site-accounts-period';
import { toCsv } from './csv';
import { formatInr, formatInrCompact } from './site-accounts-format';

const TODAY = '2026-12-10'; // a Thursday

describe('date ranges', () => {
  it('this week and last week are Monday to Sunday', () => {
    expect(presetRange('thisWeek', TODAY)).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(presetRange('lastWeek', TODAY)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    // A Sunday belongs to the week that started the Monday before.
    expect(presetRange('thisWeek', '2026-12-13')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    // Across a year boundary.
    expect(presetRange('thisWeek', '2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });

  it('this month is the whole calendar month, including days after today', () => {
    const month = presetRange('thisMonth', TODAY);
    expect(month).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(rangeDays(month)).toHaveLength(31);
    expect(rangeLabel(month)).toBe('December 2026');
  });

  it('matchingPreset recognises a preset range and nothing else', () => {
    expect(matchingPreset(presetRange('lastWeek', TODAY), TODAY)).toBe('lastWeek');
    expect(matchingPreset(shiftRange(presetRange('thisWeek', TODAY), -1), TODAY)).toBe('lastWeek');
    expect(matchingPreset({ from: '2026-12-01', to: '2026-12-10' }, TODAY)).toBeNull();
  });

  it('shifting moves whole months by a month and other ranges by their length', () => {
    expect(shiftRange({ from: '2026-12-01', to: '2026-12-31' }, -1)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(shiftRange({ from: '2027-01-01', to: '2027-01-31' }, -1)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(shiftRange({ from: '2028-01-01', to: '2028-01-31' }, 1)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(shiftRange({ from: '2026-12-07', to: '2026-12-13' }, -1)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(shiftRange({ from: '2026-12-01', to: '2026-12-10' }, 1)).toEqual({ from: '2026-12-11', to: '2026-12-20' });
  });

  it('counts and labels ranges', () => {
    expect(rangeLength({ from: '2026-12-07', to: '2026-12-13' })).toBe(7);
    expect(rangeLabel({ from: '2026-12-07', to: '2026-12-13' })).toBe('7 Dec – 13 Dec 2026');
    expect(rangeLabel({ from: '2026-12-28', to: '2027-01-03' })).toBe('28 Dec 2026 – 3 Jan 2027');
  });

  it('validates a typed range', () => {
    expect(validateRange('', TODAY, TODAY)).toMatch(/both/);
    expect(validateRange('2026-12-09', '2026-12-01', TODAY)).toMatch(/on or before/);
    expect(validateRange('2026-12-01', '2026-12-11', TODAY)).toMatch(/future/);
    expect(validateRange('2026-11-01', '2026-12-02', TODAY, 31)).toMatch(/31 days or fewer/);
    expect(validateRange('2026-11-02', '2026-12-02', TODAY, 31)).toBeNull();
  });
});

describe('weeks', () => {
  it('weekStart is the Monday of the week (Postgres date_trunc)', () => {
    expect(weekStart('2026-12-10')).toBe('2026-12-07');
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sunday belongs to the previous week
  });

  it('fillWeeks returns oldest-first weeks with gaps as zero', () => {
    const weeks = fillWeeks(
      [{ week_start: '2026-12-07', labour: '1200.50', material: null, expenses: 300 }],
      TODAY,
      3
    );
    expect(weeks.map((w) => w.weekStart)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(weeks[0]).toEqual({ weekStart: '2026-11-23', labour: 0, material: 0, expenses: 0 });
    expect(weeks[2]).toEqual({ weekStart: '2026-12-07', labour: 1200.5, material: 0, expenses: 300 });
  });
});

describe('reportRange', () => {
  it('this month, last 3 months across a year boundary, all time', () => {
    expect(reportRange('month', TODAY)).toEqual({ from: '2026-12-01', to: TODAY });
    expect(reportRange('quarter', TODAY)).toEqual({ from: '2026-10-01', to: TODAY });
    expect(reportRange('quarter', '2027-01-20')).toEqual({ from: '2026-11-01', to: '2027-01-20' });
    expect(reportRange('all', TODAY)).toBeNull();
  });
});

describe('toCsv', () => {
  it('quotes commas, quotes and newlines, and neutralises formulas', () => {
    const csv = toCsv(['Item', 'Amount'], [['Cement, OPC 53', 19500], ['He said "ok"', 1], ['=HYPERLINK("x")', null], ['line\nbreak', 2.5]]);
    expect(csv.split('\r\n')).toEqual([
      'Item,Amount',
      '"Cement, OPC 53",19500',
      '"He said ""ok""",1',
      `"'=HYPERLINK(""x"")",`,
      '"line\nbreak",2.5',
    ]);
  });
});

describe('money formatting', () => {
  it('uses Indian grouping and compact units', () => {
    expect(formatInr(1234567)).toBe('₹12,34,567');
    expect(formatInr(-500)).toBe('−₹500');
    expect(formatInrCompact(24500000)).toBe('₹2.45 Cr');
    expect(formatInrCompact(1234567)).toBe('₹12.3L');
    expect(formatInrCompact(9400)).toBe('₹9.4k');
    expect(formatInrCompact(-850)).toBe('−₹850');
  });
});
