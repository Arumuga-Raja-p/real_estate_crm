import { createClient } from './supabase/client';
import { ConstructionSite, SiteAssignment, LabourType, SiteStatus } from './types/site-accounts';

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
};
