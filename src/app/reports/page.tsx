'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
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
import { Card, CardContent } from '@/components/ui/card';
import { DatePicker } from '@/components/common/DatePicker';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ChevronRight, Users, TrendingUp, CalendarClock, AlertTriangle } from 'lucide-react';
import Link from 'next/link';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export default function ReportsPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<EmployeePerformance[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    const user = crmService.getCurrentUser();
    setCurrentUser(user);
    const data = await crmService.getEmployeePerformance({
      dateFrom: dateFrom ? new Date(dateFrom).toISOString() : undefined,
      dateTo: dateTo ? new Date(dateTo + 'T23:59:59').toISOString() : undefined,
    });
    setStats(data);
    setLoading(false);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  if (loading) {
    return (
      <DashboardShell>
        <div className="p-12 text-center text-xs text-muted-foreground">Loading performance report...</div>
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
  const overallConversion = totals.totalClients > 0 ? (totals.converted / totals.totalClients) * 100 : 0;

  return (
    <DashboardShell title="Reports">
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Sales Performance
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Employee-wise client load, conversion, and follow-up discipline.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <Label className="text-xs text-muted-foreground whitespace-nowrap">Range:</Label>
            <DatePicker value={dateFrom} onChange={setDateFrom} placeholder="From" aria-label="From date" />
            <span className="text-xs text-muted-foreground">to</span>
            <DatePicker value={dateTo} onChange={setDateTo} placeholder="To" aria-label="To date" />
          </div>
        </div>

        {/* Summary Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.02 }}
            whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
          >
          <Card className="shadow-2xs rounded-[20px]">
            <CardContent className="p-3.5 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 shrink-0">
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-foreground leading-none">
                  <Count value={totals.totalClients} format={(n) => `${Math.round(n)}`} duration={1} delay={0.15} />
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
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shrink-0">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-foreground leading-none">
                  <Count value={overallConversion} format={(n) => `${n.toFixed(1)}%`} duration={1} delay={0.2} />
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Overall Conversion</div>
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
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 shrink-0">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-foreground leading-none">
                  <Count value={totals.pendingFollowUps} format={(n) => `${Math.round(n)}`} duration={1} delay={0.25} />
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Pending Follow-ups</div>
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
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 shrink-0">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-foreground leading-none">
                  <Count value={totals.overdueFollowUps} format={(n) => `${Math.round(n)}`} duration={1} delay={0.3} />
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Overdue Follow-ups</div>
              </div>
            </CardContent>
          </Card>
          </motion.div>
        </div>

        {/* Comparison Table */}
        <div className="rounded-lg border border-border bg-card shadow-2xs">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="font-semibold text-foreground px-2.5">Employee</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5">Total</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5">Contacted</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5">Interested</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5">Converted</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5">Lost</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5">Pending</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5">Overdue</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5">Conv. %</TableHead>
                <TableHead className="font-semibold text-foreground text-right px-1.5 w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center text-xs text-muted-foreground py-8">
                    No employee activity in this range.
                  </TableCell>
                </TableRow>
              ) : (
                stats.map((s) => (
                  <TableRow key={s.profile.id} className="hover:bg-muted/60 transition-colors">
                    <TableCell className="px-2.5">
                      <div className="flex items-center gap-2">
                        <Avatar className="h-6 w-6 border border-border shrink-0">
                          <AvatarFallback className="text-[10px] font-bold bg-muted text-foreground">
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
                    <TableCell className="text-right text-xs font-semibold text-foreground px-1.5">{s.totalClients}</TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground px-1.5">{s.contacted}</TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground px-1.5">{s.interested}</TableCell>
                    <TableCell className="text-right text-xs font-semibold text-emerald-700 dark:text-emerald-300 px-1.5">{s.converted}</TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground px-1.5">{s.lost}</TableCell>
                    <TableCell className="text-right text-xs text-amber-700 dark:text-amber-300 font-medium px-1.5">{s.pendingFollowUps}</TableCell>
                    <TableCell className="text-right text-xs font-medium px-1.5">
                      {s.overdueFollowUps > 0 ? (
                        <span className="text-red-600 dark:text-red-400">{s.overdueFollowUps}</span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right px-1.5">
                      <Badge
                        variant="outline"
                        className="text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900"
                      >
                        {s.conversionRate.toFixed(1)}%
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right px-1.5">
                      <Link href={`/leads?assignedTo=${s.profile.id}`}>
                        <span className="inline-flex items-center justify-center h-6 w-6 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition">
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </DashboardShell>
  );
}
