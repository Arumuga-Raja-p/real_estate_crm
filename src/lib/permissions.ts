import { UserRole } from '@/lib/types/crm';

/**
 * Admins and sales reps manage inventory and Site Finance: properties,
 * towers and units; sites, labour types, supervisor assignments, and editing
 * or deleting any ledger entry. Site supervisors only record entries on their
 * own sites. The database enforces the same split (migration 017).
 */
export function hasManageAccess(role?: UserRole | null): boolean {
  return role === 'admin' || role === 'sales_rep';
}
