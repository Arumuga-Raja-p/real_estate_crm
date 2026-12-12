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
import { fillWeeks, WeekSpend } from './site-accounts-period';

function requireClient() {
  const supabase = createClient();
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

// RLS lets only the row's author, an admin or a sales rep update it. A blocked UPDATE is
// not an error in PostgREST — it just matches 0 rows — so callers select the
// updated ids back and use this to turn "nothing changed" into a real error.
function assertUpdated(data: unknown[] | null): void {
  if (!data || data.length === 0) {
    throw new Error('You can only edit entries you added.');
  }
}

type SiteTotalsRow = {
  site_id: string;
  total_labour: number | string | null;
  total_material: number | string | null;
  total_expenses: number | string | null;
  total_received: number | string | null;
  last_entry_date?: string | null;
};

function toSiteTotals(row: SiteTotalsRow): SiteTotals {
  return { ...siteTotalsFromSums(row), lastEntryDate: row.last_entry_date ?? null };
}

const PAGE_SIZE = 1000;

// PostgREST returns at most 1,000 rows per request. Pages through a query
// (built fresh for each page, with a stable order) so lists and CSV exports
// are never silently cut off.
async function fetchAllPages<T>(
  buildPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildPage(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = data ?? [];
    all.push(...page);
    if (page.length < PAGE_SIZE) return all;
  }
}

export interface DateRange {
  /** Inclusive ISO dates; omit either side for an open range. */
  from?: string;
  to?: string;
}

const LEDGER_SOURCES = {
  material: { table: 'material_purchases', dateCol: 'purchase_date' },
  expense: { table: 'site_expenses', dateCol: 'expense_date' },
  payment: { table: 'client_payments', dateCol: 'payment_date' },
} as const;

async function listLedgerRows<T>(kind: keyof typeof LEDGER_SOURCES, siteId: string, range: DateRange = {}): Promise<T[]> {
  const { table, dateCol } = LEDGER_SOURCES[kind];
  return fetchAllPages<T>((from, to) => {
    let query = requireClient().from(table).select('*').eq('site_id', siteId);
    if (range.from) query = query.gte(dateCol, range.from);
    if (range.to) query = query.lte(dateCol, range.to);
    return query
      .order(dateCol, { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to) as unknown as PromiseLike<{ data: T[] | null; error: unknown }>;
  });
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

  async updateSite(
    id: string,
    patch: Pick<ConstructionSite, 'name' | 'location' | 'client_name' | 'status'>
  ): Promise<ConstructionSite> {
    const { data, error } = await requireClient()
      .from('construction_sites')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select();
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Only admins and sales reps can edit sites.');
    return data[0] as ConstructionSite;
  },

  // Every site table cascades on delete, so removing a site with entries
  // would wipe its money records. Only an empty site may be deleted; its
  // labour types and assignments (setup, not records) go with it.
  async deleteSite(id: string): Promise<void> {
    const supabase = requireClient();
    const counts = await Promise.all(
      ['labour_attendance', 'material_purchases', 'site_expenses', 'client_payments'].map((table) =>
        supabase.from(table).select('id', { count: 'exact', head: true }).eq('site_id', id)
      )
    );
    for (const { count, error } of counts) {
      if (error) throw error;
      if ((count ?? 0) > 0) throw new Error("This site has entries, so it can't be deleted. Mark it Completed instead.");
    }
    const { data, error } = await supabase.from('construction_sites').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Only admins and sales reps can delete sites.');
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

  // Inactive types disappear from the attendance editor; past days keep
  // their rows (labour_attendance references the type with ON DELETE RESTRICT).
  /** How many attendance rows (days) use this labour type. */
  async countLabourTypeAttendance(id: string): Promise<number> {
    const { count, error } = await requireClient()
      .from('labour_attendance')
      .select('id', { count: 'exact', head: true })
      .eq('labour_type_id', id);
    if (error) throw error;
    return count ?? 0;
  },

  /**
   * Deletes a labour type that has no attendance. The database refuses
   * (ON DELETE RESTRICT) once any day uses it, so history is never lost.
   */
  async deleteLabourType(id: string): Promise<void> {
    const { data, error } = await requireClient()
      .from('labour_types')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) {
      if ((error as { code?: string }).code === '23503') {
        throw new Error('This labour type has attendance recorded, so it can only be switched to Not in use.');
      }
      throw error;
    }
    if (!data || data.length === 0) throw new Error('Only admins and sales reps can delete labour types.');
  },

  async setLabourTypeActive(id: string, isActive: boolean): Promise<void> {
    const { data, error } = await requireClient()
      .from('labour_types')
      .update({ is_active: isActive })
      .eq('id', id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Only admins and sales reps can change labour types.');
  },

  // Attendance rows for an inclusive date range (a muster-roll period: at most
  // 31 days × labour types, well under the 1,000-row page size).
  async getAttendanceBetween(siteId: string, from: string, to: string): Promise<LabourAttendance[]> {
    const { data, error } = await requireClient()
      .from('labour_attendance')
      .select('*')
      .eq('site_id', siteId)
      .gte('work_date', from)
      .lte('work_date', to)
      .order('work_date', { ascending: true });
    if (error) throw error;
    return data as LabourAttendance[];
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

  async getMaterialPurchases(siteId: string, range: DateRange = {}): Promise<MaterialPurchase[]> {
    return listLedgerRows<MaterialPurchase>('material', siteId, range);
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
    patch: Partial<Pick<MaterialPurchase, 'purchase_date' | 'item' | 'quantity' | 'supplier' | 'amount' | 'notes'>>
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

  async getSiteExpenses(siteId: string, range: DateRange = {}): Promise<SiteExpense[]> {
    return listLedgerRows<SiteExpense>('expense', siteId, range);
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
    patch: Partial<Pick<SiteExpense, 'expense_date' | 'particular' | 'amount' | 'notes'>>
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

  async getClientPayments(siteId: string, range: DateRange = {}): Promise<ClientPayment[]> {
    return listLedgerRows<ClientPayment>('payment', siteId, range);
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
    patch: Partial<Pick<ClientPayment, 'payment_date' | 'particular' | 'amount' | 'notes'>>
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

  // Totals come from the site_totals view (migrations 013/014), summed in the
  // database under the caller's RLS, so they stay correct past 1,000 rows.
  async getSiteTotals(siteId: string): Promise<SiteTotals> {
    const { data, error } = await requireClient()
      .from('site_totals')
      .select('*')
      .eq('site_id', siteId)
      .maybeSingle();
    if (error) throw error;
    return toSiteTotals(
      (data as SiteTotalsRow | null) ?? {
        site_id: siteId, total_labour: 0, total_material: 0, total_expenses: 0, total_received: 0,
      }
    );
  },

  // Totals for every site the caller can see, in one request. Keyed by site id.
  async getAllSiteTotals(): Promise<Record<string, SiteTotals>> {
    const { data, error } = await requireClient().from('site_totals').select('*');
    if (error) throw error;
    const result: Record<string, SiteTotals> = {};
    for (const row of (data ?? []) as SiteTotalsRow[]) {
      result[row.site_id] = toSiteTotals(row);
    }
    return result;
  },

  // Per-site totals for an inclusive date range (migration 014).
  async getSiteTotalsBetween(from: string, to: string): Promise<Record<string, SiteTotals>> {
    const { data, error } = await requireClient().rpc('site_totals_between', { p_from: from, p_to: to });
    if (error) throw error;
    const result: Record<string, SiteTotals> = {};
    for (const row of (data ?? []) as SiteTotalsRow[]) {
      result[row.site_id] = toSiteTotals(row);
    }
    return result;
  },

  // Spend per Monday-start week for the last `weeks` weeks, oldest first,
  // with empty weeks filled in (migration 014).
  async getWeeklySpend(siteId: string, today: string, weeks: number): Promise<WeekSpend[]> {
    const from = fillWeeks([], today, weeks)[0].weekStart;
    const { data, error } = await requireClient().rpc('site_spend_by_week', {
      p_site_id: siteId,
      p_from: from,
      p_to: today,
    });
    if (error) throw error;
    return fillWeeks(
      (data ?? []) as { week_start: string; labour: number | string | null; material: number | string | null; expenses: number | string | null }[],
      today,
      weeks
    );
  },
};
