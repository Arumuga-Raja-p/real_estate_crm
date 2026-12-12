'use client';

import React, { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { format, startOfDay, subDays, endOfDay, isWithinInterval } from 'date-fns';
import { crmService } from '@/lib/crm-service';
import {
  LEAD_SOURCES,
  LEAD_STAGES,
  Lead,
  LeadNote,
  Profile,
} from '@/lib/types/crm';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { StageBadge } from '@/components/leads/StageBadge';
import { LeadModal } from '@/components/leads/LeadModal';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CalendarClock,
  UserPlus,
  Search,
  CheckCircle2,
  Plus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
const PAGE_SIZE = 20;

type FollowUpFilter = 'today' | 'overdue' | 'upcoming';
type LeadDateFilter = 'today' | 'yesterday' | 'week';

function TodayWorkspaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'leads' ? 'leads' : 'followups';

  const [mainTab, setMainTab] = useState<'followups' | 'leads'>(initialTab);
  const [followUpFilter, setFollowUpFilter] = useState<FollowUpFilter>('today');
  const [leadDateFilter, setLeadDateFilter] = useState<LeadDateFilter>('today');

  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);

  const [todayFollowUps, setTodayFollowUps] = useState<(LeadNote & { lead?: Lead })[]>([]);
  const [overdueFollowUps, setOverdueFollowUps] = useState<(LeadNote & { lead?: Lead })[]>([]);
  const [upcomingFollowUps, setUpcomingFollowUps] = useState<(LeadNote & { lead?: Lead })[]>([]);
  const [completedTodayCount, setCompletedTodayCount] = useState(0);
  const [allLeads, setAllLeads] = useState<Lead[]>([]);

  const [search, setSearch] = useState('');
  const [repFilter, setRepFilter] = useState<string>('all');
  const [stageOrSourceFilter, setStageOrSourceFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const user = crmService.getCurrentUser();
    setCurrentUser(user);

    const [brief, metrics, leads, allProfiles] = await Promise.all([
      crmService.getTodayBrief(),
      crmService.getDashboardMetrics(),
      crmService.getLeads(),
      crmService.getAllProfiles(),
    ]);

    const todayEnd = endOfDay(new Date()).getTime();
    const future = metrics.upcomingFollowUps.filter(
      (n) => n.follow_up_date && new Date(n.follow_up_date).getTime() > todayEnd
    );

    setTodayFollowUps(brief.todayFollowUps);
    setOverdueFollowUps(brief.overdueFollowUps);
    setUpcomingFollowUps(future);
    setCompletedTodayCount(brief.completedTodayCount);
    setAllLeads(leads);
    setProfiles(allProfiles);
    setLoading(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadData);
    window.addEventListener('crm-brief-updated', loadData);
    window.addEventListener('crm-user-changed', loadData);
    return () => {
      window.removeEventListener('crm-brief-updated', loadData);
      window.removeEventListener('crm-user-changed', loadData);
    };
  }, [loadData]);

  const handleMarkDone = async (noteId: string) => {
    setBusyId(noteId);
    try {
      await crmService.completeFollowUp(noteId);
      toast.success('Follow-up completed!');
      await loadData();
      window.dispatchEvent(new CustomEvent('crm-brief-updated'));
    } catch {
      toast.error('Failed to mark follow-up done.');
    } finally {
      setBusyId(null);
    }
  };

  // Filtered Follow-Ups
  const filteredFollowUps = useMemo(() => {
    const base =
      followUpFilter === 'today'
        ? todayFollowUps
        : followUpFilter === 'overdue'
          ? overdueFollowUps
          : upcomingFollowUps;

    const q = search.trim().toLowerCase();
    return base.filter((item) => {
      if (repFilter !== 'all' && item.lead?.assigned_to !== repFilter) return false;
      if (stageOrSourceFilter !== 'all' && item.lead?.stage !== stageOrSourceFilter) return false;
      if (!q) return true;
      const name = item.lead ? `${item.lead.first_name} ${item.lead.last_name}`.toLowerCase() : '';
      const phone = item.lead?.phone?.toLowerCase() || '';
      const note = item.note?.toLowerCase() || '';
      return name.includes(q) || phone.includes(q) || note.includes(q);
    });
  }, [followUpFilter, todayFollowUps, overdueFollowUps, upcomingFollowUps, search, repFilter, stageOrSourceFilter]);

  // Filtered Leads by Date (Today / Yesterday / Last 7 Days)
  const filteredLeads = useMemo(() => {
    const now = new Date();
    const start =
      leadDateFilter === 'today'
        ? startOfDay(now)
        : leadDateFilter === 'yesterday'
          ? startOfDay(subDays(now, 1))
          : startOfDay(subDays(now, 6));
    const end = leadDateFilter === 'yesterday' ? endOfDay(subDays(now, 1)) : endOfDay(now);

    const q = search.trim().toLowerCase();
    return allLeads.filter((lead) => {
      if (!isWithinInterval(new Date(lead.created_at), { start, end })) return false;
      if (repFilter !== 'all' && lead.assigned_to !== repFilter) return false;
      if (stageOrSourceFilter !== 'all' && lead.source !== stageOrSourceFilter) return false;
      if (!q) return true;
      const name = `${lead.first_name} ${lead.last_name}`.toLowerCase();
      return name.includes(q) || lead.phone.toLowerCase().includes(q) || (lead.email || '').toLowerCase().includes(q);
    });
  }, [allLeads, leadDateFilter, search, repFilter, stageOrSourceFilter]);

  const activeRowsCount = mainTab === 'followups' ? filteredFollowUps.length : filteredLeads.length;
  const totalPages = Math.max(1, Math.ceil(activeRowsCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;

  const pagedFollowUps = filteredFollowUps.slice(pageStart, pageStart + PAGE_SIZE);
  const pagedLeads = filteredLeads.slice(pageStart, pageStart + PAGE_SIZE);

  const totalToday = todayFollowUps.length + completedTodayCount;
  const pct = totalToday > 0 ? Math.round((completedTodayCount / totalToday) * 100) : 0;

  return (
    <DashboardShell title="Today's Work Queue">
      <div className="space-y-5">
        {/* Top Header Row */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                Follow-Ups &amp; Today&apos;s Leads
              </h2>
              <Badge className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-0 text-xs font-semibold">
                {completedTodayCount}/{totalToday} Done ({pct}%)
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Full-table workspace for {format(new Date(), 'dd MMMM yyyy')} — click any row to open the lead profile.
            </p>
          </div>

          <Button
            onClick={() => setIsLeadModalOpen(true)}
            className="h-10 rounded-full px-5 text-sm font-semibold gap-1.5 cursor-pointer self-start lg:self-auto"
          >
            <Plus className="h-4 w-4" />
            Add Lead
          </Button>
        </div>

        {/* Main Switcher + Search/Filter Bar */}
        <Card className="rounded-[22px]">
          <CardContent className="p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Primary Tabs: Follow-Ups vs New Leads */}
              <div className="flex items-center rounded-full bg-muted/70 p-1 self-start">
                <button
                  type="button"
                  onClick={() => {
                    setMainTab('followups');
                    setStageOrSourceFilter('all');
                    setPage(1);
                  }}
                  className={`relative px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    mainTab === 'followups' ? 'text-white' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {mainTab === 'followups' && (
                    <motion.span
                      layoutId="todayPageMainTab"
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Follow-Ups ({todayFollowUps.length + overdueFollowUps.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMainTab('leads');
                    setStageOrSourceFilter('all');
                    setPage(1);
                  }}
                  className={`relative px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    mainTab === 'leads' ? 'text-white' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {mainTab === 'leads' && (
                    <motion.span
                      layoutId="todayPageMainTab"
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <UserPlus className="h-3.5 w-3.5" />
                    New Leads ({filteredLeads.length})
                  </span>
                </button>
              </div>

              {/* Sub-filter pills */}
              {mainTab === 'followups' ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'today', label: `Today (${todayFollowUps.length})` },
                      { id: 'overdue', label: `Overdue (${overdueFollowUps.length})` },
                      { id: 'upcoming', label: `Upcoming (${upcomingFollowUps.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setFollowUpFilter(f.id);
                        setPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        followUpFilter === f.id
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30'
                          : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'today', label: 'Today' },
                      { id: 'yesterday', label: 'Yesterday' },
                      { id: 'week', label: 'Last 7 Days' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setLeadDateFilter(f.id);
                        setPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        leadDateFilter === f.id
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30'
                          : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Search + Dropdown Filters */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={
                    mainTab === 'followups'
                      ? 'Search client name, phone, or follow-up note...'
                      : 'Search lead name, phone, or email...'
                  }
                  className="pl-9 h-9 rounded-full text-xs bg-muted/50 border-0"
                />
              </div>

              {currentUser?.role === 'admin' && (
                <Select
                  value={repFilter}
                  onValueChange={(v) => {
                    setRepFilter(v || 'all');
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-48 h-9 rounded-full text-xs bg-muted/50 border-0">
                    <SelectValue placeholder="All Sales Reps" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Sales Reps</SelectItem>
                    {profiles.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Select
                value={stageOrSourceFilter}
                onValueChange={(v) => {
                  setStageOrSourceFilter(v || 'all');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-44 h-9 rounded-full text-xs bg-muted/50 border-0">
                  <SelectValue placeholder={mainTab === 'followups' ? 'All Stages' : 'All Sources'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {mainTab === 'followups' ? 'All Stages' : 'All Sources'}
                  </SelectItem>
                  {(mainTab === 'followups' ? LEAD_STAGES : LEAD_SOURCES).map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Full Table */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EXPO }}
        >
          <Card className="rounded-[22px] overflow-hidden">
            {loading ? (
              <div className="p-10 text-center text-xs text-muted-foreground">
                Loading {mainTab === 'followups' ? 'follow-ups' : 'leads'}...
              </div>
            ) : mainTab === 'followups' ? (
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="px-4 text-xs font-semibold">Client</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Stage</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Follow-Up Note</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Due</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Sales Rep</TableHead>
                    <TableHead className="px-4 text-right text-xs font-semibold">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedFollowUps.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-12 text-center">
                        <Sparkles className="h-6 w-6 text-emerald-500 mx-auto mb-2" />
                        <p className="text-sm font-semibold">No follow-ups found</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Try switching filter tabs or clearing your search.
                        </p>
                      </TableCell>
                    </TableRow>
                  ) : (
                    pagedFollowUps.map((item) => (
                      <TableRow
                        key={item.id}
                        onClick={() => {
                          if (item.lead) router.push(`/leads/${item.lead.id}`);
                        }}
                        className="hover:bg-accent/55 transition-colors cursor-pointer"
                      >
                        <TableCell className="px-4">
                          <div className="font-semibold text-xs text-foreground">
                            {item.lead ? `${item.lead.first_name} ${item.lead.last_name}` : 'Prospect'}
                          </div>
                          {item.lead?.phone && (
                            <div className="text-[11px] text-muted-foreground">{item.lead.phone}</div>
                          )}
                        </TableCell>
                        <TableCell className="px-3">
                          {item.lead?.stage && <StageBadge stage={item.lead.stage} />}
                        </TableCell>
                        <TableCell className="px-3 max-w-xs">
                          <p className="text-xs text-muted-foreground line-clamp-2">{item.note}</p>
                        </TableCell>
                        <TableCell className="px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                              followUpFilter === 'overdue'
                                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {item.follow_up_date
                              ? format(new Date(item.follow_up_date), 'dd MMM, hh:mm a')
                              : 'Today'}
                          </span>
                        </TableCell>
                        <TableCell className="px-3 text-xs text-muted-foreground whitespace-nowrap">
                          {item.lead?.assigned_profile?.full_name || 'Unassigned'}
                        </TableCell>
                        <TableCell className="px-4 text-right">
                          {followUpFilter !== 'upcoming' ? (
                            <Button
                              size="xs"
                              disabled={busyId === item.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMarkDone(item.id);
                              }}
                              className="rounded-full gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {busyId === item.id ? 'Saving...' : 'Done'}
                            </Button>
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground inline" />
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            ) : (
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="px-4 text-xs font-semibold">Lead</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Source</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Stage</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Budget (₹)</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Preference</TableHead>
                    <TableHead className="px-3 text-xs font-semibold">Sales Rep</TableHead>
                    <TableHead className="px-4 text-right text-xs font-semibold">Added</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedLeads.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-12 text-center">
                        <UserPlus className="h-6 w-6 text-muted-foreground/60 mx-auto mb-2" />
                        <p className="text-sm font-semibold">No leads in this range</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Click + Add Lead to register a new inquiry.
                        </p>
                      </TableCell>
                    </TableRow>
                  ) : (
                    pagedLeads.map((lead) => (
                      <TableRow
                        key={lead.id}
                        onClick={() => router.push(`/leads/${lead.id}`)}
                        className="hover:bg-accent/55 transition-colors cursor-pointer"
                      >
                        <TableCell className="px-4">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-7 w-7 shrink-0">
                              <AvatarFallback className="text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                {lead.first_name?.[0] || 'L'}
                                {lead.last_name?.[0] || ''}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-semibold text-xs text-foreground">
                                {lead.first_name} {lead.last_name}
                              </div>
                              <div className="text-[11px] text-muted-foreground">{lead.phone}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-3">
                          <Badge variant="secondary" className="rounded-full text-[10px]">
                            {lead.source}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-3">
                          <StageBadge stage={lead.stage} />
                        </TableCell>
                        <TableCell className="px-3 text-xs font-medium whitespace-nowrap">
                          ₹{lead.budget_min.toLocaleString('en-IN')} – ₹{lead.budget_max.toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell className="px-3 text-xs text-muted-foreground">
                          {lead.preferred_type || 'Any'}
                        </TableCell>
                        <TableCell className="px-3 text-xs text-muted-foreground whitespace-nowrap">
                          {lead.assigned_profile?.full_name || 'Unassigned'}
                        </TableCell>
                        <TableCell className="px-4 text-right text-xs text-muted-foreground whitespace-nowrap">
                          {format(new Date(lead.created_at), 'dd MMM, hh:mm a')}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            )}

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border/50 text-xs text-muted-foreground">
                <span>
                  Showing {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, activeRowsCount)} of {activeRowsCount}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-full cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <span className="px-2 font-semibold text-foreground">
                    {safePage} / {totalPages}
                  </span>
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-full cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </motion.div>
      </div>

      <LeadModal
        isOpen={isLeadModalOpen}
        onClose={() => setIsLeadModalOpen(false)}
        onSuccess={() => {
          void loadData();
          window.dispatchEvent(new CustomEvent('crm-brief-updated'));
        }}
      />
    </DashboardShell>
  );
}

export default function TodayPage() {
  return (
    <Suspense
      fallback={
        <DashboardShell title="Today's Work Queue">
          <div className="p-10 text-center text-xs text-muted-foreground">Loading...</div>
        </DashboardShell>
      }
    >
      <TodayWorkspaceContent />
    </Suspense>
  );
}
