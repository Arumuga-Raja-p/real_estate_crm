'use client';

import React, { useState, useEffect, useCallback, useMemo, use } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  startOfMonth,
  endOfMonth,
  subMonths,
  format,
  isWithinInterval,
} from 'date-fns';
import { crmService } from '@/lib/crm-service';
import {
  Booking,
  EmployeePerformance,
  LEAD_STAGES,
  Lead,
  LeadNote,
  Profile,
} from '@/lib/types/crm';
import { getStageColor } from '@/lib/stage-colors';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { StageBadge } from '@/components/leads/StageBadge';
import { Count } from '@/components/dashboard/Count';
import { EmptyState } from '@/components/common/EmptyState';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { DatePicker } from '@/components/common/DatePicker';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Users,
  TrendingUp,
  CalendarClock,
  ArrowLeft,
  IndianRupee,
  Calendar,
  CheckCircle2,
  UserX,
  ClipboardList,
  ShieldCheck,
} from 'lucide-react';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

type PeriodMode = 'this_month' | 'last_month' | 'all_months' | 'specific_month' | 'custom';

export default function EmployeeReportPage({ params }: { params: Promise<{ employeeId: string }> }) {
  const { employeeId } = use(params);

  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [allLeads, setAllLeads] = useState<Lead[]>([]);
  const [allBookings, setAllBookings] = useState<Booking[]>([]);
  const [nextFollowUps, setNextFollowUps] = useState<Record<string, LeadNote | null>>({});

  const [periodMode, setPeriodMode] = useState<PeriodMode>('this_month');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => format(new Date(), 'yyyy-MM'));
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const monthOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, idx) => {
      const d = subMonths(now, idx);
      return {
        key: format(d, 'yyyy-MM'),
        label: format(d, 'MMMM yyyy'),
        shortLabel: format(d, 'MMM yy'),
        start: startOfMonth(d),
        end: endOfMonth(d),
      };
    });
  }, []);

  const activeRange = useMemo(() => {
    const now = new Date();
    if (periodMode === 'this_month') {
      return { from: startOfMonth(now).toISOString(), to: endOfMonth(now).toISOString(), label: format(now, 'MMMM yyyy') };
    }
    if (periodMode === 'last_month') {
      const prev = subMonths(now, 1);
      return { from: startOfMonth(prev).toISOString(), to: endOfMonth(prev).toISOString(), label: format(prev, 'MMMM yyyy') };
    }
    if (periodMode === 'specific_month') {
      const found = monthOptions.find((m) => m.key === selectedMonthKey) || monthOptions[0];
      return { from: found.start.toISOString(), to: found.end.toISOString(), label: found.label };
    }
    if (periodMode === 'custom') {
      return {
        from: dateFrom ? new Date(dateFrom).toISOString() : undefined,
        to: dateTo ? new Date(dateTo + 'T23:59:59').toISOString() : undefined,
        label: dateFrom || dateTo ? `${dateFrom || 'Start'} → ${dateTo || 'Now'}` : 'Custom Range',
      };
    }
    return { from: undefined, to: undefined, label: 'All Months' };
  }, [periodMode, selectedMonthKey, dateFrom, dateTo, monthOptions]);

  const loadData = useCallback(async () => {
    setLoading(true);
    const user = crmService.getCurrentUser();
    setCurrentUser(user);

    const [profiles, leads, bookings] = await Promise.all([
      crmService.getAllProfiles(),
      crmService.getLeads({ assignedTo: employeeId }),
      crmService.getBookings(),
    ]);

    setProfile(profiles.find((p) => p.id === employeeId) || null);
    setAllLeads(leads);
    setAllBookings(bookings);
    setNextFollowUps(await crmService.getNextFollowUps(leads.map((l) => l.id)));
    setLoading(false);
  }, [employeeId]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  // Leads created within the active period (what the KPI cards & stage breakdown reflect)
  const periodLeads = useMemo(() => {
    return allLeads.filter((l) => {
      if (activeRange.from && new Date(l.created_at) < new Date(activeRange.from)) return false;
      if (activeRange.to && new Date(l.created_at) > new Date(activeRange.to)) return false;
      return true;
    });
  }, [allLeads, activeRange]);

  // This employee's bookings (booked_by them, or on a lead assigned to them), active-period scoped
  const periodBookings = useMemo(() => {
    return allBookings.filter((b) => {
      if (b.status === 'Cancelled') return false;
      const repId = b.booked_by || b.lead?.assigned_to;
      if (repId !== employeeId) return false;
      const dt = new Date(b.booking_date || b.created_at);
      if (activeRange.from && dt < new Date(activeRange.from)) return false;
      if (activeRange.to && dt > new Date(activeRange.to)) return false;
      return true;
    });
  }, [allBookings, employeeId, activeRange]);

  // Every booking this employee has ever closed, regardless of period
  const allEmployeeBookings = useMemo(() => {
    return allBookings
      .filter((b) => (b.booked_by || b.lead?.assigned_to) === employeeId)
      .sort((a, b) => new Date(b.booking_date || b.created_at).getTime() - new Date(a.booking_date || a.created_at).getTime());
  }, [allBookings, employeeId]);

  const monthlySeries = useMemo(() => {
    const last6 = monthOptions.slice(0, 6).reverse();
    return last6.map((m) => {
      const mLeads = allLeads.filter((l) => isWithinInterval(new Date(l.created_at), { start: m.start, end: m.end }));
      const mBookings = allBookings.filter((b) => {
        if (b.status === 'Cancelled') return false;
        const repId = b.booked_by || b.lead?.assigned_to;
        if (repId !== employeeId) return false;
        return isWithinInterval(new Date(b.booking_date || b.created_at), { start: m.start, end: m.end });
      });
      const revenue = mBookings.reduce((sum, b) => sum + (b.booking_amount || 0), 0);
      const converted = mLeads.filter((l) => l.stage === 'Booked').length;
      const convRate = mLeads.length > 0 ? (converted / mLeads.length) * 100 : 0;
      return { ...m, leadsCount: mLeads.length, bookingsCount: mBookings.length, converted, revenue, convRate };
    });
  }, [monthOptions, allLeads, allBookings, employeeId]);

  const performance: EmployeePerformance | null = useMemo(() => {
    if (!profile) return null;
    const converted = periodLeads.filter((l) => l.stage === 'Booked').length;
    let pendingFollowUps = 0;
    let overdueFollowUps = 0;
    for (const note of Object.values(nextFollowUps)) {
      if (!note) continue;
      pendingFollowUps++;
      if (note.follow_up_date && new Date(note.follow_up_date).getTime() < new Date().getTime()) overdueFollowUps++;
    }
    return {
      profile,
      totalClients: periodLeads.length,
      newToday: 0,
      newThisWeek: 0,
      newThisMonth: 0,
      contacted: periodLeads.filter((l) => l.stage === 'Contacted').length,
      interested: periodLeads.filter((l) => l.stage === 'Interested').length,
      converted,
      lost: periodLeads.filter((l) => l.stage === 'Lost').length,
      pendingFollowUps,
      overdueFollowUps,
      conversionRate: periodLeads.length > 0 ? (converted / periodLeads.length) * 100 : 0,
    };
  }, [profile, periodLeads, nextFollowUps]);

  const periodRevenue = periodBookings.reduce((sum, b) => sum + (b.booking_amount || 0), 0);

  // Follow-ups bucketed by due date, across ALL of this employee's assigned leads (not period-scoped —
  // what's due is what's due, regardless of which month the report is looking at)
  const followUpBuckets = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setHours(23, 59, 59, 999);

    const due = allLeads
      .map((lead) => ({ lead, note: nextFollowUps[lead.id] }))
      .filter((x): x is { lead: Lead; note: LeadNote } => !!x.note && !!x.note.follow_up_date);

    return {
      overdue: due.filter((x) => new Date(x.note.follow_up_date!).getTime() < todayStart.getTime()),
      today: due.filter(
        (x) =>
          new Date(x.note.follow_up_date!).getTime() >= todayStart.getTime() &&
          new Date(x.note.follow_up_date!).getTime() <= todayEnd.getTime()
      ),
      upcoming: due.filter((x) => new Date(x.note.follow_up_date!).getTime() > todayEnd.getTime()),
    };
  }, [allLeads, nextFollowUps]);

  if (loading) {
    return (
      <DashboardShell title="Reports">
        <div className="space-y-4 animate-pulse">
          <div className="h-12 w-full rounded-2xl bg-muted/60" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-[20px] bg-card shadow-card" />
            ))}
          </div>
          <div className="h-64 rounded-[22px] bg-card shadow-card" />
        </div>
      </DashboardShell>
    );
  }

  if (currentUser?.role !== 'admin') {
    return (
      <DashboardShell title="Reports">
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            Only administrators can view sales performance reports.
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  if (!profile || !performance) {
    return (
      <DashboardShell title="Reports">
        <EmptyState icon={UserX} title="Employee not found" description="This profile may have been removed." />
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="Reports">
      <div className="space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex items-center gap-3">
            <Link
              href="/reports"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted transition"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Avatar className="h-11 w-11 border border-border shrink-0">
              <AvatarFallback className="text-sm font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                {profile.full_name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
                  {profile.full_name}
                </h2>
                <Badge variant="secondary" className="text-[10px] font-semibold">
                  {profile.role === 'admin' ? 'Admin' : 'Sales Rep'}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground truncate">{profile.email}</p>
            </div>
          </div>
        </div>

        {/* Period Filter Bar */}
        <div className="rounded-2xl bg-card shadow-card ring-1 ring-black/[0.03] dark:ring-white/[0.06] p-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'this_month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'all_months', label: 'All Months' },
                { id: 'specific_month', label: 'Pick Month' },
                { id: 'custom', label: 'Custom Range' },
              ] as { id: PeriodMode; label: string }[]
            ).map((tab) => {
              const active = periodMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPeriodMode(tab.id)}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="employeeReportPeriodPill"
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {periodMode === 'specific_month' && (
              <Select value={selectedMonthKey} onValueChange={(v) => v && setSelectedMonthKey(v)}>
                <SelectTrigger className="w-44 h-8 rounded-full text-xs bg-muted/60 border-0">
                  <Calendar className="h-3.5 w-3.5 text-emerald-500 mr-1.5" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {monthOptions.map((m) => (
                    <SelectItem key={m.key} value={m.key}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {periodMode === 'custom' && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <Label className="text-xs text-muted-foreground whitespace-nowrap">Range:</Label>
                <DatePicker value={dateFrom} onChange={setDateFrom} placeholder="From" aria-label="From date" />
                <span className="text-xs text-muted-foreground">to</span>
                <DatePicker value={dateTo} onChange={setDateTo} placeholder="To" aria-label="To date" />
              </div>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="rounded-[20px]">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-info/12 text-info shrink-0">
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-bold text-foreground leading-none">
                  <Count value={performance.totalClients} format={(n) => `${Math.round(n)}`} duration={0.9} />
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">Leads in {activeRange.label}</div>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-[20px]">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/12 text-success shrink-0">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-bold text-foreground leading-none">
                  <Count value={performance.conversionRate} format={(n) => `${n.toFixed(1)}%`} duration={0.9} />
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">Conversion Rate</div>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-[20px]">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/15 text-success shrink-0">
                <IndianRupee className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-bold text-foreground leading-none">
                  <Count value={periodRevenue} format={(n) => `₹${Math.round(n).toLocaleString('en-IN')}`} duration={0.9} />
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  Revenue ({periodBookings.length} booked)
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-[20px]">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-warning/15 text-warning shrink-0">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-bold text-foreground leading-none">
                  {followUpBuckets.overdue.length > 0 ? (
                    <span className="text-destructive">{followUpBuckets.overdue.length} overdue</span>
                  ) : (
                    <Count value={performance.pendingFollowUps} format={(n) => `${Math.round(n)}`} duration={0.9} />
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  {followUpBuckets.overdue.length > 0 ? `of ${performance.pendingFollowUps} pending` : 'Pending Follow-ups'}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Pipeline Stage Breakdown */}
          <Card className="rounded-[22px]">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Pipeline Stage Breakdown</CardTitle>
              <CardDescription className="text-xs">
                {performance.totalClients} leads handled in {activeRange.label}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-2">
              {LEAD_STAGES.map((stage) => {
                const count = periodLeads.filter((l) => l.stage === stage).length;
                const pct = periodLeads.length > 0 ? (count / periodLeads.length) * 100 : 0;
                return (
                  <div key={stage} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{stage}</span>
                      <span className="text-muted-foreground">
                        {count} ({pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.6, ease: EXPO }}
                        className={`h-full rounded-full ${getStageColor(stage).dot}`}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Monthly History */}
          <Card className="rounded-[22px]">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Monthly History</CardTitle>
              <CardDescription className="text-xs">
                Last 6 months — leads, bookings, revenue &amp; conversion rate.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-1">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Month</TableHead>
                    <TableHead className="text-xs text-right">Leads</TableHead>
                    <TableHead className="text-xs text-right">Booked</TableHead>
                    <TableHead className="text-xs text-right">Revenue</TableHead>
                    <TableHead className="text-xs text-right">Conv %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlySeries
                    .slice()
                    .reverse()
                    .map((m) => (
                      <TableRow
                        key={m.key}
                        onClick={() => {
                          setPeriodMode('specific_month');
                          setSelectedMonthKey(m.key);
                        }}
                        className="cursor-pointer hover:bg-accent/60 transition-colors"
                      >
                        <TableCell className="text-xs font-medium">{m.label}</TableCell>
                        <TableCell className="text-xs text-right">{m.leadsCount}</TableCell>
                        <TableCell className="text-xs text-right font-semibold text-emerald-600 dark:text-emerald-400">
                          {m.bookingsCount}
                        </TableCell>
                        <TableCell className="text-xs text-right">
                          ₹{Math.round(m.revenue).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell className="text-xs text-right">{m.convRate.toFixed(1)}%</TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Follow-ups due — current, across all of this employee's leads */}
        <Card className="rounded-[22px]">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-amber-600" />
                Follow-ups Due
              </CardTitle>
              <CardDescription className="text-xs">
                Every pending follow-up on {profile.full_name.split(' ')[0]}&apos;s leads, regardless of period.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
              {followUpBuckets.overdue.length + followUpBuckets.today.length + followUpBuckets.upcoming.length} Pending
            </Badge>
          </CardHeader>
          <CardContent className="p-0">
            {followUpBuckets.overdue.length + followUpBuckets.today.length + followUpBuckets.upcoming.length === 0 ? (
              <p className="p-6 text-xs text-muted-foreground italic text-center">No upcoming follow-ups.</p>
            ) : (
              <div className="divide-y divide-border/60">
                {(
                  [
                    { key: 'overdue', label: 'Overdue', items: followUpBuckets.overdue, dueClass: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800' },
                    { key: 'today', label: 'Today', items: followUpBuckets.today, dueClass: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800' },
                    { key: 'upcoming', label: 'Upcoming', items: followUpBuckets.upcoming, dueClass: 'text-muted-foreground bg-muted border-border' },
                  ] as const
                )
                  .filter((bucket) => bucket.items.length > 0)
                  .map((bucket) => (
                    <div key={bucket.key}>
                      <div className="px-4 pt-3 pb-1.5 text-[11px] font-bold text-muted-foreground flex items-center gap-2">
                        {bucket.label}
                        <Badge variant="outline" className="text-[10px] font-semibold">
                          {bucket.items.length}
                        </Badge>
                      </div>
                      {bucket.items.map(({ lead, note }) => (
                        <div key={note.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/30 transition-colors">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <Link href={`/leads/${lead.id}`} className="font-bold text-xs text-foreground hover:text-primary transition">
                                {lead.first_name} {lead.last_name}
                              </Link>
                              <StageBadge stage={lead.stage} />
                            </div>
                            <p className="text-xs text-muted-foreground line-clamp-1">{note.note}</p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className={`text-[11px] font-medium px-2 py-0.5 rounded border ${bucket.dueClass}`}>
                              Due: {note.follow_up_date ? new Date(note.follow_up_date).toLocaleDateString() : '—'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Assigned Leads */}
        <Card className="rounded-[22px] overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Assigned Leads</CardTitle>
            <CardDescription className="text-xs">
              All {allLeads.length} leads currently assigned to {profile.full_name.split(' ')[0]}.
            </CardDescription>
          </CardHeader>
          {allLeads.length === 0 ? (
            <EmptyState icon={Users} title="No leads assigned" />
          ) : (
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="font-semibold text-foreground px-3">Lead</TableHead>
                  <TableHead className="font-semibold text-foreground px-2">Stage</TableHead>
                  <TableHead className="font-semibold text-foreground px-2">Source</TableHead>
                  <TableHead className="font-semibold text-foreground text-right px-2">Budget</TableHead>
                  <TableHead className="font-semibold text-foreground px-2">Next Follow-up</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allLeads.map((lead) => {
                  const note = nextFollowUps[lead.id];
                  return (
                    <TableRow key={lead.id} className="hover:bg-accent/60 transition-colors">
                      <TableCell className="px-3">
                        <Link href={`/leads/${lead.id}`} className="font-semibold text-xs text-foreground hover:text-primary transition">
                          {lead.first_name} {lead.last_name}
                        </Link>
                        <p className="text-[11px] text-muted-foreground">{lead.phone}</p>
                      </TableCell>
                      <TableCell className="px-2">
                        <StageBadge stage={lead.stage} />
                      </TableCell>
                      <TableCell className="px-2 text-xs text-muted-foreground">{lead.source}</TableCell>
                      <TableCell className="px-2 text-right text-xs text-foreground">
                        ₹{lead.budget_min.toLocaleString('en-IN')} – ₹{lead.budget_max.toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell className="px-2 text-xs">
                        {note?.follow_up_date ? (
                          <span className="text-foreground">{new Date(note.follow_up_date).toLocaleDateString()}</span>
                        ) : (
                          <span className="text-muted-foreground">None scheduled</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>

        {/* Bookings Made */}
        <Card className="rounded-[22px] overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Bookings Made
            </CardTitle>
            <CardDescription className="text-xs">
              Every unit {profile.full_name.split(' ')[0]} has closed, all-time.
            </CardDescription>
          </CardHeader>
          {allEmployeeBookings.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="No bookings yet" />
          ) : (
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="font-semibold text-foreground px-3">Customer</TableHead>
                  <TableHead className="font-semibold text-foreground px-2">Unit</TableHead>
                  <TableHead className="font-semibold text-foreground text-right px-2">Price</TableHead>
                  <TableHead className="font-semibold text-foreground text-right px-2">Token Paid</TableHead>
                  <TableHead className="font-semibold text-foreground px-2">Status</TableHead>
                  <TableHead className="font-semibold text-foreground px-2">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allEmployeeBookings.map((b) => (
                  <TableRow key={b.id} className={`hover:bg-accent/60 transition-colors ${b.status === 'Cancelled' ? 'opacity-60' : ''}`}>
                    <TableCell className="px-3">
                      {b.lead ? (
                        <Link href={`/leads/${b.lead.id}`} className="font-semibold text-xs text-foreground hover:text-primary transition">
                          {b.lead.first_name} {b.lead.last_name}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="px-2 text-xs text-foreground">
                      {b.unit?.unit_number} ({b.unit?.type})
                    </TableCell>
                    <TableCell className="px-2 text-right text-xs text-foreground">
                      ₹{(b.unit?.price || 0).toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="px-2 text-right text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      ₹{b.booking_amount.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="px-2">
                      <Badge variant={b.status === 'Cancelled' ? 'destructive' : 'success'} className="text-[10px] font-semibold">
                        {b.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-2 text-xs text-muted-foreground">
                      {new Date(b.booking_date || b.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </DashboardShell>
  );
}
