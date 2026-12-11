'use client';

import React, { useState, useEffect, useTransition, Suspense } from 'react';
import { motion } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { Lead, LeadStage, LeadSource, LEAD_SOURCES, Profile, ClientStats } from '@/lib/types/crm';
import { crmService } from '@/lib/crm-service';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LeadTable } from '@/components/leads/LeadTable';
import { LeadKanban } from '@/components/leads/LeadKanban';
import { LeadModal } from '@/components/leads/LeadModal';
import { BookingModal } from '@/components/bookings/BookingModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/common/DatePicker';
import { Card, CardContent } from '@/components/ui/card';
import { Count } from '@/components/dashboard/Count';
import { KanbanSkeleton, KpiRowSkeleton, TableSkeleton } from '@/components/common/Skeletons';
import { LoadingRegion } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  Filter,
  Users,
  Activity,
  CheckCircle2,
  CalendarClock,
} from 'lucide-react';
import { toast } from 'sonner';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

function LeadsPageInner() {
  const searchParams = useSearchParams();
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [stats, setStats] = useState<ClientStats | null>(null);
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('table');
  const [scope, setScope] = useState<'mine' | 'all'>('all');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('All');
  const [assignedFilter, setAssignedFilter] = useState<string>('All');
  const [sourceFilter, setSourceFilter] = useState<string>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Modals state
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [activeLeadForBooking, setActiveLeadForBooking] = useState<Lead | null>(null);

  const [, startTransition] = useTransition();

  useEffect(() => {
    const user = crmService.getCurrentUser();
    setCurrentUser(user);
    const assignedToParam = searchParams.get('assignedTo');
    if (assignedToParam) {
      setScope('all');
      setAssignedFilter(assignedToParam);
    } else {
      setScope(user.role === 'admin' ? 'all' : 'mine');
    }
    crmService.getAllProfiles().then(setProfiles);

    const handleUserChange = () => {
      const refreshed = crmService.getCurrentUser();
      setCurrentUser(refreshed);
      loadLeads();
    };
    window.addEventListener('crm-user-changed', handleUserChange);
    window.addEventListener('crm-data-reset', handleUserChange);
    return () => {
      window.removeEventListener('crm-user-changed', handleUserChange);
      window.removeEventListener('crm-data-reset', handleUserChange);
    };
  }, []);

  useEffect(() => {
    loadLeads();
  }, [stageFilter, assignedFilter, sourceFilter, dateFrom, dateTo, search, scope, currentUser?.id]);

  const buildFilters = () => ({
    stage: stageFilter as LeadStage | 'All',
    assignedTo: scope === 'mine' && currentUser ? currentUser.id : assignedFilter,
    leadSource: sourceFilter as LeadSource | 'All',
    dateFrom: dateFrom ? new Date(dateFrom).toISOString() : undefined,
    dateTo: dateTo ? new Date(dateTo + 'T23:59:59').toISOString() : undefined,
    search,
  });

  const loadLeads = async () => {
    startTransition(async () => {
      const filters = buildFilters();
      const data = await crmService.getLeads(filters);
      setLeads(data);
      const clientStats = await crmService.getClientStats(filters);
      setStats(clientStats);
      setIsLoading(false);
    });
  };

  const handleStageChange = async (leadId: string, newStage: LeadStage) => {
    // "Booked" isn't a plain status flip — it means a property unit was sold,
    // so route through the booking flow instead of silently marking it done.
    if (newStage === 'Booked') {
      const lead = leads.find((l) => l.id === leadId);
      if (lead) handleOpenBooking(lead);
      return;
    }

    const previousLeads = leads;
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, stage: newStage } : l)));
    try {
      await crmService.updateLeadStage(leadId, newStage);
      toast.success(`Lead stage updated to ${newStage}`);
      loadLeads();
    } catch {
      setLeads(previousLeads);
      toast.error('Failed to update lead stage.');
    }
  };

  const handleOpenBooking = (lead: Lead) => {
    setActiveLeadForBooking(lead);
    setIsBookingModalOpen(true);
  };

  const leadActions = (
    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto">
      {/* View Toggle */}
      <div className="bg-muted p-1 rounded-md border border-border flex items-center shadow-2xs shrink-0">
        <button
          type="button"
          onClick={() => setViewMode('kanban')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer ${
            viewMode === 'kanban'
              ? 'bg-background text-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <LayoutGrid className="h-3 w-3" />
          Pipeline
        </button>
        <button
          type="button"
          onClick={() => setViewMode('table')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer ${
            viewMode === 'table'
              ? 'bg-background text-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <List className="h-3 w-3" />
          Table
        </button>
      </div>

      <Button
        onClick={() => setIsLeadModalOpen(true)}
        size="sm"
        className="h-8 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer flex-1 sm:flex-none whitespace-nowrap"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Lead
      </Button>
    </div>
  );

  return (
    <DashboardShell
      title="Pipeline"
    >
      <div className="space-y-5 sm:space-y-6">
        {/* Page Title & Main Actions Row */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Lead Management
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Track buyer prospects through the 7-stage pipeline.
            </p>
          </div>
          {leadActions}
        </div>

        {isLoading ? (
          <LoadingRegion label="Loading leads" className="space-y-5">
            <KpiRowSkeleton />
            {viewMode === 'kanban' ? <KanbanSkeleton columns={7} /> : <TableSkeleton columns={[2, 1.4, 1.6, 1, 1, 1, 1, 1, 0.6]} rows={8} />}
          </LoadingRegion>
        ) : (
        <>
        {/* Stats Row */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EXPO, delay: 0.02 }}
              whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
            >
            <Card className="shadow-2xs rounded-[20px]">
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/12 text-primary shrink-0">
                  <Users className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-bold text-foreground leading-none">
                    <Count value={stats.totalClients} format={(n) => `${Math.round(n)}`} duration={1} delay={0.15} />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">Total Clients</div>
                </div>
              </CardContent>
            </Card>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EXPO, delay: 0.08 }}
              whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
            >
            <Card className="shadow-2xs rounded-[20px]">
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning/15 text-warning shrink-0">
                  <Activity className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-bold text-foreground leading-none">
                    <Count value={stats.activeLeads} format={(n) => `${Math.round(n)}`} duration={1} delay={0.2} />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">Active Leads</div>
                </div>
              </CardContent>
            </Card>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EXPO, delay: 0.14 }}
              whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
            >
            <Card className="shadow-2xs rounded-[20px]">
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success/15 text-success shrink-0">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-bold text-foreground leading-none">
                    <Count value={stats.convertedClients} format={(n) => `${Math.round(n)}`} duration={1} delay={0.25} />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">Converted</div>
                </div>
              </CardContent>
            </Card>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EXPO, delay: 0.2 }}
              whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
            >
            <Card className="shadow-2xs rounded-[20px]">
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-info/12 text-info shrink-0">
                  <CalendarClock className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-bold text-foreground leading-none">
                    <Count value={stats.pendingFollowUps} format={(n) => `${Math.round(n)}`} duration={1} delay={0.3} />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">Pending Follow-ups</div>
                </div>
              </CardContent>
            </Card>
            </motion.div>
          </div>
        )}

        {/* Search & Filter Bar */}
        <div className="flex flex-col gap-3 bg-card p-3 rounded-2xl shadow-card">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            {/* Search */}
            <div className="relative flex-1 w-full min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, email, notes..."
                className="pl-9 text-xs bg-muted/40 border-transparent"
              />
            </div>

            {/* My Clients / All Clients toggle */}
            <div className="bg-muted p-1 rounded-md border border-border flex items-center shadow-2xs shrink-0">
              <button
                type="button"
                onClick={() => setScope('mine')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                  scope === 'mine'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                My Clients
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                  scope === 'all'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                All Clients
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="flex items-center gap-2 w-full flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground whitespace-nowrap shrink-0">
              <Filter className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="hidden sm:inline">Filters:</span>
            </div>

            {/* Stage Filter */}
            <Select value={stageFilter} onValueChange={(val) => val && setStageFilter(val)}>
              <SelectTrigger className="flex-1 sm:flex-none sm:w-[130px] text-xs h-9 bg-muted/30 min-w-0">
                <SelectValue placeholder="All Stages" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Stages</SelectItem>
                <SelectItem value="New">New</SelectItem>
                <SelectItem value="Contacted">Contacted</SelectItem>
                <SelectItem value="Site Visit">Site Visit</SelectItem>
                <SelectItem value="Interested">Interested</SelectItem>
                <SelectItem value="Negotiation">Negotiation</SelectItem>
                <SelectItem value="Booked">Booked</SelectItem>
                <SelectItem value="Lost">Lost</SelectItem>
              </SelectContent>
            </Select>

            {/* Lead Source Filter */}
            <Select value={sourceFilter} onValueChange={(val) => val && setSourceFilter(val)}>
              <SelectTrigger className="flex-1 sm:flex-none sm:w-[140px] text-xs h-9 bg-muted/30 min-w-0">
                <SelectValue placeholder="All Sources" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Sources</SelectItem>
                {LEAD_SOURCES.map((src) => (
                  <SelectItem key={src} value={src}>
                    {src}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Assigned Agent Filter (only meaningful in "All Clients" scope) */}
            {scope === 'all' && (
              <Select value={assignedFilter} onValueChange={(val) => val && setAssignedFilter(val)}>
                <SelectTrigger className="flex-1 sm:flex-none sm:w-[150px] text-xs h-9 bg-muted/30 min-w-0">
                  <SelectValue placeholder="All Agents">
                    {(val: string) => {
                      if (val === 'All') return 'All Sales Reps';
                      const p = profiles.find((profile) => profile.id === val);
                      return p ? `${p.full_name.split(' ')[0]} (${p.role === 'admin' ? 'Admin' : 'Rep'})` : 'All Agents';
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Sales Reps</SelectItem>
                  {profiles.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.full_name.split(' ')[0]} ({p.role === 'admin' ? 'Admin' : 'Rep'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {/* Date Range Filter */}
            <div className="flex items-center gap-1.5">
              <DatePicker value={dateFrom} onChange={setDateFrom} placeholder="From" aria-label="From date" />
              <span className="text-xs text-muted-foreground">to</span>
              <DatePicker value={dateTo} onChange={setDateTo} placeholder="To" aria-label="To date" />
            </div>
          </div>
        </div>

        {/* View Content (Kanban or Table) */}
        {viewMode === 'kanban' ? (
          <LeadKanban
            leads={leads}
            onStageChange={handleStageChange}
            onBookLead={handleOpenBooking}
          />
        ) : (
          <LeadTable
            leads={leads}
            onStageChange={handleStageChange}
            onBookLead={handleOpenBooking}
          />
        )}
        </>
        )}
      </div>

      {/* Modals */}
      <LeadModal
        isOpen={isLeadModalOpen}
        onClose={() => setIsLeadModalOpen(false)}
        onSuccess={() => loadLeads()}
      />

      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => {
          setIsBookingModalOpen(false);
          setActiveLeadForBooking(null);
        }}
        defaultLeadId={activeLeadForBooking?.id}
        onBookingSuccess={() => loadLeads()}
      />
    </DashboardShell>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={null}>
      <LeadsPageInner />
    </Suspense>
  );
}
