import { createClient } from './supabase/client';
import { calcAttendanceAmount, siteTotalsFromSums } from './site-accounts-calc';
import {
  ConstructionSite,
  SiteAssignment,
  LabourType,
  LabourAttendance,
  MaterialPurchase,
  SiteExpense,
  ClientPayment,
  SiteTotals,
  SiteStatus,
} from './types/site-accounts';

function requireClient() {
  const supabase = createClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

// RLS lets only the row's author (or an admin) update it. A blocked UPDATE is
// not an error in PostgREST — it just matches 0 rows — so callers select the
// updated ids back and use this to turn "nothing changed" into a real error.
function assertUpdated(data: unknown[] | null): void {
  if (!data || data.length === 0) {
    throw new Error('You can only edit entries you added.');
  }
}

const SITE_TOTALS_COLUMNS = 'site_id, total_labour, total_material, total_expenses, total_received';
type SiteTotalsRow = {
  site_id: string;
  total_labour: number | string | null;
  total_material: number | string | null;
  total_expenses: number | string | null;
  total_received: number | string | null;
};

export const siteAccountsService = {
  async getSites(): Promise<ConstructionSite[]> {
    const { data, error } = await requireClient()
      .from('construction_sites')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data as ConstructionSite[];
  },

  async getSite(id: string): Promise<ConstructionSite | null> {
    const { data, error } = await requireClient()
      .from('construction_sites')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data as ConstructionSite | null;
  },

  async createSite(
    input: Pick<ConstructionSite, 'name' | 'location' | 'client_name'>
  ): Promise<ConstructionSite> {
    const { data, error } = await requireClient()
      .from('construction_sites')
      .insert(input)
      .select()
      .single();
    if (error) throw error;
    return data as ConstructionSite;
  },

  async updateSiteStatus(id: string, status: SiteStatus): Promise<void> {
    const { error } = await requireClient()
      .from('construction_sites')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  },

  async getAssignedSiteIds(userId: string): Promise<string[]> {
    const { data, error } = await requireClient()
      .from('site_assignments')
      .select('site_id')
      .eq('user_id', userId);
    if (error) throw error;
    return (data as { site_id: string }[]).map((row) => row.site_id);
  },

  async getSiteAssignments(siteId: string): Promise<SiteAssignment[]> {
    const { data, error } = await requireClient()
      .from('site_assignments')
      .select('*')
      .eq('site_id', siteId);
    if (error) throw error;
    return data as SiteAssignment[];
  },

  async assignUserToSite(siteId: string, userId: string): Promise<void> {
    const { error } = await requireClient()
      .from('site_assignments')
      .insert({ site_id: siteId, user_id: userId });
    if (error) throw error;
  },

  async unassignUserFromSite(siteId: string, userId: string): Promise<void> {
    const { error } = await requireClient()
      .from('site_assignments')
      .delete()
      .eq('site_id', siteId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async getLabourTypes(siteId: string): Promise<LabourType[]> {
    const { data, error } = await requireClient()
      .from('labour_types')
      .select('*')
      .eq('site_id', siteId);
    if (error) throw error;
    return data as LabourType[];
  },

  async createLabourType(siteId: string, name: string, dailyRate: number): Promise<LabourType> {
    const { data, error } = await requireClient()
      .from('labour_types')
      .insert({ site_id: siteId, name, daily_rate: dailyRate, is_active: true })
      .select()
      .single();
    if (error) throw error;
    return data as LabourType;
  },

  async updateLabourTypeRate(id: string, dailyRate: number): Promise<void> {
    const { error } = await requireClient()
      .from('labour_types')
      .update({ daily_rate: dailyRate })
      .eq('id', id);
    if (error) throw error;
  },

  async getAttendance(siteId: string, workDate?: string): Promise<LabourAttendance[]> {
    let query = requireClient()
      .from('labour_attendance')
      .select('*, labour_type:labour_types(*)')
      .eq('site_id', siteId);
    if (workDate) {
      query = query.eq('work_date', workDate);
    }
    const { data, error } = await query.order('work_date', { ascending: false });
    if (error) throw error;
    return data as LabourAttendance[];
  },

  // Most recent attendance rows, newest first. A day holds at most one row per
  // labour type (unique site/type/date), so rowLimit = days × labour types
  // always covers that many complete days.
  async getRecentAttendance(siteId: string, rowLimit: number): Promise<LabourAttendance[]> {
    if (rowLimit <= 0) return [];
    const { data, error } = await requireClient()
      .from('labour_attendance')
      .select('*, labour_type:labour_types(*)')
      .eq('site_id', siteId)
      .order('work_date', { ascending: false })
      .limit(rowLimit);
    if (error) throw error;
    return data as LabourAttendance[];
  },

  async upsertAttendance(input: {
    siteId: string;
    labourTypeId: string;
    workDate: string;
    workerCount: number;
    enteredBy: string;
  }): Promise<LabourAttendance> {
    // Check for an existing row for this (site_id, labour_type_id, work_date)
    // first. Editing an existing day must NOT rewrite its locked-in
    // rate_at_entry to today's daily_rate, and must NOT reassign entered_by
    // to whoever is editing it now — both would corrupt historical data.
    const { data: existingRow, error: existingError } = await requireClient()
      .from('labour_attendance')
      .select('rate_at_entry, entered_by')
      .eq('site_id', input.siteId)
      .eq('labour_type_id', input.labourTypeId)
      .eq('work_date', input.workDate)
      .maybeSingle();
    if (existingError) throw existingError;

    let rateAtEntry: number;
    let enteredBy: string;

    if (existingRow) {
      // Editing an existing day: preserve its original rate and author.
      const existing = existingRow as { rate_at_entry: number; entered_by: string };
      rateAtEntry = existing.rate_at_entry;
      enteredBy = existing.entered_by;
    } else {
      // Brand-new entry: snapshot today's rate and record the current caller.
      const { data: labourType, error: labourTypeError } = await requireClient()
        .from('labour_types')
        .select('daily_rate')
        .eq('id', input.labourTypeId)
        .single();
      if (labourTypeError) throw labourTypeError;

      rateAtEntry = (labourType as { daily_rate: number }).daily_rate;
      enteredBy = input.enteredBy;
    }

    const amount = calcAttendanceAmount(input.workerCount, rateAtEntry);

    const { data, error } = await requireClient()
      .from('labour_attendance')
      .upsert(
        {
          site_id: input.siteId,
          labour_type_id: input.labourTypeId,
          work_date: input.workDate,
          worker_count: input.workerCount,
          rate_at_entry: rateAtEntry,
          amount,
          entered_by: enteredBy,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'site_id,labour_type_id,work_date' }
      )
      .select()
      .single();
    if (error) throw error;
    return data as LabourAttendance;
  },

  async getMaterialPurchases(siteId: string): Promise<MaterialPurchase[]> {
    const { data, error } = await requireClient()
      .from('material_purchases')
      .select('*')
      .eq('site_id', siteId)
      .order('purchase_date', { ascending: false });
    if (error) throw error;
    return data as MaterialPurchase[];
  },

  async addMaterialPurchase(
    input: Omit<MaterialPurchase, 'id' | 'created_at' | 'updated_at'>
  ): Promise<MaterialPurchase> {
    const { data, error } = await requireClient()
      .from('material_purchases')
      .insert(input)
      .select()
      .single();
    if (error) throw error;
    return data as MaterialPurchase;
  },

  async updateMaterialPurchase(
    id: string,
    patch: Partial<Pick<MaterialPurchase, 'item' | 'quantity' | 'supplier' | 'amount'>>
  ): Promise<void> {
    const { data, error } = await requireClient()
      .from('material_purchases')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id');
    if (error) throw error;
    assertUpdated(data);
  },

  async deleteMaterialPurchase(id: string): Promise<void> {
    const { error } = await requireClient()
      .from('material_purchases')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  async getSiteExpenses(siteId: string): Promise<SiteExpense[]> {
    const { data, error } = await requireClient()
      .from('site_expenses')
      .select('*')
      .eq('site_id', siteId)
      .order('expense_date', { ascending: false });
    if (error) throw error;
    return data as SiteExpense[];
  },

  async addSiteExpense(
    input: Omit<SiteExpense, 'id' | 'created_at' | 'updated_at'>
  ): Promise<SiteExpense> {
    const { data, error } = await requireClient()
      .from('site_expenses')
      .insert(input)
      .select()
      .single();
    if (error) throw error;
    return data as SiteExpense;
  },

  async updateSiteExpense(
    id: string,
    patch: Partial<Pick<SiteExpense, 'particular' | 'amount'>>
  ): Promise<void> {
    const { data, error } = await requireClient()
      .from('site_expenses')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id');
    if (error) throw error;
    assertUpdated(data);
  },

  async deleteSiteExpense(id: string): Promise<void> {
    const { error } = await requireClient()
      .from('site_expenses')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  async getClientPayments(siteId: string): Promise<ClientPayment[]> {
    const { data, error } = await requireClient()
      .from('client_payments')
      .select('*')
      .eq('site_id', siteId)
      .order('payment_date', { ascending: false });
    if (error) throw error;
    return data as ClientPayment[];
  },

  async addClientPayment(
    input: Omit<ClientPayment, 'id' | 'created_at' | 'updated_at'>
  ): Promise<ClientPayment> {
    const { data, error } = await requireClient()
      .from('client_payments')
      .insert(input)
      .select()
      .single();
    if (error) throw error;
    return data as ClientPayment;
  },

  async updateClientPayment(
    id: string,
    patch: Partial<Pick<ClientPayment, 'particular' | 'amount' | 'payment_date'>>
  ): Promise<void> {
    const { data, error } = await requireClient()
      .from('client_payments')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id');
    if (error) throw error;
    assertUpdated(data);
  },

  async deleteClientPayment(id: string): Promise<void> {
    const { error } = await requireClient()
      .from('client_payments')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  async deleteAttendance(id: string): Promise<void> {
    const { error } = await requireClient()
      .from('labour_attendance')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  // Totals come from the site_totals view (migration 013), summed in the
  // database under the caller's RLS, so they stay correct past 1,000 rows.
  async getSiteTotals(siteId: string): Promise<SiteTotals> {
    const { data, error } = await requireClient()
      .from('site_totals')
      .select(SITE_TOTALS_COLUMNS)
      .eq('site_id', siteId)
      .maybeSingle();
    if (error) throw error;
    return siteTotalsFromSums(
      (data as SiteTotalsRow | null) ?? {
        total_labour: 0, total_material: 0, total_expenses: 0, total_received: 0,
      }
    );
  },

  // Totals for every site the caller can see, in one request. Keyed by site id.
  async getAllSiteTotals(): Promise<Record<string, SiteTotals>> {
    const { data, error } = await requireClient()
      .from('site_totals')
      .select(SITE_TOTALS_COLUMNS);
    if (error) throw error;
    const result: Record<string, SiteTotals> = {};
    for (const row of (data ?? []) as SiteTotalsRow[]) {
      result[row.site_id] = siteTotalsFromSums(row);
    }
    return result;
  },
};
