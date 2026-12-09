import { createClient } from './supabase/client';
import { calcAttendanceAmount, calcSiteTotals } from './site-accounts-calc';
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
    const { error } = await requireClient()
      .from('material_purchases')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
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
    const { error } = await requireClient()
      .from('site_expenses')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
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
    const { error } = await requireClient()
      .from('client_payments')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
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

  async getSiteTotals(siteId: string): Promise<SiteTotals> {
    const client = requireClient();
    const [labourRes, materialRes, expensesRes, paymentsRes] = await Promise.all([
      client.from('labour_attendance').select('amount').eq('site_id', siteId),
      client.from('material_purchases').select('amount').eq('site_id', siteId),
      client.from('site_expenses').select('amount').eq('site_id', siteId),
      client.from('client_payments').select('amount').eq('site_id', siteId),
    ]);
    if (labourRes.error) throw labourRes.error;
    if (materialRes.error) throw materialRes.error;
    if (expensesRes.error) throw expensesRes.error;
    if (paymentsRes.error) throw paymentsRes.error;

    const labour = (labourRes.data as { amount: number }[]).map((row) => row.amount);
    const material = (materialRes.data as { amount: number }[]).map((row) => row.amount);
    const expenses = (expensesRes.data as { amount: number }[]).map((row) => row.amount);
    const payments = (paymentsRes.data as { amount: number }[]).map((row) => row.amount);

    return calcSiteTotals({ labour, material, expenses, payments });
  },
};
