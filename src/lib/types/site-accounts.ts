export type SiteStatus = 'Active' | 'Completed' | 'On Hold';

export interface ConstructionSite {
  id: string; name: string; location?: string | null; client_name?: string | null;
  status: SiteStatus; created_at: string; updated_at: string;
}

export interface SiteAssignment {
  id: string; site_id: string; user_id: string; created_at: string;
}

export interface LabourType {
  id: string; site_id: string; name: string; daily_rate: number; is_active: boolean; created_at: string;
}

export interface LabourAttendance {
  id: string; site_id: string; labour_type_id: string; work_date: string;
  worker_count: number; rate_at_entry: number; amount: number;
  entered_by?: string | null; notes?: string | null; created_at: string; updated_at: string;
  labour_type?: LabourType;
}

export interface MaterialPurchase {
  id: string; site_id: string; purchase_date: string; item: string; quantity?: string | null;
  supplier?: string | null; amount: number; entered_by?: string | null; notes?: string | null;
  created_at: string; updated_at: string;
}

export interface SiteExpense {
  id: string; site_id: string; expense_date: string; particular: string; amount: number;
  entered_by?: string | null; notes?: string | null; created_at: string; updated_at: string;
}

export interface ClientPayment {
  id: string; site_id: string; payment_date: string; particular?: string | null; amount: number;
  entered_by?: string | null; notes?: string | null; created_at: string; updated_at: string;
}

export interface SiteTotals {
  totalLabour: number; totalMaterial: number; totalExpenses: number; totalReceived: number; profitLoss: number;
  /** Most recent entry date of any kind (from the site_totals view, migration 014). */
  lastEntryDate?: string | null;
}

export type LedgerKind = 'material' | 'expense' | 'payment';
