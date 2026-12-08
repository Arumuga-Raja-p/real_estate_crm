'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  startOfMonth,
  endOfMonth,
  subMonths,
  format,
} from 'date-fns';
import { crmService } from '@/lib/crm-service';
import { EmployeePerformance, Profile } from '@/lib/types/crm';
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
  Calendar,
} from 'lucide-react';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

type PeriodMode = 'this_month' | 'last_month' | 'all_months' | 'specific_month' | 'custom';

export default function ReportsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<EmployeePerformance[]>([]);

  // Period filter state
  const [periodMode, setPeriodMode] = useState<PeriodMode>('this_month');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() =>
    format(new Date(), 'yyyy-MM')
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Last 12 months options for "Pick Month" dropdown
  const monthOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, idx) => {
      const d = subMonths(now, idx);
      return {
        key: format(d, 'yyyy-MM'),
        label: format(d, 'MMMM yyyy'),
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

    const perfData = await crmService.getEmployeePerformance({
      dateFrom: activeRange.from,
      dateTo: activeRange.to,
    });

    setStats(perfData);
    setLoading(false);
  }, [activeRange.from, activeRange.to]);

  useEffect(() => {
    void Promise.resolve().then(loadReports);
  }, [loadReports]);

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

  return (
    <DashboardShell title="Reports">
      <div className="space-y-5 sm:space-y-6">
        {/* Top Header */}
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Sales Performance Reports
            </h2>
            <Badge className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-0 text-[11px] font-semibold px-2.5">
              {activeRange.label}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Click any employee to open their separate, detailed performance page.
          </p>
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
          </div>
        </div>

        {/* Summary KPI Cards (team totals for the active period) */}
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
                    <Count value={totals.totalClients} format={(n) => `${Math.round(n)}`} duration={0.9} />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">Total Clients</div>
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
                    <Count value={overallConversion} format={(n) => `${n.toFixed(1)}%`} duration={0.9} />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">Overall Conversion</div>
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
                    <Count value={totals.pendingFollowUps} format={(n) => `${Math.round(n)}`} duration={0.9} />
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
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/12 text-destructive shrink-0">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xl font-bold text-foreground leading-none">
                    <Count value={totals.overdueFollowUps} format={(n) => `${Math.round(n)}`} duration={0.9} />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">Overdue Follow-ups</div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Employee-Wise Comparison Table */}
        <Card className="rounded-[22px] overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              Employee-Wise Comparison ({activeRange.label})
            </CardTitle>
            <CardDescription className="text-xs">
              Click any employee row to open their separate, detailed report.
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
                    onClick={() => router.push(`/reports/${s.profile.id}`)}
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
      </div>
    </DashboardShell>
  );
}
