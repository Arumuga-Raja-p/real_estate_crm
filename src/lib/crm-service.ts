import {
  Lead,
  LeadStage,
  LeadSource,
  PropertyUnit,
  Project,
  Building,
  Booking,
  LeadNote,
  ActivityType,
  FollowUpStatus,
  Profile,
  DashboardMetrics,
  ClientStats,
  CalendarEvent,
  EmployeePerformance,
} from './types/crm';
import { startOfDay, startOfWeek, startOfMonth } from 'date-fns';
import {
  INITIAL_PROFILES,
  INITIAL_PROJECTS,
  INITIAL_BUILDINGS,
  INITIAL_UNITS,
  INITIAL_LEADS,
  INITIAL_NOTES,
} from './mock-data';
import { createClient } from './supabase/client';

const STORAGE_KEY_PREFIX = 'realestate_crm_';

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function loadState<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    console.error(`Failed to load ${key} from storage:`, err);
    return fallback;
  }
}

function saveState<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    localStorage.setItem(STORAGE_KEY_PREFIX + key, JSON.stringify(value));
  } catch (err) {
    console.error(`Failed to save ${key} to storage:`, err);
  }
}

// In-memory / localStorage store for robust fallback and interactive testing
class CRMStore {
  profiles: Profile[] = INITIAL_PROFILES;
  projects: Project[] = INITIAL_PROJECTS;
  buildings: Building[] = INITIAL_BUILDINGS;
  units: PropertyUnit[] = INITIAL_UNITS;
  leads: Lead[] = INITIAL_LEADS;
  notes: LeadNote[] = INITIAL_NOTES;
  bookings: Booking[] = [];
  currentUserId: string = INITIAL_PROFILES[0].id; // Default to Admin for testing

  constructor() {
    this.init();
  }

  init() {
    if (!isBrowser()) return;
    if (createClient()) {
      // Live Supabase database mode: wipe local mock storage so only live DB is used.
      // Profiles/current user come from the real Supabase Auth session (see
      // refreshCurrentUser), not from the mock seed data.
      const keys = ['projects', 'buildings', 'units', 'leads', 'notes', 'bookings'];
      keys.forEach((k) => localStorage.removeItem(STORAGE_KEY_PREFIX + k));
      this.projects = [];
      this.buildings = [];
      this.units = [];
      this.leads = [];
      this.notes = [];
      this.bookings = [];
      return;
    }
    this.profiles = loadState('profiles', INITIAL_PROFILES);
    this.projects = loadState('projects', INITIAL_PROJECTS);
    this.buildings = loadState('buildings', INITIAL_BUILDINGS);
    this.units = loadState('units', INITIAL_UNITS);
    this.leads = loadState('leads', INITIAL_LEADS);
    this.notes = loadState('notes', INITIAL_NOTES);
    this.bookings = loadState('bookings', []);
    this.currentUserId = loadState('current_user_id', INITIAL_PROFILES[0].id);
  }

  persist() {
    saveState('profiles', this.profiles);
    saveState('projects', this.projects);
    saveState('buildings', this.buildings);
    saveState('units', this.units);
    saveState('leads', this.leads);
    saveState('notes', this.notes);
    saveState('bookings', this.bookings);
    saveState('current_user_id', this.currentUserId);
  }

  resetAll() {
    this.profiles = INITIAL_PROFILES;
    this.projects = INITIAL_PROJECTS;
    this.buildings = INITIAL_BUILDINGS;
    this.units = INITIAL_UNITS;
    this.leads = INITIAL_LEADS;
    this.notes = INITIAL_NOTES;
    this.bookings = [];
    this.currentUserId = INITIAL_PROFILES[0].id;
    this.persist();
  }
}

export const crmStore = new CRMStore();

// ============================================================================
// UNIFIED CRM SERVICE API
// ============================================================================

/** A project with its inventory counts, as the Inventory page lists it. */
export type ProjectSummary = Project & { building_count: number; unit_count: number; booked_count: number };

/** Turns Postgres errors from inventory writes into messages a user can act on. */
function friendlyInventoryError(error: { code?: string; message: string }): string {
  if (error.code === '42501' || /row-level security/i.test(error.message)) {
    return 'Only admins and sales reps can add or change properties and units.';
  }
  if (error.code === '23505') {
    return 'That unit number is already used in this tower or block.';
  }
  if (error.code === '23514' && /type/i.test(error.message)) {
    return 'This unit type is not enabled in the database yet. Ask an admin to apply the latest database update.';
  }
  if ((error.code === 'PGRST204' || error.code === '42703') && /possession_date/i.test(error.message)) {
    return 'Possession dates are not enabled in the database yet. Ask an admin to apply database update 016.';
  }
  return error.message;
}

