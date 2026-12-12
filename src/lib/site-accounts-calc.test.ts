import { describe, it, expect } from 'vitest';
import { calcAttendanceAmount, calcProfitLoss, calcSiteTotals, parseDateOrRange, siteTotalsFromSums } from './site-accounts-calc';

describe('calcAttendanceAmount', () => {
  it('handles fractional worker counts', () => {
    expect(calcAttendanceAmount(19.5, 1400)).toBe(27300);
  });
  it('handles whole counts', () => {
    expect(calcAttendanceAmount(8, 1200)).toBe(9600);
  });
});

describe('calcProfitLoss', () => {
  it('nets all three expense categories against payments received', () => {
    expect(calcProfitLoss(100000, 30000, 20000, 5000)).toBe(45000);
  });
});

describe('calcSiteTotals', () => {
  it('returns all zeros for a site with no rows', () => {
    const result = calcSiteTotals({ labour: [], material: [], expenses: [], payments: [] });
    expect(result).toEqual({ totalLabour: 0, totalMaterial: 0, totalExpenses: 0, totalReceived: 0, profitLoss: 0 });
  });
});

describe('parseDateOrRange', () => {
  it('parses an unambiguous DD-MM-YYYY string', () => {
    expect(parseDateOrRange('13-10-2026', 2026)).toEqual({ isoDate: '2026-10-13', ambiguous: false });
  });
  it('parses an unambiguous DD/MM/YYYY string', () => {
    expect(parseDateOrRange('17/06/2026', 2026)).toEqual({ isoDate: '2026-06-17', ambiguous: false });
  });
  it('takes the end date of a range and keeps the label', () => {
    expect(parseDateOrRange('11oct - 17oct', 2026)).toEqual({ isoDate: '2026-10-17', rangeLabel: '11oct - 17oct', ambiguous: false });
  });
  it('flags a day <= 12 numeric date as ambiguous instead of guessing', () => {
    // e.g. "10/01/2026" could mean 10 Jan or, if really DD/MM typed and
    // misread, something else entirely — day <= 12 on both sides is unsafe to resolve automatically.
    const result = parseDateOrRange('10/01/2026', 2026);
    expect(result.ambiguous).toBe(true);
  });
});

describe('siteTotalsFromSums', () => {
  it('converts numeric strings from the site_totals view and computes profit/loss', () => {
    expect(
      siteTotalsFromSums({ total_labour: '30000.50', total_material: 20000, total_expenses: '4999.5', total_received: '100000' })
    ).toEqual({ totalLabour: 30000.5, totalMaterial: 20000, totalExpenses: 4999.5, totalReceived: 100000, profitLoss: 45000 });
  });
  it('treats null sums (no rows, or hidden by RLS) as zero', () => {
    expect(
      siteTotalsFromSums({ total_labour: null, total_material: null, total_expenses: 1200, total_received: null })
    ).toEqual({ totalLabour: 0, totalMaterial: 0, totalExpenses: 1200, totalReceived: 0, profitLoss: -1200 });
  });
});
