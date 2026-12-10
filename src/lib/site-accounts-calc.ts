const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function sum(values: number[]): number {
  return round2(values.reduce((acc, v) => acc + v, 0));
}

export function calcAttendanceAmount(workerCount: number, dailyRate: number): number {
  return round2(workerCount * dailyRate);
}

export function calcProfitLoss(
  totalReceived: number,
  totalLabour: number,
  totalMaterial: number,
  totalExpenses: number,
): number {
  return round2(totalReceived - totalLabour - totalMaterial - totalExpenses);
}

export function calcSiteTotals(rows: {
  labour: number[];
  material: number[];
  expenses: number[];
  payments: number[];
}): { totalLabour: number; totalMaterial: number; totalExpenses: number; totalReceived: number; profitLoss: number } {
  const totalLabour = sum(rows.labour);
  const totalMaterial = sum(rows.material);
  const totalExpenses = sum(rows.expenses);
  const totalReceived = sum(rows.payments);
  return {
    totalLabour,
    totalMaterial,
    totalExpenses,
    totalReceived,
    profitLoss: calcProfitLoss(totalReceived, totalLabour, totalMaterial, totalExpenses),
  };
}

// Maps one row of the site_totals view (sums may arrive as numbers, numeric
// strings, or null) to the app's totals shape.
export function siteTotalsFromSums(row: {
  total_labour: number | string | null;
  total_material: number | string | null;
  total_expenses: number | string | null;
  total_received: number | string | null;
}): { totalLabour: number; totalMaterial: number; totalExpenses: number; totalReceived: number; profitLoss: number } {
  const toAmount = (v: number | string | null) => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) ? round2(n) : 0;
  };
  const totalLabour = toAmount(row.total_labour);
  const totalMaterial = toAmount(row.total_material);
  const totalExpenses = toAmount(row.total_expenses);
  const totalReceived = toAmount(row.total_received);
  return {
    totalLabour,
    totalMaterial,
    totalExpenses,
    totalReceived,
    profitLoss: calcProfitLoss(totalReceived, totalLabour, totalMaterial, totalExpenses),
  };
}

function toIsoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Parses "17oct", "10 oct", or "24/10" into an ISO date in the given year.
function parseDayMonthToken(token: string, year: number): string | null {
  const named = token.match(/^(\d{1,2})\s*([a-z]{3,})$/i);
  if (named) {
    const month = MONTHS[named[2].slice(0, 3).toLowerCase()];
    return month ? toIsoDate(year, month, Number(named[1])) : null;
  }
  const numeric = token.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (numeric) {
    return toIsoDate(year, Number(numeric[2]), Number(numeric[1]));
  }
  return null;
}

export function parseDateOrRange(
  raw: string,
  defaultYear: number,
): { isoDate: string; rangeLabel?: string; ambiguous: boolean } {
  const trimmed = raw.trim();

  // Range such as "11oct - 17oct", "19/10--24/10", "01oct -10 oct": take the end date.
  const rangeParts = trimmed.split(/\s*(?:--|-|\bto\b)\s*/i);
  if (rangeParts.length === 2) {
    const start = parseDayMonthToken(rangeParts[0], defaultYear);
    const end = parseDayMonthToken(rangeParts[1], defaultYear);
    if (start && end) {
      return { isoDate: end, rangeLabel: trimmed, ambiguous: false };
    }
  }

  // Full numeric date, DD-MM-YYYY or DD/MM/YYYY.
  const full = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (full) {
    const day = Number(full[1]);
    const month = Number(full[2]);
    const year = Number(full[3]);
    const isoDate = toIsoDate(year, month, day);
    if (!isoDate) {
      throw new Error(`Invalid calendar date: "${raw}"`);
    }
    // Both parts <= 12 means the order cannot be trusted; keep the typed DD/MM guess for review.
    const ambiguous = day <= 12 && month <= 12;
    return { isoDate, ambiguous };
  }

  throw new Error(`Unrecognised date format: "${raw}"`);
}