export const crmService = {
  /**
   * True when no Supabase project is configured and the app runs on the local
   * demo store. Demo-only tools (the concurrency simulator) must check this so
   * they never write to real data.
   */
  isDemoMode(): boolean {
    // Same check as createClient(), without building a client.
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    return !url || !key;
  },

  // Current user: backed by the real Supabase Auth session once one exists,
  // falling back to the cached/mock profile until refreshCurrentUser() resolves.
  getCurrentUser(): Profile {
    const user = crmStore.profiles.find((p) => p.id === crmStore.currentUserId);
    return user || crmStore.profiles[0];
  },

  // Reads the live Supabase Auth session + matching profiles row, caches it,
  // and notifies listeners (AppHeader/AppSidebar/dashboard/profile pages all
  // already listen for 'crm-user-changed'). Call once per page load.
  async refreshCurrentUser(): Promise<Profile | null> {
    const supabase = createClient();
    if (!supabase) {
      return this.getCurrentUser();
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (error || !profile) return null;

    crmStore.currentUserId = profile.id;
    const index = crmStore.profiles.findIndex((p) => p.id === profile.id);
    if (index !== -1) {
      crmStore.profiles[index] = profile as Profile;
    } else {
      crmStore.profiles.push(profile as Profile);
    }
    crmStore.persist();
    if (isBrowser()) window.dispatchEvent(new Event('crm-user-changed'));
    return profile as Profile;
  },

  async signOut(): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    crmStore.currentUserId = '';
    crmStore.persist();
  },

  async changePassword(newPassword: string): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
      return;
    }
    // Demo mode: no live Supabase Auth session, simulate success.
  },

  async getAllProfiles(): Promise<Profile[]> {
    const supabase = createClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: true });
      if (!error && data) return data as Profile[];
    }
    return crmStore.profiles;
  },

  async updateProfile(userId: string, updates: Partial<Profile>): Promise<Profile> {
    const supabase = createClient();
    if (supabase) {
      // Live mode: write straight to Supabase and surface any error.
      // (Never silently fall back to local mock here — otherwise the UI says
      // "saved" while the database never changes.)
      const { data, error } = await supabase
        .from('profiles')
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      // Keep the local session copy in sync so Navbar/dropdowns update instantly.
      crmStore.init();
      const liveIndex = crmStore.profiles.findIndex((p) => p.id === userId);
      if (liveIndex !== -1) {
        crmStore.profiles[liveIndex] = {
          ...crmStore.profiles[liveIndex],
          ...(data as Profile),
        };
        crmStore.persist();
      }
      return data as Profile;
    }

    // Mock mode (Supabase not configured): persist locally only.
    crmStore.init();
    const index = crmStore.profiles.findIndex((p) => p.id === userId);
    if (index !== -1) {
      crmStore.profiles[index] = {
        ...crmStore.profiles[index],
        ...updates,
        updated_at: new Date().toISOString(),
      };
      crmStore.persist();
      return crmStore.profiles[index];
    }
    return crmStore.profiles[0];
  },

  // --------------------------------------------------------------------------
  // LEADS
  // --------------------------------------------------------------------------
  async getLeads(filters?: {
    stage?: LeadStage | 'All';
    assignedTo?: string | 'All';
    search?: string;
    leadSource?: LeadSource | 'All';
    dateFrom?: string;
    dateTo?: string;
  }): Promise<Lead[]> {
    const supabase = createClient();
    if (supabase) {
      try {
        let query = supabase
          .from('leads')
          .select(`*, assigned_profile:profiles!assigned_to(*)`)
          .order('created_at', { ascending: false });

        if (filters?.stage && filters.stage !== 'All') {
          query = query.eq('stage', filters.stage);
        }
        if (filters?.assignedTo && filters.assignedTo !== 'All') {
          query = query.eq('assigned_to', filters.assignedTo);
        }
        if (filters?.leadSource && filters.leadSource !== 'All') {
          query = query.eq('source', filters.leadSource);
        }
        if (filters?.dateFrom) {
          query = query.gte('created_at', filters.dateFrom);
        }
        if (filters?.dateTo) {
          query = query.lte('created_at', filters.dateTo);
        }
        if (filters?.search) {
          query = query.or(
            `first_name.ilike.%${filters.search}%,last_name.ilike.%${filters.search}%,phone.ilike.%${filters.search}%,company.ilike.%${filters.search}%,client_notes.ilike.%${filters.search}%`
          );
        }

        const { data, error } = await query;
        if (!error && data) return data as Lead[];
      } catch {
        // Fallback to local store
      }
    }

    // Local filter fallback
    crmStore.init();
    let result = [...crmStore.leads];

    if (filters?.stage && filters.stage !== 'All') {
      result = result.filter((l) => l.stage === filters.stage);
    }
    if (filters?.assignedTo && filters.assignedTo !== 'All') {
      result = result.filter((l) => l.assigned_to === filters.assignedTo);
    }
    if (filters?.leadSource && filters.leadSource !== 'All') {
      result = result.filter((l) => l.source === filters.leadSource);
    }
    if (filters?.dateFrom) {
      const from = new Date(filters.dateFrom).getTime();
      result = result.filter((l) => new Date(l.created_at).getTime() >= from);
    }
    if (filters?.dateTo) {
      const to = new Date(filters.dateTo).getTime();
      result = result.filter((l) => new Date(l.created_at).getTime() <= to);
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (l) =>
          l.first_name.toLowerCase().includes(q) ||
          l.last_name.toLowerCase().includes(q) ||
          (l.email && l.email.toLowerCase().includes(q)) ||
          (l.company && l.company.toLowerCase().includes(q)) ||
          (l.client_notes && l.client_notes.toLowerCase().includes(q)) ||
          l.phone.includes(q)
      );
    }

    return result.map((l) => ({
      ...l,
      assigned_profile: crmStore.profiles.find((p) => p.id === l.assigned_to) || null,
    }));
  },

  // Returns, for each lead id, its single earliest pending follow-up (or null).
  // Used by the client table's "Next Follow-up" column — one batched query
  // instead of one request per row.
  async getNextFollowUps(leadIds: string[]): Promise<Record<string, LeadNote | null>> {
    const result: Record<string, LeadNote | null> = {};
    if (leadIds.length === 0) return result;

    const supabase = createClient();
    let notes: LeadNote[] = [];

    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('lead_notes')
          .select('*')
          .in('lead_id', leadIds)
          .eq('follow_up_status', 'Pending')
          .order('follow_up_date', { ascending: true });
        if (!error && data) notes = data as LeadNote[];
      } catch {
        // Fallback below
      }
    } else {
      crmStore.init();
      notes = crmStore.notes
        .filter((n) => leadIds.includes(n.lead_id) && n.follow_up_date && n.follow_up_status !== 'Completed' && n.follow_up_status !== 'Cancelled' && n.follow_up_status !== 'Rescheduled')
        .sort((a, b) => new Date(a.follow_up_date!).getTime() - new Date(b.follow_up_date!).getTime());
    }

    for (const note of notes) {
      if (!(note.lead_id in result)) {
        result[note.lead_id] = note;
      }
    }
    for (const id of leadIds) {
      if (!(id in result)) result[id] = null;
    }
    return result;
  },

  async getClientStats(filters?: {
    stage?: LeadStage | 'All';
    assignedTo?: string | 'All';
    leadSource?: LeadSource | 'All';
    dateFrom?: string;
    dateTo?: string;
  }): Promise<ClientStats> {
    // Apply every filter except `stage`, so "active"/"converted" can be
    // derived from the same filtered population regardless of stage filter.
    const leads = await this.getLeads({ ...filters, stage: 'All' });
    const pendingFollowUps = await (async () => {
      const nextFollowUps = await this.getNextFollowUps(leads.map((l) => l.id));
      return Object.values(nextFollowUps).filter(Boolean).length;
    })();

    return {
      totalClients: leads.length,
      activeLeads: leads.filter((l) => l.stage !== 'Booked' && l.stage !== 'Lost').length,
      convertedClients: leads.filter((l) => l.stage === 'Booked').length,
      pendingFollowUps,
    };
  },

  async getLeadById(id: string): Promise<(Lead & { notes: LeadNote[] }) | null> {
    const supabase = createClient();
    if (supabase) {
      try {
        const { data: leadData } = await supabase
          .from('leads')
          .select(`*, assigned_profile:profiles!assigned_to(*)`)
          .eq('id', id)
          .single();

        const { data: notesData } = await supabase
          .from('lead_notes')
          .select(`*, author_profile:profiles!author_id(*)`)
          .eq('lead_id', id)
          .order('created_at', { ascending: false });

        if (leadData) {
          return {
            ...(leadData as Lead),
            notes: (notesData as LeadNote[]) || [],
          };
        }
      } catch {
        // Fallback
      }
    }

    crmStore.init();
    const lead = crmStore.leads.find((l) => l.id === id);
    if (!lead) return null;

    const notes = crmStore.notes
      .filter((n) => n.lead_id === id)
      .map((n) => ({
        ...n,
        author_profile: crmStore.profiles.find((p) => p.id === n.author_id) || null,
      }))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return {
      ...lead,
      assigned_profile: crmStore.profiles.find((p) => p.id === lead.assigned_to) || null,
      notes,
    };
  },

  async createLead(input: Omit<Lead, 'id' | 'created_at' | 'updated_at'>): Promise<Lead> {
    const supabase = createClient();
    if (supabase) {
      try {
        const isValidUuid = (val?: string | null) =>
          Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

        const insertPayload: Record<string, string | number | null> = {
          first_name: input.first_name,
          last_name: input.last_name,
          email: input.email || null,
          phone: input.phone,
          company: input.company || null,
          client_notes: input.client_notes || null,
          budget_min: input.budget_min || 0,
          budget_max: input.budget_max || 0,
          preferred_type: input.preferred_type || null,
          source: input.source || 'Website',
          stage: input.stage || 'New',
          assigned_to: input.assigned_to && isValidUuid(input.assigned_to) ? input.assigned_to : null,
          created_by: isValidUuid(crmStore.currentUserId) ? crmStore.currentUserId : null,
        };

        const { data, error } = await supabase
          .from('leads')
          .insert(insertPayload)
          .select(`*, assigned_profile:profiles!assigned_to(*)`)
          .single();

        if (!error && data) return data as Lead;
        if (error) console.error('Supabase createLead error:', error);
      } catch (err) {
        console.error('Failed to create lead in Supabase:', err);
      }
    }

    crmStore.init();
    const newLead: Lead = {
      ...input,
      id: 'lead-' + Date.now(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      created_by: crmStore.currentUserId,
    };

    crmStore.leads.unshift(newLead);
    crmStore.persist();
    return newLead;
  },

  async updateLeadDetails(
    id: string,
    input: {
      first_name: string;
      last_name: string;
      phone: string;
      email?: string | null;
      budget_min: number;
      budget_max: number;
      preferred_type?: string | null;
      client_notes?: string | null;
    }
  ): Promise<void> {
    const payload = {
      first_name: input.first_name,
      last_name: input.last_name,
      phone: input.phone,
      email: input.email || null,
      budget_min: input.budget_min,
      budget_max: input.budget_max,
      preferred_type: input.preferred_type || null,
      client_notes: input.client_notes || null,
      updated_at: new Date().toISOString(),
    };

    const supabase = createClient();
    if (supabase) {
      try {
        const { error } = await supabase.from('leads').update(payload).eq('id', id);
        if (!error) return;
        console.error('Supabase updateLeadDetails error:', error);
      } catch (err) {
        console.error('Failed to update lead details in Supabase:', err);
      }
    }

    crmStore.init();
    const lead = crmStore.leads.find((l) => l.id === id);
    if (lead) {
      Object.assign(lead, payload);
      crmStore.persist();
    }
  },

  async updateLeadStage(id: string, stage: LeadStage): Promise<void> {
    const currentUser = this.getCurrentUser();
    const supabase = createClient();
    if (supabase) {
      const { data: existing, error: fetchError } = await supabase.from('leads').select('stage').eq('id', id).single();
      if (fetchError) throw new Error(fetchError.message);

      const { error: updateError } = await supabase
        .from('leads')
        .update({ stage, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (updateError) throw new Error(updateError.message);

      if (existing && existing.stage !== stage) {
        // author_id must be the real auth.uid() — see addLeadNote for why the
        // cached currentUser.id isn't safe to trust against the RLS check.
        const { data: { user: authUser } } = await supabase.auth.getUser();
        const { error: noteError } = await supabase.from('lead_notes').insert({
          lead_id: id,
          author_id: authUser?.id ?? currentUser.id,
          note: `Stage changed: ${existing.stage} → ${stage}`,
          activity_type: 'Status Change',
        });
        if (noteError) throw new Error(noteError.message);
      }
      return;
    }

    crmStore.init();
    const lead = crmStore.leads.find((l) => l.id === id);
    if (lead) {
      const previousStage = lead.stage;
      lead.stage = stage;
      lead.updated_at = new Date().toISOString();
      if (previousStage !== stage) {
        crmStore.notes.unshift({
          id: 'note-stage-' + Date.now(),
          lead_id: id,
          author_id: currentUser.id,
          note: `Stage changed: ${previousStage} → ${stage}`,
          activity_type: 'Status Change',
          created_at: new Date().toISOString(),
          author_profile: currentUser,
        });
      }
      crmStore.persist();
    }
  },

  async assignLead(id: string, assignedTo: string): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      try {
        const isValidUuid = (val?: string | null) =>
          Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
        const assignedUuid = isValidUuid(assignedTo) ? assignedTo : null;
        await supabase.from('leads').update({ assigned_to: assignedUuid, updated_at: new Date().toISOString() }).eq('id', id);
        return;
      } catch {
        // Fallback
      }
    }

    crmStore.init();
    const lead = crmStore.leads.find((l) => l.id === id);
    if (lead) {
      lead.assigned_to = assignedTo;
      lead.updated_at = new Date().toISOString();
      crmStore.persist();
    }
  },

  async addLeadNote(
    leadId: string,
    note: string,
    followUpDate?: string,
    activityType: ActivityType = 'Other',
    followUpStatus?: FollowUpStatus
  ): Promise<LeadNote> {
    const currentUser = this.getCurrentUser();
    const resolvedStatus: FollowUpStatus | null = followUpDate ? followUpStatus || 'Pending' : null;
    const supabase = createClient();
    if (supabase) {
      // Live mode: write straight to Supabase and surface any error.
      // (Never silently fall back to local mock here — otherwise the UI says
      // "saved" while the database never changes, and the Activity Timeline
      // never shows the note because it's reloaded straight from Supabase.)
      //
      // author_id MUST be the real auth.uid() of this session — the INSERT
      // RLS policy on lead_notes is `WITH CHECK (author_id = auth.uid())`.
      // The cached crmStore currentUser.id can go stale (set once by
      // refreshCurrentUser() on page mount) and silently mismatch, which
      // Postgres then rejects with 42501. Read it fresh here instead.
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) throw new Error('Not signed in — please log in again before saving a note.');

      const { data, error } = await supabase
        .from('lead_notes')
        .insert({
          lead_id: leadId,
          author_id: authUser.id,
          note,
          follow_up_date: followUpDate || null,
          activity_type: activityType,
          follow_up_status: resolvedStatus,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);

      if (resolvedStatus === 'Completed') {
        await supabase.from('leads').update({ last_contacted_at: new Date().toISOString() }).eq('id', leadId);
      }

      return data as LeadNote;
    }

    crmStore.init();
    const newNote: LeadNote = {
      id: 'note-' + Date.now(),
      lead_id: leadId,
      author_id: currentUser.id,
      note,
      follow_up_date: followUpDate || null,
      activity_type: activityType,
      follow_up_status: resolvedStatus,
      created_at: new Date().toISOString(),
      author_profile: currentUser,
    };

    crmStore.notes.unshift(newNote);

    if (resolvedStatus === 'Completed') {
      const lead = crmStore.leads.find((l) => l.id === leadId);
      if (lead) lead.last_contacted_at = new Date().toISOString();
    }

    crmStore.persist();
    return newNote;
  },

  async completeFollowUp(noteId: string): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      // Live mode: surface any error instead of silently falling back to the
      // local mock (see addLeadNote for why).
      const { data: noteRow, error: fetchError } = await supabase
        .from('lead_notes')
        .select('lead_id')
        .eq('id', noteId)
        .single();
      if (fetchError) throw new Error(fetchError.message);

      const { error } = await supabase
        .from('lead_notes')
        .update({ follow_up_status: 'Completed', is_completed: true, updated_at: new Date().toISOString() })
        .eq('id', noteId);
      if (error) throw new Error(error.message);

      if (noteRow) {
        await supabase.from('leads').update({ last_contacted_at: new Date().toISOString() }).eq('id', noteRow.lead_id);
      }
      return;
    }

    crmStore.init();
    const existingNote = crmStore.notes.find((n) => n.id === noteId);
    if (existingNote) {
      existingNote.follow_up_status = 'Completed';
      existingNote.is_completed = true;
      const lead = crmStore.leads.find((l) => l.id === existingNote.lead_id);
      if (lead) lead.last_contacted_at = new Date().toISOString();
      crmStore.persist();
    }
  },

  async rescheduleFollowUp(noteId: string, newDate: string): Promise<LeadNote> {
    const currentUser = this.getCurrentUser();
    const supabase = createClient();
    if (supabase) {
      // Live mode: surface any error instead of silently falling back to the
      // local mock (see addLeadNote for why).
      const { data: original, error: fetchError } = await supabase
        .from('lead_notes')
        .select('*')
        .eq('id', noteId)
        .single();
      if (fetchError || !original) throw new Error(fetchError?.message || 'Follow-up not found.');

      const { error: updateError } = await supabase
        .from('lead_notes')
        .update({ follow_up_status: 'Rescheduled', updated_at: new Date().toISOString() })
        .eq('id', noteId);
      if (updateError) throw new Error(updateError.message);

      // author_id must be the real auth.uid() — see addLeadNote for why the
      // cached currentUser.id isn't safe to trust against the RLS check.
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) throw new Error('Not signed in — please log in again before rescheduling.');

      const { data: rescheduled, error: insertError } = await supabase
        .from('lead_notes')
        .insert({
          lead_id: original.lead_id,
          author_id: authUser.id,
          note: `Rescheduled from ${original.follow_up_date ? new Date(original.follow_up_date).toLocaleDateString() : 'previous date'}.`,
          follow_up_date: newDate,
          activity_type: original.activity_type || 'Other',
          follow_up_status: 'Pending',
          rescheduled_from_id: noteId,
        })
        .select()
        .single();
      if (insertError) throw new Error(insertError.message);
      return rescheduled as LeadNote;
    }

    crmStore.init();
    const original = crmStore.notes.find((n) => n.id === noteId);
    if (!original) throw new Error('Follow-up not found.');
    original.follow_up_status = 'Rescheduled';

    const rescheduled: LeadNote = {
      id: 'note-reschedule-' + Date.now(),
      lead_id: original.lead_id,
      author_id: currentUser.id,
      note: `Rescheduled from ${original.follow_up_date ? new Date(original.follow_up_date).toLocaleDateString() : 'previous date'}.`,
      follow_up_date: newDate,
      activity_type: original.activity_type || 'Other',
      follow_up_status: 'Pending',
      rescheduled_from_id: noteId,
      created_at: new Date().toISOString(),
      author_profile: currentUser,
    };
    crmStore.notes.unshift(rescheduled);
    crmStore.persist();
    return rescheduled;
  },

  // Returns calendar-ready events (new leads + scheduled follow-ups) for a date
  // range — used by the /calendar page for Month/Week/Day/Agenda views.
  async getCalendarData(filters: {
    dateFrom: string;
    dateTo: string;
    assignedTo?: string | 'All';
    status?: FollowUpStatus | 'All';
    activityType?: ActivityType | 'All';
  }): Promise<CalendarEvent[]> {
    const events: CalendarEvent[] = [];
    const supabase = createClient();

    if (supabase) {
      try {
        let leadQuery = supabase
          .from('leads')
          .select('*, assigned_profile:profiles!assigned_to(*)')
          .gte('created_at', filters.dateFrom)
          .lte('created_at', filters.dateTo);
        if (filters.assignedTo && filters.assignedTo !== 'All') {
          leadQuery = leadQuery.eq('assigned_to', filters.assignedTo);
        }
        const { data: newLeads, error: leadError } = await leadQuery;
        if (leadError) throw new Error(leadError.message);
        (newLeads as Lead[] | null)?.forEach((lead) => {
          events.push({ id: `lead-${lead.id}`, kind: 'new_lead', date: lead.created_at, lead });
        });

        let noteQuery = supabase
          .from('lead_notes')
          .select('*, lead:leads!inner(*, assigned_profile:profiles!assigned_to(*))')
          .not('follow_up_date', 'is', null)
          .gte('follow_up_date', filters.dateFrom)
          .lte('follow_up_date', filters.dateTo);
        if (filters.assignedTo && filters.assignedTo !== 'All') {
          noteQuery = noteQuery.eq('lead.assigned_to', filters.assignedTo);
        }
        if (filters.status && filters.status !== 'All') {
          noteQuery = noteQuery.eq('follow_up_status', filters.status);
        }
        if (filters.activityType && filters.activityType !== 'All') {
          noteQuery = noteQuery.eq('activity_type', filters.activityType);
        }
        const { data: followUps, error: noteError } = await noteQuery;
        if (noteError) throw new Error(noteError.message);
        (followUps as (LeadNote & { lead: Lead })[] | null)?.forEach((note) => {
          events.push({
            id: `note-${note.id}`,
            kind: 'follow_up',
            date: note.follow_up_date!,
            lead: note.lead,
            activityType: note.activity_type,
            followUpStatus: note.follow_up_status,
            note: note.note,
          });
        });

        return events;
      } catch {
        // Fallback below
      }
    }

    crmStore.init();
    const fromTime = new Date(filters.dateFrom).getTime();
    const toTime = new Date(filters.dateTo).getTime();

    crmStore.leads
      .filter((l) => {
        const t = new Date(l.created_at).getTime();
        if (t < fromTime || t > toTime) return false;
        if (filters.assignedTo && filters.assignedTo !== 'All' && l.assigned_to !== filters.assignedTo) return false;
        return true;
      })
      .forEach((lead) => {
        events.push({
          id: `lead-${lead.id}`,
          kind: 'new_lead',
          date: lead.created_at,
          lead: { ...lead, assigned_profile: crmStore.profiles.find((p) => p.id === lead.assigned_to) || null },
        });
      });

    crmStore.notes
      .filter((n) => {
        if (!n.follow_up_date) return false;
        const t = new Date(n.follow_up_date).getTime();
        if (t < fromTime || t > toTime) return false;
        const lead = crmStore.leads.find((l) => l.id === n.lead_id);
        if (!lead) return false;
        if (filters.assignedTo && filters.assignedTo !== 'All' && lead.assigned_to !== filters.assignedTo) return false;
        if (filters.status && filters.status !== 'All' && n.follow_up_status !== filters.status) return false;
        if (filters.activityType && filters.activityType !== 'All' && n.activity_type !== filters.activityType) return false;
        return true;
      })
      .forEach((note) => {
        const lead = crmStore.leads.find((l) => l.id === note.lead_id)!;
        events.push({
          id: `note-${note.id}`,
          kind: 'follow_up',
          date: note.follow_up_date!,
          lead: { ...lead, assigned_profile: crmStore.profiles.find((p) => p.id === lead.assigned_to) || null },
          activityType: note.activity_type,
          followUpStatus: note.follow_up_status,
          note: note.note,
        });
      });

    return events;
  },

  // Per-employee performance comparison for the admin-only /reports page.
  // Computed client-side over getLeads()/getAllProfiles(), consistent with
  // the dashboard's existing approach (fetch broad data, aggregate in JS).
  async getEmployeePerformance(filters?: { dateFrom?: string; dateTo?: string }): Promise<EmployeePerformance[]> {
    const [profiles, leads] = await Promise.all([
      this.getAllProfiles(),
      this.getLeads({ dateFrom: filters?.dateFrom, dateTo: filters?.dateTo }),
    ]);

    const now = new Date();
    const todayStart = startOfDay(now).getTime();
    const weekStart = startOfWeek(now).getTime();
    const monthStart = startOfMonth(now).getTime();

    const results: EmployeePerformance[] = [];

    for (const profile of profiles) {
      const repLeads = leads.filter((l) => l.assigned_to === profile.id);
      if (repLeads.length === 0 && profile.role !== 'sales_rep') continue;

      const nextFollowUps = await this.getNextFollowUps(repLeads.map((l) => l.id));
      let pendingFollowUps = 0;
      let overdueFollowUps = 0;
      for (const note of Object.values(nextFollowUps)) {
        if (!note) continue;
        pendingFollowUps++;
        if (note.follow_up_date && new Date(note.follow_up_date).getTime() < Date.now()) {
          overdueFollowUps++;
        }
      }

      const converted = repLeads.filter((l) => l.stage === 'Booked').length;

      results.push({
        profile,
        totalClients: repLeads.length,
        newToday: repLeads.filter((l) => new Date(l.created_at).getTime() >= todayStart).length,
        newThisWeek: repLeads.filter((l) => new Date(l.created_at).getTime() >= weekStart).length,
        newThisMonth: repLeads.filter((l) => new Date(l.created_at).getTime() >= monthStart).length,
        contacted: repLeads.filter((l) => l.stage === 'Contacted').length,
        interested: repLeads.filter((l) => l.stage === 'Interested').length,
        converted,
        lost: repLeads.filter((l) => l.stage === 'Lost').length,
        pendingFollowUps,
        overdueFollowUps,
        conversionRate: repLeads.length > 0 ? (converted / repLeads.length) * 100 : 0,
      });
    }

    return results.sort((a, b) => b.totalClients - a.totalClients);
  },

  // --------------------------------------------------------------------------
  // INVENTORY & PROPERTIES
  // --------------------------------------------------------------------------
  async getProjects(): Promise<ProjectSummary[]> {
    const supabase = createClient();
    if (supabase) {
      try {
        const { data: projects, error } = await supabase
          .from('projects')
          .select(`
            *,
            buildings (
              id,
              units (id, status)
            )
          `)
          .order('created_at', { ascending: true });

        if (error) throw new Error(error.message);
        if (projects) {
          type ProjectWithBuildings = Project & { buildings?: { id: string; units?: { id: string; status: string }[] }[] };

          return (projects as ProjectWithBuildings[]).map((p) => {
            const buildings = p.buildings || [];
            const totalUnits = buildings.reduce((acc, b) => acc + (b.units?.length || 0), 0);
            const bookedUnits = buildings.reduce(
              (acc, b) => acc + (b.units?.filter((u) => u.status === 'Booked').length || 0),
              0
            );
            return {
              id: p.id,
              name: p.name,
              location: p.location,
              city: p.city,
              description: p.description,
              property_type: p.property_type,
              status: p.status,
              // No stock-photo fallback: the gallery draws its own placeholder.
              featured_image: p.featured_image || null,
              possession_date: p.possession_date ?? null,
              created_at: p.created_at,
              updated_at: p.updated_at,
              building_count: buildings.length,
              unit_count: totalUnits,
              booked_count: bookedUnits,
            };
          });
        }
        return [];
      } catch (err) {
        console.error('Failed to load projects from Supabase:', err);
        throw new Error('Could not load properties. Check your connection and try again.');
      }
    }

    crmStore.init();
    return crmStore.projects.map((proj) => {
      const buildings = crmStore.buildings.filter((b) => b.project_id === proj.id);
      const buildingIds = buildings.map((b) => b.id);
      const units = crmStore.units.filter((u) => buildingIds.includes(u.building_id));
      return {
        ...proj,
        building_count: buildings.length,
        unit_count: units.length,
        booked_count: units.filter((u) => u.status === 'Booked').length,
      };
    });
  },

  async createProject(input: {
    name: string;
    location: string;
    city: string;
    status: Project['status'];
    propertyType?: Project['property_type'];
    notes?: string | null;
    possessionDate?: string | null;
    featuredImage?: string | null;
    buildingName: string;
    totalFloors: number;
  }): Promise<Project> {
    const supabase = createClient();
    if (supabase) {
      try {
        const { data: projectData, error: projectError } = await supabase
          .from('projects')
          .insert({
            name: input.name,
            location: input.location,
            city: input.city,
            status: input.status,
            property_type: input.propertyType || null,
            description: input.notes?.trim() || null,
            featured_image: input.featuredImage || null,
            // Only sent when set, so adding a property still works before migration 016.
            ...(input.possessionDate ? { possession_date: input.possessionDate } : {}),
          })
          .select()
          .single();

        if (projectError) throw new Error(friendlyInventoryError(projectError));
        if (!projectData) throw new Error('Project was not created.');

        const { error: buildingError } = await supabase
          .from('buildings')
          .insert({
            project_id: projectData.id,
            name: input.buildingName,
            total_floors: input.totalFloors,
          });

        if (buildingError) throw new Error(buildingError.message);
        return projectData as Project;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to create property in Supabase.';
        throw new Error(message);
      }
    }

    crmStore.init();
    const now = new Date().toISOString();
    const project: Project = {
      id: `proj-${Date.now()}`,
      name: input.name,
      location: input.location,
      city: input.city,
      description: input.notes?.trim() || null,
      property_type: input.propertyType || null,
      status: input.status,
      featured_image: input.featuredImage || null,
      possession_date: input.possessionDate || null,
      created_at: now,
      updated_at: now,
    };
    const building: Building = {
      id: `bldg-${Date.now()}`,
      project_id: project.id,
      name: input.buildingName,
      total_floors: input.totalFloors,
      created_at: now,
      project,
    };

    crmStore.projects.unshift(project);
    crmStore.buildings.unshift(building);
    crmStore.persist();
    return project;
  },

  async updateProject(
    id: string,
    input: {
      name: string;
      location: string;
      city: string;
      status: Project['status'];
      propertyType?: Project['property_type'];
      notes?: string | null;
      /** undefined leaves the stored value alone; null clears it. */
      possessionDate?: string | null;
      featuredImage?: string | null;
    }
  ): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('projects')
          .update({
            name: input.name,
            location: input.location,
            city: input.city,
            status: input.status,
            property_type: input.propertyType || null,
            description: input.notes?.trim() || null,
            ...(input.possessionDate !== undefined ? { possession_date: input.possessionDate } : {}),
            ...(input.featuredImage !== undefined ? { featured_image: input.featuredImage } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select('id');

        if (error) throw new Error(friendlyInventoryError(error));
        // RLS hides rows a user may not change, so 0 rows means "not allowed".
        if (!data?.length) throw new Error('Only admins and sales reps can edit properties.');
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to update property in Supabase.';
        throw new Error(message);
      }
    }

    crmStore.init();
    const project = crmStore.projects.find((item) => item.id === id);
    if (!project) throw new Error('Property not found.');
    project.name = input.name;
    project.location = input.location;
    project.city = input.city;
    project.status = input.status;
    project.property_type = input.propertyType || null;
    project.description = input.notes?.trim() || null;
    if (input.possessionDate !== undefined) project.possession_date = input.possessionDate;
    if (input.featuredImage !== undefined) project.featured_image = input.featuredImage;
    project.updated_at = new Date().toISOString();
    crmStore.persist();
  },

  async updateBuilding(id: string, input: { name: string; totalFloors: number }): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('buildings')
          .update({
            name: input.name,
            total_floors: input.totalFloors,
          })
          .eq('id', id)
          .select('id');

        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error('Only admins and sales reps can edit towers and blocks.');
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to update tower in Supabase.';
        throw new Error(message);
      }
    }

    crmStore.init();
    const building = crmStore.buildings.find((item) => item.id === id);
    if (!building) throw new Error('Tower not found.');
    building.name = input.name;
    building.total_floors = input.totalFloors;
    crmStore.persist();
  },

  /** Adds another tower, block or phase to an existing project (admin only). */
  async createBuilding(input: { projectId: string; name: string; totalFloors: number }): Promise<Building> {
    const supabase = createClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('buildings')
        .insert({ project_id: input.projectId, name: input.name, total_floors: input.totalFloors })
        .select()
        .single();
      if (error) throw new Error(friendlyInventoryError(error));
      if (!data) throw new Error('Tower or block was not created.');
      return data as Building;
    }

    crmStore.init();
    const building: Building = {
      id: `bldg-${Date.now()}`,
      project_id: input.projectId,
      name: input.name,
      total_floors: input.totalFloors,
      created_at: new Date().toISOString(),
    };
    crmStore.buildings.push(building);
    crmStore.persist();
    return building;
  },

  /**
   * Deletes a unit that has never been booked (admin only). Units with any
   * booking, even a cancelled one, keep their history: the database refuses.
   */
  async deleteUnit(id: string): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      const { data, error } = await supabase.from('units').delete().eq('id', id).select('id');
      if (error) {
        if (error.code === '23503') {
          throw new Error('This unit has booking history, so it cannot be deleted.');
        }
        throw new Error(friendlyInventoryError(error));
      }
      if (!data?.length) throw new Error('Only admins and sales reps can delete units.');
      return;
    }

    crmStore.init();
    if (crmStore.bookings.some((b) => b.unit_id === id)) {
      throw new Error('This unit has booking history, so it cannot be deleted.');
    }
    crmStore.units = crmStore.units.filter((u) => u.id !== id);
    crmStore.persist();
  },

  /**
   * Deletes a property that has no units yet (admin only); its empty towers or
   * blocks go with it. Properties with units must have those removed first, so
   * a slip can never wipe real inventory.
   */
  async deleteProject(id: string): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      const { data: buildingRows, error: buildingError } = await supabase
        .from('buildings')
        .select('id, units(id)')
        .eq('project_id', id);
      if (buildingError) throw new Error(buildingError.message);
      const unitCount = (buildingRows || []).reduce(
        (acc, b: { units?: { id: string }[] }) => acc + (b.units?.length || 0),
        0
      );
      if (unitCount > 0) {
        throw new Error(`This property still has ${unitCount} unit${unitCount === 1 ? '' : 's'}. Delete them first.`);
      }

      const { data, error } = await supabase.from('projects').delete().eq('id', id).select('id');
      if (error) throw new Error(friendlyInventoryError(error));
      if (!data?.length) throw new Error('Only admins and sales reps can delete properties.');
      return;
    }

    crmStore.init();
    const buildingIds = crmStore.buildings.filter((b) => b.project_id === id).map((b) => b.id);
    const unitCount = crmStore.units.filter((u) => buildingIds.includes(u.building_id)).length;
    if (unitCount > 0) {
      throw new Error(`This property still has ${unitCount} unit${unitCount === 1 ? '' : 's'}. Delete them first.`);
    }
    crmStore.buildings = crmStore.buildings.filter((b) => b.project_id !== id);
    crmStore.projects = crmStore.projects.filter((p) => p.id !== id);
    crmStore.persist();
  },

  async getBuildings(projectId?: string): Promise<Building[]> {
    const supabase = createClient();
    if (supabase) {
      try {
        let query = supabase
          .from('buildings')
          .select('*, project:projects(*)')
          .order('name', { ascending: true });

        if (projectId && projectId !== 'All') {
          query = query.eq('project_id', projectId);
        }

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        return (data || []) as Building[];
      } catch (err) {
        console.error('Failed to load buildings from Supabase:', err);
        throw new Error('Could not load towers and blocks. Check your connection and try again.');
      }
    }

    crmStore.init();
    return crmStore.buildings
      .filter((building) => !projectId || projectId === 'All' || building.project_id === projectId)
      .map((building) => ({
        ...building,
        project: crmStore.projects.find((project) => project.id === building.project_id),
      }));
  },

  async getUnits(filters?: {
    projectId?: string;
    buildingId?: string;
    status?: 'Available' | 'Booked' | 'All';
    type?: string;
  }): Promise<PropertyUnit[]> {
    const supabase = createClient();
    if (supabase) {
      try {
        let query = supabase
          .from('units')
          .select(`
            *,
            building:buildings (
              *,
              project:projects (*)
            )
          `)
          .order('unit_number', { ascending: true });

        if (filters?.buildingId && filters.buildingId !== 'All') {
          query = query.eq('building_id', filters.buildingId);
        }
        if (filters?.status && filters.status !== 'All') {
          query = query.eq('status', filters.status);
        }
        if (filters?.type && filters.type !== 'All') {
          query = query.eq('type', filters.type);
        }

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        if (data) {
          let units = data as PropertyUnit[];
          if (filters?.projectId && filters.projectId !== 'All') {
            units = units.filter(
              (u) =>
                u.building?.project?.id === filters.projectId ||
                u.building?.project_id === filters.projectId
            );
          }
          return units;
        }
        return [];
      } catch (err) {
        console.error('Failed to load units from Supabase:', err);
        throw new Error('Could not load units. Check your connection and try again.');
      }
    }

    crmStore.init();
    let units = [...crmStore.units];

    if (filters?.buildingId && filters.buildingId !== 'All') {
      units = units.filter((u) => u.building_id === filters.buildingId);
    } else if (filters?.projectId && filters.projectId !== 'All') {
      const buildings = crmStore.buildings.filter((b) => b.project_id === filters.projectId);
      const bIds = buildings.map((b) => b.id);
      units = units.filter((u) => bIds.includes(u.building_id));
    }

    if (filters?.status && filters.status !== 'All') {
      units = units.filter((u) => u.status === filters.status);
    }

    if (filters?.type && filters.type !== 'All') {
      units = units.filter((u) => u.type === filters.type);
    }

    return units.map((u) => {
      const building = crmStore.buildings.find((b) => b.id === u.building_id);
      const project = building ? crmStore.projects.find((p) => p.id === building.project_id) : undefined;
      return {
        ...u,
        building: building ? { ...building, project } : undefined,
      };
    });
  },

  async createUnit(input: Pick<PropertyUnit, 'building_id' | 'unit_number' | 'type' | 'floor' | 'area_sqft' | 'price'>): Promise<PropertyUnit> {
    const supabase = createClient();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('units')
          .insert({
            building_id: input.building_id,
            unit_number: input.unit_number,
            type: input.type,
            floor: input.floor,
            area_sqft: input.area_sqft,
            price: input.price,
            status: 'Available',
          })
          .select(`
            *,
            building:buildings (
              *,
              project:projects (*)
            )
          `)
          .single();

        if (!error && data) return data as PropertyUnit;
        if (error) throw new Error(friendlyInventoryError(error));
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to create unit in Supabase.';
        throw new Error(message);
      }
    }

    crmStore.init();
    const building = crmStore.buildings.find((item) => item.id === input.building_id);
    const project = building ? crmStore.projects.find((item) => item.id === building.project_id) : undefined;
    const now = new Date().toISOString();
    const unit: PropertyUnit = {
      ...input,
      id: `unit-${Date.now()}`,
      status: 'Available',
      created_at: now,
      updated_at: now,
      building: building ? { ...building, project } : undefined,
    };

    crmStore.units.unshift(unit);
    crmStore.persist();
    return unit;
  },

  async updateUnit(
    id: string,
    input: Pick<PropertyUnit, 'unit_number' | 'type' | 'floor' | 'area_sqft' | 'price'>
  ): Promise<void> {
    const supabase = createClient();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('units')
          .update({
            unit_number: input.unit_number,
            type: input.type,
            floor: input.floor,
            area_sqft: input.area_sqft,
            price: input.price,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select('id');

        if (error) throw new Error(friendlyInventoryError(error));
        if (!data?.length) throw new Error('Only admins and sales reps can edit units.');
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to update unit in Supabase.';
        throw new Error(message);
      }
    }

    crmStore.init();
    const unit = crmStore.units.find((item) => item.id === id);
    if (!unit) throw new Error('Unit not found.');
    unit.unit_number = input.unit_number;
    unit.type = input.type;
    unit.floor = input.floor;
    unit.area_sqft = input.area_sqft;
    unit.price = input.price;
    unit.updated_at = new Date().toISOString();
    crmStore.persist();
  },

  // --------------------------------------------------------------------------
  // ATOMIC CONCURRENCY BOOKING FLOW
  // --------------------------------------------------------------------------
  async bookPropertyUnit(params: {
    leadId: string;
    unitId: string;
    bookingAmount: number;
    notes?: string;
  }): Promise<{ success: boolean; bookingId: string; message: string }> {
    const currentUser = this.getCurrentUser();
    const supabase = createClient();

    // 1. Try real Supabase Stored Procedure (RPC) with Pessimistic 'FOR UPDATE' row lock
    if (supabase) {
      try {
        const isValidUuid = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
        const bookedByUuid = isValidUuid(currentUser.id) ? currentUser.id : null;

        const { data, error } = await supabase.rpc('book_property_unit', {
          p_lead_id: params.leadId,
          p_unit_id: params.unitId,
          p_booked_by: bookedByUuid,
          p_amount: params.bookingAmount,
          p_notes: params.notes || null,
        });

        if (error) {
          throw new Error(error.message || 'Booking conflict: Unit is no longer available.');
        }

        return {
          success: true,
          bookingId: data?.booking_id || 'supabase-booked',
          message: data?.message || 'Unit booked successfully!',
        };
      } catch (err: unknown) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        if (errorMessage.includes('UNIT_ALREADY_BOOKED')) {
          throw new Error('UNIT_ALREADY_BOOKED: This unit was just reserved or booked by another transaction.');
        }
        // If other error, rethrow
        throw new Error(errorMessage);
      }
    }

    // 2. Offline / Local Store Atomic Concurrency Control Implementation
    crmStore.init();

    // Artificial tiny delay to simulate network & allow testing concurrency races
    await new Promise((resolve) => setTimeout(resolve, 50));

    const unit = crmStore.units.find((u) => u.id === params.unitId);
    if (!unit) {
      throw new Error('Unit not found in inventory.');
    }

    // HARD CONCURRENCY CHECK: Must be Available
    if (unit.status !== 'Available') {
      throw new Error(`UNIT_ALREADY_BOOKED: Unit ${unit.unit_number} is already booked or reserved.`);
    }

    // Lead check
    const lead = crmStore.leads.find((l) => l.id === params.leadId);
    if (!lead) {
      throw new Error('Lead not found.');
    }

    // ATOMIC MUTATIONS:
    // a. Lock unit
    unit.status = 'Booked';
    unit.updated_at = new Date().toISOString();

    // b. Update lead stage to Booked
    lead.stage = 'Booked';
    lead.updated_at = new Date().toISOString();

    // c. Record confirmed booking
    const bookingId = 'booking-' + Date.now();
    const newBooking: Booking = {
      id: bookingId,
      lead_id: params.leadId,
      unit_id: params.unitId,
      booked_by: currentUser.id,
      booking_amount: params.bookingAmount,
      booking_date: new Date().toISOString(),
      status: 'Confirmed',
      notes: params.notes || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      lead,
      unit,
      booked_by_profile: currentUser,
    };

    crmStore.bookings.unshift(newBooking);

    // d. Append note audit trail
    crmStore.notes.unshift({
      id: 'note-book-' + Date.now(),
      lead_id: params.leadId,
      author_id: currentUser.id,
      note: `Unit ${unit.unit_number} secured with initial token of ₹${params.bookingAmount.toLocaleString('en-IN')}. Booking ID: ${bookingId}`,
      is_completed: true,
      created_at: new Date().toISOString(),
      author_profile: currentUser,
    });

    crmStore.persist();

    return {
      success: true,
      bookingId,
      message: `Unit ${unit.unit_number} successfully secured for ${lead.first_name} ${lead.last_name}!`,
    };
  },

  // --------------------------------------------------------------------------
  // BOOKINGS
  // --------------------------------------------------------------------------
  async getBookings(): Promise<Booking[]> {
    const supabase = createClient();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('bookings')
          .select(`
            *,
            lead:leads(*),
            unit:units(
              *,
              building:buildings(
                *,
                project:projects(*)
              )
            )
          `)
          .order('created_at', { ascending: false });

        if (!error && data) {
          return data as Booking[];
        }
        return [];
      } catch (err) {
        console.error('Failed to load bookings from Supabase:', err);
        return [];
      }
    }

    crmStore.init();
    return crmStore.bookings.map((b) => {
      const lead = crmStore.leads.find((l) => l.id === b.lead_id);
      const unit = crmStore.units.find((u) => u.id === b.unit_id);
      const building = unit ? crmStore.buildings.find((bg) => bg.id === unit.building_id) : undefined;
      const project = building ? crmStore.projects.find((p) => p.id === building.project_id) : undefined;
      const bookedBy = crmStore.profiles.find((p) => p.id === b.booked_by);

      return {
        ...b,
        lead,
        unit: unit ? { ...unit, building: building ? { ...building, project } : undefined } : undefined,
        booked_by_profile: bookedBy,
      };
    });
  },

  async cancelBooking(params: { bookingId: string; reason?: string }): Promise<void> {
    const currentUser = this.getCurrentUser();
    const isValidUuid = (val?: string | null) =>
      Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
    const supabase = createClient();

    if (supabase) {
      // 1. Preferred: atomic RPC (locks the booking, frees the unit, reverts the lead)
      let permissionError: string | null = null;
      try {
        const { error } = await supabase.rpc('cancel_property_booking', {
          p_booking_id: params.bookingId,
          p_cancelled_by: isValidUuid(currentUser.id) ? currentUser.id : null,
          p_reason: params.reason || null,
        });
        if (!error) return;
        if (/NOT_AUTHORIZED|NOT_AUTHENTICATED/.test(error.message || '')) {
          permissionError = error.message.replace(/^(NOT_AUTHORIZED|NOT_AUTHENTICATED):\s*/, '');
        }
      } catch {
        // Fall through to the manual multi-step release below
      }
      // The server refused on permissions: surface that instead of retrying
      // through the manual path (which RLS would reject with a vaguer error).
      if (permissionError) throw new Error(permissionError);

      try {
        const { data: booking, error: fetchError } = await supabase
          .from('bookings')
          .select('*')
          .eq('id', params.bookingId)
          .single();

        if (fetchError || !booking) throw new Error('Booking not found.');
        if (booking.status === 'Cancelled') return;

        const now = new Date().toISOString();
        const { error: cancelError } = await supabase
          .from('bookings')
          .update({ status: 'Cancelled', updated_at: now })
          .eq('id', params.bookingId);

        if (cancelError) throw new Error(cancelError.message);

        // Release the unit only when no other confirmed booking holds it
        const { data: unitBookings } = await supabase
          .from('bookings')
          .select('id')
          .eq('unit_id', booking.unit_id)
          .eq('status', 'Confirmed');

        if (!unitBookings || unitBookings.length === 0) {
          await supabase
            .from('units')
            .update({ status: 'Available', updated_at: now })
            .eq('id', booking.unit_id);
        }

        // Move the lead back into the pipeline when it has no confirmed booking left
        const { data: leadBookings } = await supabase
          .from('bookings')
          .select('id')
          .eq('lead_id', booking.lead_id)
          .eq('status', 'Confirmed');

        if (!leadBookings || leadBookings.length === 0) {
          await supabase
            .from('leads')
            .update({ stage: 'Negotiation', updated_at: now })
            .eq('id', booking.lead_id)
            .eq('stage', 'Booked');
        }

        await supabase.from('lead_notes').insert({
          lead_id: booking.lead_id,
          author_id: isValidUuid(currentUser.id) ? currentUser.id : null,
          note: `Booking ${params.bookingId} was cancelled and the unit released back to available inventory.${
            params.reason ? ` Reason: ${params.reason}` : ''
          }`,
          activity_type: 'Status Change',
        });
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to cancel booking.';
        throw new Error(message);
      }
    }

    // Local store fallback
    crmStore.init();
    const booking = crmStore.bookings.find((item) => item.id === params.bookingId);
    if (!booking) throw new Error('Booking not found.');
    if (booking.status === 'Cancelled') return;

    const now = new Date().toISOString();
    booking.status = 'Cancelled';
    booking.updated_at = now;

    const stillConfirmedForUnit = crmStore.bookings.some(
      (item) => item.unit_id === booking.unit_id && item.status === 'Confirmed'
    );
    if (!stillConfirmedForUnit) {
      const unit = crmStore.units.find((item) => item.id === booking.unit_id);
      if (unit) {
        unit.status = 'Available';
        unit.updated_at = now;
      }
    }

    const stillConfirmedForLead = crmStore.bookings.some(
      (item) => item.lead_id === booking.lead_id && item.status === 'Confirmed'
    );
    if (!stillConfirmedForLead) {
      const lead = crmStore.leads.find((item) => item.id === booking.lead_id);
      if (lead && lead.stage === 'Booked') {
        lead.stage = 'Negotiation';
        lead.updated_at = now;
      }
    }

    crmStore.notes.unshift({
      id: 'note-cancel-' + Date.now(),
      lead_id: booking.lead_id,
      author_id: currentUser.id,
      note: `Booking was cancelled and the unit released back to available inventory.${
        params.reason ? ` Reason: ${params.reason}` : ''
      }`,
      activity_type: 'Status Change',
      created_at: now,
      author_profile: currentUser,
    });

    crmStore.persist();
  },

  // --------------------------------------------------------------------------
  // DASHBOARD METRICS
  // --------------------------------------------------------------------------
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const supabase = createClient();
    if (supabase) {
      try {
        const [leadsRes, unitsRes, bookingsRes, notesRes] = await Promise.all([
          supabase.from('leads').select('*'),
          supabase.from('units').select('id, price, status'),
          supabase.from('bookings').select('*, lead:leads(*), unit:units(*, building:buildings(*, project:projects(*)))').order('created_at', { ascending: false }),
          supabase.from('lead_notes').select('*, lead:leads(*)').order('created_at', { ascending: false }),
        ]);

        if (!leadsRes.error && !unitsRes.error && leadsRes.data && unitsRes.data) {
          const leads = (leadsRes.data || []) as Lead[];
          const units = (unitsRes.data || []) as PropertyUnit[];
          const bookings = (bookingsRes.data || []) as Booking[];
          const notes = (notesRes.data || []) as (LeadNote & { lead?: Lead })[];

          const stageCounts: Record<LeadStage, number> = {
            New: 0,
            Contacted: 0,
            'Site Visit': 0,
            Interested: 0,
            Negotiation: 0,
            Booked: 0,
            Lost: 0,
          };

          leads.forEach((l) => {
            if (stageCounts[l.stage] !== undefined) {
              stageCounts[l.stage]++;
            }
          });

          const activeBookings = bookings.filter((b) => b.status !== 'Cancelled');
          const totalRevenue = activeBookings.reduce((sum, b) => sum + (Number(b.unit?.price) || Number(b.booking_amount) || 0), 0);
          const availableUnits = units.filter((u) => u.status === 'Available').length;
          const bookedUnits = units.filter((u) => u.status === 'Booked').length;

          const now = new Date();
          const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
          const endOfToday = startOfToday + 24 * 3600 * 1000;

          const upcomingFollowUps = notes
            .filter((n) => n.follow_up_date && !n.is_completed)
            .sort((a, b) => new Date(a.follow_up_date!).getTime() - new Date(b.follow_up_date!).getTime());

          const followUpsToday = upcomingFollowUps.filter((n) => {
            const t = new Date(n.follow_up_date!).getTime();
            return t >= startOfToday && t <= endOfToday;
          }).length;

          return {
            totalLeads: leads.length,
            activeLeads: leads.filter((l) => l.stage !== 'Booked' && l.stage !== 'Lost').length,
            bookedLeads: stageCounts['Booked'] || 0,
            totalRevenue,
            availableUnits,
            bookedUnits,
            followUpsToday,
            leadsByStage: stageCounts,
            recentBookings: activeBookings.slice(0, 5),
            upcomingFollowUps: upcomingFollowUps.slice(0, 6),
          };
        }
      } catch (err) {
        console.error('Failed to load dashboard metrics from Supabase:', err);
      }
    }

    crmStore.init();
    const leads = crmStore.leads;
    const units = crmStore.units;
    const bookings = await this.getBookings();

    const stageCounts: Record<LeadStage, number> = {
      New: 0,
      Contacted: 0,
      'Site Visit': 0,
      Interested: 0,
      Negotiation: 0,
      Booked: 0,
      Lost: 0,
    };

    leads.forEach((l) => {
      if (stageCounts[l.stage] !== undefined) {
        stageCounts[l.stage]++;
      }
    });

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endOfToday = startOfToday + 24 * 3600 * 1000;

    const upcomingFollowUps = crmStore.notes
      .filter((n) => n.follow_up_date && !n.is_completed)
      .map((n) => ({
        ...n,
        lead: crmStore.leads.find((l) => l.id === n.lead_id),
      }))
      .sort((a, b) => new Date(a.follow_up_date!).getTime() - new Date(b.follow_up_date!).getTime());

    const followUpsToday = upcomingFollowUps.filter((n) => {
      const t = new Date(n.follow_up_date!).getTime();
      return t >= startOfToday && t <= endOfToday;
    }).length;

    const activeBookings = bookings.filter((b) => b.status !== 'Cancelled');
    const totalRevenue = activeBookings.reduce((sum, b) => sum + (b.unit?.price || b.booking_amount), 0);
    const bookedUnits = units.filter((u) => u.status === 'Booked').length;
    const availableUnits = units.filter((u) => u.status === 'Available').length;

    return {
      totalLeads: leads.length,
      activeLeads: leads.filter((l) => l.stage !== 'Booked' && l.stage !== 'Lost').length,
      bookedLeads: stageCounts['Booked'],
      totalRevenue,
      availableUnits,
      bookedUnits,
      followUpsToday,
      leadsByStage: stageCounts,
      recentBookings: activeBookings.slice(0, 5),
      upcomingFollowUps: upcomingFollowUps.slice(0, 6),
    };
  },

  async getTodayBrief(): Promise<{
    todayFollowUps: (LeadNote & { lead?: Lead })[];
    overdueFollowUps: (LeadNote & { lead?: Lead })[];
    completedTodayCount: number;
    todayLeads: Lead[];
  }> {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endOfToday = startOfToday + 24 * 3600 * 1000 - 1;
    const currentUser = this.getCurrentUser();
    const isRepOnly = currentUser?.role === 'sales_rep';

    const supabase = createClient();
    if (supabase) {
      try {
        const [{ data: notesData }, leads] = await Promise.all([
          supabase
            .from('lead_notes')
            .select('*, lead:leads!inner(*, assigned_profile:profiles!assigned_to(*))')
            .not('follow_up_date', 'is', null)
            .lte('follow_up_date', new Date(endOfToday).toISOString())
            .order('follow_up_date', { ascending: true }),
          this.getLeads(),
        ]);

        const rawNotes = ((notesData || []) as (LeadNote & { lead?: Lead })[]).filter(
          (n) => !isRepOnly || n.lead?.assigned_to === currentUser?.id
        );

        const todayFollowUps = rawNotes.filter((n) => {
          const t = new Date(n.follow_up_date!).getTime();
          return !n.is_completed && n.follow_up_status !== 'Completed' && n.follow_up_status !== 'Cancelled' && t >= startOfToday && t <= endOfToday;
        });

        const completedTodayCount = rawNotes.filter((n) => {
          const t = new Date(n.follow_up_date!).getTime();
          return (n.is_completed || n.follow_up_status === 'Completed') && t >= startOfToday && t <= endOfToday;
        }).length;

        const overdueFollowUps = rawNotes.filter((n) => {
          const t = new Date(n.follow_up_date!).getTime();
          return !n.is_completed && n.follow_up_status !== 'Completed' && n.follow_up_status !== 'Cancelled' && t < startOfToday;
        });

        const todayLeads = leads.filter((l) => {
          if (isRepOnly && l.assigned_to !== currentUser?.id) return false;
          const t = new Date(l.created_at).getTime();
          return t >= startOfToday && t <= endOfToday;
        });

        return { todayFollowUps, overdueFollowUps, completedTodayCount, todayLeads };
      } catch {
        // Fallback to mock store below
      }
    }

    crmStore.init();
    const leads = await this.getLeads();
    const notesWithLead = crmStore.notes
      .filter((n) => n.follow_up_date)
      .map((n) => ({
        ...n,
        lead: crmStore.leads.find((l) => l.id === n.lead_id),
      }))
      .filter((n) => !isRepOnly || n.lead?.assigned_to === currentUser?.id)
      .sort((a, b) => new Date(a.follow_up_date!).getTime() - new Date(b.follow_up_date!).getTime());

    const todayFollowUps = notesWithLead.filter((n) => {
      const t = new Date(n.follow_up_date!).getTime();
      return !n.is_completed && n.follow_up_status !== 'Completed' && n.follow_up_status !== 'Cancelled' && t >= startOfToday && t <= endOfToday;
    });

    const completedTodayCount = notesWithLead.filter((n) => {
      const t = new Date(n.follow_up_date!).getTime();
      return (n.is_completed || n.follow_up_status === 'Completed') && t >= startOfToday && t <= endOfToday;
    }).length;

    const overdueFollowUps = notesWithLead.filter((n) => {
      const t = new Date(n.follow_up_date!).getTime();
      return !n.is_completed && n.follow_up_status !== 'Completed' && n.follow_up_status !== 'Cancelled' && t < startOfToday;
    });

    const todayLeads = leads.filter((l) => {
      const t = new Date(l.created_at).getTime();
      return t >= startOfToday && t <= endOfToday;
    });

    return { todayFollowUps, overdueFollowUps, completedTodayCount, todayLeads };
  },

  resetDemo() {
    crmStore.resetAll();
  },
};
