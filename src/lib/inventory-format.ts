import { Project, ProjectStatus, PropertyUnit } from '@/lib/types/crm';

/** ₹82 L, ₹1.38 Cr — the way prices are read out in Indian sales offices. */
export function formatMoneyShort(value: number): string {
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  if (value >= 1e5) return `₹${Math.round(value / 1e5)} L`;
  return `₹${value.toLocaleString('en-IN')}`;
}

/** "₹82 L to ₹1.21 Cr" for the given units, or null when there are none. */
export function priceRange(units: PropertyUnit[]): string | null {
  if (units.length === 0) return null;
  const prices = units.map((u) => u.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  return lo === hi ? formatMoneyShort(lo) : `${formatMoneyShort(lo)} to ${formatMoneyShort(hi)}`;
}

/** "Mar 2028" from a YYYY-MM-DD possession date. */
export function formatPossession(date?: string | null): string | null {
  if (!date) return null;
  const [y, m] = date.split('-').map(Number);
  if (!y || !m) return null;
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' });
}

const STATUS_TEXT: Record<ProjectStatus, string> = {
  Planning: 'Planning',
  'Under Construction': 'Under construction',
  'Ready to Move': 'Ready to move',
  'Sold Out': 'Sold out',
};

/** "Under construction, possession Mar 2028" */
export function projectStatusLine(project: Pick<Project, 'status' | 'possession_date'>): string {
  const status = STATUS_TEXT[project.status] ?? project.status;
  const possession = formatPossession(project.possession_date);
  const showPossession = possession && project.status !== 'Ready to Move' && project.status !== 'Sold Out';
  return showPossession ? `${status}, possession ${possession}` : status;
}

/** Last part of "A-702" for a small map tile. */
export function shortUnitNumber(unitNumber: string): string {
  const parts = unitNumber.split('-');
  return parts.length > 1 && parts[parts.length - 1] ? parts[parts.length - 1] : unitNumber;
}

export type BudgetBand = 'any' | 'lt50' | '50to100' | '100to200' | 'gt200';

export const BUDGET_BANDS: { value: BudgetBand; label: string }[] = [
  { value: 'any', label: 'Any budget' },
  { value: 'lt50', label: 'Under ₹50 L' },
  { value: '50to100', label: '₹50 L to ₹1 Cr' },
  { value: '100to200', label: '₹1 Cr to ₹2 Cr' },
  { value: 'gt200', label: 'Over ₹2 Cr' },
];

export function inBudget(price: number, band: BudgetBand): boolean {
  switch (band) {
    case 'lt50':
      return price < 5e6;
    case '50to100':
      return price >= 5e6 && price < 1e7;
    case '100to200':
      return price >= 1e7 && price < 2e7;
    case 'gt200':
      return price >= 2e7;
    default:
      return true;
  }
}
