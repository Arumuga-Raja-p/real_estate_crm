'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
  Profile,
} from '@/lib/types/crm';
import { getStageColor } from '@/lib/stage-colors';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Count } from '@/components/dashboard/Count';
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
import { Button } from '@/components/ui/button';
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
  ChevronRight,
  Users,
  TrendingUp,
  CalendarClock,
  AlertTriangle,
  ArrowLeft,
  IndianRupee,
  Calendar,
  BarChart3,
  UserCheck,
  ExternalLink,
} from 'lucide-react';
import Link from 'next/link';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

type PeriodMode = 'this_month' | 'last_month' | 'all_months' | 'specific_month' | 'custom';

export default function ReportsPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<EmployeePerformance[]>([]);
  const [allLeads, setAllLeads] = useState<Lead[]>([]);
  const [allBookings, setAllBookings] = useState<Booking[]>([]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);

  // Period filter state
  const [periodMode, setPeriodMode] = useState<PeriodMode>('this_month');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() =>
    format(new Date(), 'yyyy-MM')
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Employee drill-down state ('all' or profile.id)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');

  // Last 12 months options for "Pick Month" dropdown & monthly trend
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

  // Compute active date range from periodMode
  const activeRange = useMemo(() => {
    const now = new Date();
    if (periodMode === 'this_month') {
      return {
        from: startOfMonth(now).toISOString(),
        to: endOfMonth(now).toISOString(),
        label: format(now, 'MMMM yyyy'),
      };
    }
    if (periodMode === 'last_month') {
      const prev = subMonths(now, 1);
      return {
        from: startOfMonth(prev).toISOString(),
        to: endOfMonth(prev).toISOString(),
        label: format(prev, 'MMMM yyyy'),
      };
    }
    if (periodMode === 'specific_month') {
      const found = monthOptions.find((m) => m.key === selectedMonthKey) || monthOptions[0];
      return {
        from: found.start.toISOString(),
        to: found.end.toISOString(),
        label: found.label,
      };
    }
    if (periodMode === 'custom') {
      return {
        from: dateFrom ? new Date(dateFrom).toISOString() : undefined,
        to: dateTo ? new Date(dateTo + 'T23:59:59').toISOString() : undefined,
        label:
          dateFrom || dateTo
            ? `${dateFrom || 'Start'} → ${dateTo || 'Now'}`
            : 'Custom Range',
      };
    }
    return { from: undefined, to: undefined, label: 'All Months' };
  }, [periodMode, selectedMonthKey, dateFrom, dateTo, monthOptions]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    const user = crmService.getCurrentUser();
    setCurrentUser(user);

    const [perfData, leadsData, bookingsData, profilesData] = await Promise.all([
      crmService.getEmployeePerformance({
        dateFrom: activeRange.from,
        dateTo: activeRange.to,
      }),
      crmService.getLeads(),
      crmService.getBookings(),
      crmService.getAllProfiles(),
    ]);

    setStats(perfData);
    setAllLeads(leadsData);
    setAllBookings(bookingsData);
    setAllProfiles(profilesData.filter((p) => p.role === 'sales_rep' || perfData.some((s) => s.profile.id === p.id)));
    setLoading(false);
  }, [activeRange.from, activeRange.to]);

  useEffect(() => {
    void Promise.resolve().then(loadReports);
  }, [loadReports]);

  // Filter leads & bookings for active period & selected employee
  const scopedLeads = useMemo(() => {
    return allLeads.filter((l) => {
      if (selectedEmployeeId !== 'all' && l.assigned_to !== selectedEmployeeId) return false;
      if (activeRange.from && new Date(l.created_at) < new Date(activeRange.from)) return false;
      if (activeRange.to && new Date(l.created_at) > new Date(activeRange.to)) return false;
      return true;
    });
  }, [allLeads, selectedEmployeeId, activeRange]);

  const scopedBookings = useMemo(() => {
    return allBookings.filter((b) => {
      if (b.status === 'Cancelled') return false;
      const repId = b.booked_by || b.lead?.assigned_to;
      if (selectedEmployeeId !== 'all' && repId !== selectedEmployeeId) return false;
      const dt = new Date(b.booking_date || b.created_at);
      if (activeRange.from && dt < new Date(activeRange.from)) return false;
      if (activeRange.to && dt > new Date(activeRange.to)) return false;
      return true;
    });
  }, [allBookings, selectedEmployeeId, activeRange]);

  // Monthly breakdown (Last 6 months) — respects selectedEmployeeId so you can track EVERY month for team or individual employee
  const monthlySeries = useMemo(() => {
    const last6 = monthOptions.slice(0, 6).reverse();
    return last6.map((m) => {
      const mLeads = allLeads.filter((l) => {
        if (selectedEmployeeId !== 'all' && l.assigned_to !== selectedEmployeeId) return false;
        return isWithinInterval(new Date(l.created_at), { start: m.start, end: m.end });
      });
      const mBookings = allBookings.filter((b) => {
        if (b.status === 'Cancelled') return false;
        const repId = b.booked_by || b.lead?.assigned_to;
        if (selectedEmployeeId !== 'all' && repId !== selectedEmployeeId) return false;
        return isWithinInterval(new Date(b.booking_date || b.created_at), {
          start: m.start,
          end: m.end,
        });
      });
      const revenue = mBookings.reduce((sum, b) => sum + (b.booking_amount || 0), 0);
      const converted = mLeads.filter((l) => l.stage === 'Booked').length;
      const convRate = mLeads.length > 0 ? (converted / mLeads.length) * 100 : 0;

      return {
        ...m,
        leadsCount: mLeads.length,
        bookingsCount: mBookings.length,
        converted,
        revenue,
        convRate,
      };
    });
  }, [monthOptions, allLeads, allBookings, selectedEmployeeId]);

  const maxMonthlyCount = useMemo(
    () => Math.max(...monthlySeries.map((m) => Math.max(m.leadsCount, m.bookingsCount)), 1),
    [monthlySeries]
  );

  // This Month vs Last Month comparison
  const thisMonthStats = monthlySeries[monthlySeries.length - 1];
  const lastMonthStats = monthlySeries[monthlySeries.length - 2];
  const momLeadDelta =
    lastMonthStats && lastMonthStats.leadsCount > 0
      ? (((thisMonthStats?.leadsCount || 0) - lastMonthStats.leadsCount) /
          lastMonthStats.leadsCount) *
        100
      : null;

  const selectedEmployeeStat = useMemo(
    () => stats.find((s) => s.profile.id === selectedEmployeeId) || null,
    [stats, selectedEmployeeId]
  );

  const selectedEmployeeProfile = useMemo(
    () =>
      selectedEmployeeStat?.profile ||
      allProfiles.find((p) => p.id === selectedEmployeeId) ||
      null,
    [selectedEmployeeStat, allProfiles, selectedEmployeeId]
  );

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

  const totals = stats.reduce(
    (acc, s) => ({
      totalClients: acc.totalClients + s.totalClients,
      converted: acc.converted + s.converted,
      pendingFollowUps: acc.pendingFollowUps + s.pendingFollowUps,
      overdueFollowUps: acc.overdueFollowUps + s.overdueFollowUps,
    }),
    { totalClients: 0, converted: 0, pendingFollowUps: 0, overdueFollowUps: 0 }
  );
  const overallConversion =
    totals.totalClients > 0 ? (totals.converted / totals.totalClients) * 100 : 0;

  const employeeRevenue = scopedBookings.reduce((sum, b) => sum + (b.booking_amount || 0), 0);

  return (
    <DashboardShell title="Reports">
      <div className="space-y-5 sm:space-y-6">
        {/* Top Header + Employee Switcher */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                {selectedEmployeeProfile
                  ? `${selectedEmployeeProfile.full_name} — Individual Report`
                  : 'Sales Performance & Monthly Tracker'}
              </h2>
              <Badge className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-0 text-[11px] font-semibold px-2.5">
                {activeRange.label}
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {selectedEmployeeProfile
                ? 'Separate employee breakdown across leads, pipeline stages, bookings, and monthly trends.'
                : 'Track every employee separately and compare Last Month, This Month, and Every Month.'}
            </p>
          </div>

          {/* Employee Selector */}
          <div className="flex items-center gap-2 flex-wrap">
            {selectedEmployeeId !== 'all' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedEmployeeId('all')}
                className="rounded-full h-9 px-3.5 text-xs gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All Employees
              </Button>
            )}
            <Select value={selectedEmployeeId} onValueChange={(v) => setSelectedEmployeeId(v || 'all')}>
              <SelectTrigger className="w-56 h-9 rounded-full bg-card shadow-card border-0 ring-1 ring-black/[0.05] dark:ring-white/[0.08] text-xs font-medium">
                <div className="flex items-center gap-2 truncate">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <SelectValue placeholder="Filter by employee" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Employees (Team)</SelectItem>
                {allProfiles.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.full_name} ({p.role === 'admin' ? 'Admin' : 'Sales Rep'})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Period Filter Bar: This Month / Last Month / Every Month / Pick Month / Custom */}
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
                      layoutId="reportPeriodPill"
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

            {momLeadDelta !== null && (
              <Badge
                variant="secondary"
                className={`rounded-full text-[11px] font-semibold px-2.5 py-1 ${
                  momLeadDelta >= 0
                    ? 'bg-success/12 text-success'
                    : 'bg-warning/15 text-warning'
                }`}
              >
                This vs Last Month: {momLeadDelta >= 0 ? '+' : ''}
                {momLeadDelta.toFixed(0)}% leads
              </Badge>
            )}
          </div>
        </div>

        {/* Summary KPI Cards (adapts to Team vs Individual Employee) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EXPO, delay: 0.02 }}
            whileHover={{ y: -3, transition: { duration: 0.3, ease: EXPO } }}
          >
            <Card className="rounded-[20px]">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-info/12 text-info shrink-0">
                  <Users className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xl font-bold text-foreground leading-none">
                    <Count
                      value={selectedEmployeeStat ? selectedEmployeeStat.totalClients : totals.totalClients}
                      format={(n) => `${Math.round(n)}`}
                      duration={0.9}
                    />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">
                    {selectedEmployeeProfile ? 'Assigned Leads' : 'Total Clients'}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EXPO, delay: 0.08 }}
            whileHover={{ y: -3, transition: { duration: 0.3, ease: EXPO } }}
          >
            <Card className="rounded-[20px]">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/12 text-success shrink-0">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xl font-bold text-foreground leading-none">
                    <Count
                      value={selectedEmployeeStat ? selectedEmployeeStat.conversionRate : overallConversion}
                      format={(n) => `${n.toFixed(1)}%`}
                      duration={0.9}
                    />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">
                    {selectedEmployeeProfile ? 'Employee Conversion' : 'Overall Conversion'}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EXPO, delay: 0.14 }}
            whileHover={{ y: -3, transition: { duration: 0.3, ease: EXPO } }}
          >
            <Card className="rounded-[20px]">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-warning/15 text-warning shrink-0">
                  <CalendarClock className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xl font-bold text-foreground leading-none">
                    <Count
                      value={selectedEmployeeStat ? selectedEmployeeStat.pendingFollowUps : totals.pendingFollowUps}
                      format={(n) => `${Math.round(n)}`}
                      duration={0.9}
                    />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">Pending Follow-ups</div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EXPO, delay: 0.2 }}
            whileHover={{ y: -3, transition: { duration: 0.3, ease: EXPO } }}
          >
            <Card className="rounded-[20px]">
              <CardContent className="p-4 flex items-center gap-3">
                {selectedEmployeeProfile ? (
                  <>
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/15 text-success shrink-0">
                      <IndianRupee className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xl font-bold text-foreground leading-none">
                        <Count
                          value={employeeRevenue}
                          format={(n) => `₹${Math.round(n).toLocaleString('en-IN')}`}
                          duration={0.9}
                        />
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-1">
                        Booked Revenue ({scopedBookings.length} units)
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/12 text-destructive shrink-0">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xl font-bold text-foreground leading-none">
                        <Count value={totals.overdueFollowUps} format={(n) => `${Math.round(n)}`} duration={0.9} />
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-1">Overdue Follow-ups</div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Monthly Trend Tracker (Every Month over last 6 months — click any bar to inspect that month) */}
        <Card className="rounded-[22px]">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                Every Month Performance Tracker
                {selectedEmployeeProfile && (
                  <span className="text-xs font-normal text-emerald-600 dark:text-emerald-400">
                    ({selectedEmployeeProfile.full_name})
                  </span>
                )}
              </CardTitle>
              <CardDescription className="text-xs">
                Click any month column to filter the report to that exact month.
              </CardDescription>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-muted-foreground/30" /> Leads
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Booked
              </span>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-44 pt-4">
              {monthlySeries.map((m, idx) => {
                const leadH = Math.max((m.leadsCount / maxMonthlyCount) * 100, 6);
                const bookH = Math.max((m.bookingsCount / maxMonthlyCount) * 100, m.bookingsCount > 0 ? 8 : 2);
                const isActiveMonth =
                  (periodMode === 'specific_month' && selectedMonthKey === m.key) ||
                  (periodMode === 'this_month' && idx === monthlySeries.length - 1) ||
                  (periodMode === 'last_month' && idx === monthlySeries.length - 2);

                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      setPeriodMode('specific_month');
                      setSelectedMonthKey(m.key);
                    }}
                    className={`group flex flex-col items-center h-full justify-end rounded-2xl p-2 transition-colors cursor-pointer ${
                      isActiveMonth ? 'bg-emerald-500/10 ring-1 ring-emerald-500/30' : 'hover:bg-muted/60'
                    }`}
                  >
                    <div className="flex items-end gap-1.5 w-full justify-center flex-1 pb-2">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${leadH}%` }}
                        transition={{ duration: 0.6, delay: idx * 0.05, ease: EXPO }}
                        className="w-3 sm:w-4 rounded-t-md bg-muted-foreground/25 group-hover:bg-muted-foreground/40 relative"
                        title={`${m.label}: ${m.leadsCount} leads`}
                      />
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${bookH}%` }}
                        transition={{ duration: 0.6, delay: idx * 0.05 + 0.08, ease: EXPO }}
                        className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-xs"
                        title={`${m.label}: ${m.bookingsCount} booked`}
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-[11px] font-semibold text-foreground">{m.shortLabel}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {m.leadsCount}L · <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{m.bookingsCount}B</span>
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Conditional View: Team Comparison Table OR Separate Individual Employee Report */}
        <AnimatePresence mode="wait">
          {selectedEmployeeProfile ? (
            <motion.div
              key={selectedEmployeeProfile.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3, ease: EXPO }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-4"
            >
              {/* Employee Stage Breakdown */}
              <Card className="rounded-[22px]">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="text-sm font-semibold">Pipeline Stage Breakdown</CardTitle>
                    <CardDescription className="text-xs">
                      {scopedLeads.length} leads handled in {activeRange.label}
                    </CardDescription>
                  </div>
                  <Link
                    href={`/leads?assignedTo=${selectedEmployeeProfile.id}`}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                  >
                    Open Leads <ExternalLink className="h-3 w-3" />
                  </Link>
                </CardHeader>
                <CardContent className="space-y-3 pt-2">
                  {LEAD_STAGES.map((stage) => {
                    const count = scopedLeads.filter((l) => l.stage === stage).length;
                    const pct = scopedLeads.length > 0 ? (count / scopedLeads.length) * 100 : 0;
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

              {/* Employee Month-by-Month Table */}
              <Card className="rounded-[22px]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">
                    Monthly History — {selectedEmployeeProfile.full_name}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Last 6 months leads, bookings, revenue & conversion rate.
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
                            <TableCell className="text-xs text-right">
                              {m.convRate.toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </motion.div>
          ) : (
            <motion.div
              key="team-table"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3, ease: EXPO }}
            >
              <Card className="rounded-[22px] overflow-hidden">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">
                    Employee-Wise Comparison ({activeRange.label})
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Click any employee row to open their separate individual report.
                  </CardDescription>
                </CardHeader>
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="font-semibold text-foreground px-3">Employee</TableHead>
                      <TableHead className="font-semibold text-foreground text-right px-2">Total</TableHead>
                      <TableHead className="font-semibold text-foreground text-right px-2">Contacted</TableHead>
                      <TableHead className="font-semibold text-foreground text-right px-2">Interested</TableHead>
                      <TableHead className="font-semibold text-foreground text-right px-2">Converted</TableHead>
                      <TableHead className="font-semibold text-foreground text-right px-2">Lost</TableHead>
                      <TableHead className="font-semibold text-foreground text-right px-2">Pending</TableHead>
                      <TableHead className="font-semibold text-foreground text-right px-2">Overdue</TableHead>
                      <TableHead className="font-semibold text-foreground text-right px-2">Conv. %</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="text-center text-xs text-muted-foreground py-8">
                          No employee activity in {activeRange.label}.
                        </TableCell>
                      </TableRow>
                    ) : (
                      stats.map((s) => (
                        <TableRow
                          key={s.profile.id}
                          onClick={() => setSelectedEmployeeId(s.profile.id)}
                          className="hover:bg-accent/60 transition-colors cursor-pointer"
                        >
                          <TableCell className="px-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar className="h-7 w-7 shrink-0">
                                <AvatarFallback className="text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  {s.profile.full_name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-foreground truncate">{s.profile.full_name}</p>
                                <p className="text-[10px] text-muted-foreground truncate">
                                  {s.profile.role === 'admin' ? 'Admin' : 'Sales Rep'}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold text-foreground px-2">{s.totalClients}</TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground px-2">{s.contacted}</TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground px-2">{s.interested}</TableCell>
                          <TableCell className="text-right text-xs font-semibold text-emerald-700 dark:text-emerald-300 px-2">{s.converted}</TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground px-2">{s.lost}</TableCell>
                          <TableCell className="text-right text-xs text-warning font-medium px-2">{s.pendingFollowUps}</TableCell>
                          <TableCell className="text-right text-xs font-medium px-2">
                            {s.overdueFollowUps > 0 ? (
                              <span className="text-destructive">{s.overdueFollowUps}</span>
                            ) : (
                              <span className="text-muted-foreground">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right px-2">
                            <Badge variant="success" className="text-[10px] font-semibold">
                              {s.conversionRate.toFixed(1)}%
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right px-2">
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition">
                              <ChevronRight className="h-3.5 w-3.5" />
                            </span>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </DashboardShell>
  );
}
