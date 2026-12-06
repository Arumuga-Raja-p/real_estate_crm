'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { startOfWeek, endOfWeek, subWeeks, format, isWithinInterval } from 'date-fns';
import { DashboardMetrics, LEAD_STAGES, LeadStage } from '@/lib/types/crm';
import { crmService } from '@/lib/crm-service';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { BookingModal } from '@/components/bookings/BookingModal';
import { LeadModal } from '@/components/leads/LeadModal';
import { ConcurrencyTestModal } from '@/components/properties/ConcurrencyTestModal';
import { StageBadge } from '@/components/leads/StageBadge';
import { Count } from '@/components/dashboard/Count';
import { LeadThroughputChart, ThroughputPoint } from '@/components/dashboard/LeadThroughputChart';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Users,
  Building2,
  Calendar,
  DollarSign,
  Clock,
  Plus,
  ArrowUpRight,
  Zap,
  Sparkles,
  TrendingUp,
  ChevronRight,
} from 'lucide-react';
import Link from 'next/link';

const STAGE_CONFIG: Record<
  LeadStage,
  { stroke: string; bg: string; text: string; label: string }
> = {
  New: { stroke: '#3b82f6', bg: 'bg-blue-500', text: 'text-blue-500', label: 'New' },
  Contacted: { stroke: '#6366f1', bg: 'bg-indigo-500', text: 'text-indigo-500', label: 'Contacted' },
  'Site Visit': { stroke: '#8b5cf6', bg: 'bg-purple-500', text: 'text-purple-500', label: 'Site Visit' },
  Interested: { stroke: '#f59e0b', bg: 'bg-amber-500', text: 'text-amber-500', label: 'Interested' },
  Negotiation: { stroke: '#f97316', bg: 'bg-orange-500', text: 'text-orange-500', label: 'Negotiation' },
  Booked: { stroke: '#10b981', bg: 'bg-emerald-500', text: 'text-emerald-500', label: 'Booked' },
  Lost: { stroke: '#94a3b8', bg: 'bg-slate-400', text: 'text-slate-400', label: 'Lost' },
};

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export default function DashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [isConcurrencyModalOpen, setIsConcurrencyModalOpen] = useState(false);
  const [selectedPipelineStage, setSelectedPipelineStage] = useState<LeadStage>('New');
  const [throughput, setThroughput] = useState<ThroughputPoint[]>([]);

  const loadDashboard = useCallback(async () => {
    const [data, leads, bookings] = await Promise.all([
      crmService.getDashboardMetrics(),
      crmService.getLeads(),
      crmService.getBookings(),
    ]);
    setMetrics(data);

    const weeks: ThroughputPoint[] = [];
    for (let i = 7; i >= 0; i--) {
      const weekStart = startOfWeek(subWeeks(new Date(), i), { weekStartsOn: 1 });
      const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
      const opened = leads.filter((l) =>
        isWithinInterval(new Date(l.created_at), { start: weekStart, end: weekEnd })
      ).length;
      const completed = bookings.filter((b) =>
        isWithinInterval(new Date(b.booking_date || b.created_at), { start: weekStart, end: weekEnd })
      ).length;
      weeks.push({ label: format(weekStart, 'MMM d'), opened, completed });
    }
    setThroughput(weeks);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadDashboard);

    const handleUserChange = () => loadDashboard();
    window.addEventListener('crm-user-changed', handleUserChange);
    window.addEventListener('crm-data-reset', handleUserChange);
    return () => {
      window.removeEventListener('crm-user-changed', handleUserChange);
      window.removeEventListener('crm-data-reset', handleUserChange);
    };
  }, [loadDashboard]);

  if (!metrics) {
    return (
      <DashboardShell>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground text-sm">Loading dashboard analytics...</p>
        </div>
      </DashboardShell>
    );
  }

  const currentUser = crmService.getCurrentUser();
  const conversionRate =
    metrics.totalLeads > 0
      ? ((metrics.bookedLeads / metrics.totalLeads) * 100).toFixed(1)
      : '0';
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setHours(23, 59, 59, 999);

  const followUpBuckets = {
    overdue: metrics.upcomingFollowUps.filter(
      (item) => item.follow_up_date && new Date(item.follow_up_date).getTime() < todayStart.getTime()
    ),
    today: metrics.upcomingFollowUps.filter(
      (item) =>
        item.follow_up_date &&
        new Date(item.follow_up_date).getTime() >= todayStart.getTime() &&
        new Date(item.follow_up_date).getTime() <= todayEnd.getTime()
    ),
    upcoming: metrics.upcomingFollowUps.filter(
      (item) => item.follow_up_date && new Date(item.follow_up_date).getTime() > todayEnd.getTime()
    ),
  };

  let accumulatedPercentage = 0;
  const pieSlices = LEAD_STAGES.map((stage) => {
    const count = metrics.leadsByStage[stage] || 0;
    const percentage = metrics.totalLeads > 0 ? (count / metrics.totalLeads) * 100 : 0;
    const strokeDasharray = `${(percentage / 100) * 238.76} 238.76`;
    const strokeDashoffset = -((accumulatedPercentage / 100) * 238.76);
    accumulatedPercentage += percentage;
    return {
      stage,
      count,
      percentage,
      strokeDasharray,
      strokeDashoffset,
      config: STAGE_CONFIG[stage],
    };
  }).filter((s) => s.count > 0);

  const actionButtons = (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setIsConcurrencyModalOpen(true)}
      className="h-9 rounded-full text-xs border-border bg-card text-foreground hover:bg-muted hidden sm:flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
    >
      <Zap className="h-3.5 w-3.5 text-foreground" />
      Test Concurrency
    </Button>
  );

  return (
    <DashboardShell
      title="Dashboard Overview"
      actionButton={actionButtons}
    >
      <div className="space-y-5 sm:space-y-7">
        {/* Page Title & Main Actions Row */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Welcome back, {currentUser.full_name.split(' ')[0]}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Here is what is happening across your property inventory and sales pipeline today.
            </p>
          </div>

          {/* Action Buttons: Add Lead & Book Unit */}
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap sm:flex-nowrap">
            <Button
              variant="outline"
              onClick={() => setIsLeadModalOpen(true)}
              className="h-10 rounded-full px-4 sm:px-5 text-sm font-medium flex-1 sm:flex-none items-center justify-center gap-2 shadow-2xs hover:bg-muted cursor-pointer transition-colors flex"
            >
              <Plus className="h-4 w-4" />
              Add Lead
            </Button>
            <Button
              onClick={() => setIsBookingModalOpen(true)}
              className="h-10 rounded-full px-4 sm:px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground flex-1 sm:flex-none items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors flex"
            >
              <Sparkles className="h-4 w-4" />
              Book Unit
            </Button>
          </div>
        </div>

        {/* 4 Signature shadcn Metric Cards */}
        <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          {/* Total Revenue */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.02 }}
            whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
          >
          <Card className="shadow-xs border-border/60 rounded-[20px]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Closed Revenue
              </CardTitle>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
                <DollarSign className="h-4 w-4 text-foreground" />
              </span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-foreground">
                <Count value={metrics.totalRevenue} format={(n) => `$${Math.round(n / 1000)}k`} duration={1.1} delay={0.15} />
              </div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <span className="text-emerald-600 font-semibold inline-flex items-center">
                  <TrendingUp className="h-3 w-3 mr-0.5" /> {conversionRate}%
                </span>{' '}
                overall pipeline conversion
              </p>
            </CardContent>
          </Card>
          </motion.div>

          {/* Active Leads */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.1 }}
            whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
          >
          <Card className="shadow-xs border-transparent bg-primary text-primary-foreground rounded-[20px]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Active Inquiries
              </CardTitle>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground text-primary">
                <Users className="h-4 w-4" />
              </span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary-foreground">
                <Count value={metrics.activeLeads} format={(n) => `${Math.round(n)} Leads`} duration={1.1} delay={0.2} />
              </div>
              <p className="text-xs text-primary-foreground/65 mt-1">
                {metrics.totalLeads} total records in pipeline
              </p>
            </CardContent>
          </Card>
          </motion.div>

          {/* Available Units */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.18 }}
            whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
          >
          <Card className="shadow-xs border-border/60 rounded-[20px]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Available Inventory
              </CardTitle>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
                <Building2 className="h-4 w-4 text-foreground" />
              </span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-foreground">
                <Count value={metrics.availableUnits} format={(n) => `${Math.round(n)} Units`} duration={1.1} delay={0.25} />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {metrics.bookedUnits} units under confirmed booking
              </p>
            </CardContent>
          </Card>
          </motion.div>

          {/* Follow-ups Today */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.26 }}
            whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
          >
          <Card className="shadow-xs border-transparent bg-primary text-primary-foreground rounded-[20px]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Follow-Ups Today
              </CardTitle>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground text-primary">
                <Clock className="h-4 w-4" />
              </span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary-foreground">
                <Count value={metrics.followUpsToday} format={(n) => `${Math.round(n)} Due`} duration={1.1} delay={0.3} />
              </div>
              <p className="text-xs text-primary-foreground/65 font-medium mt-1">
                Requires sales representative action
              </p>
            </CardContent>
          </Card>
          </motion.div>
        </div>

        {/* 2-Column Section: Pipeline Distribution + Recent Bookings */}
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-7">
          {/* Lead Throughput Chart (4 Cols) */}
          <motion.div
            className="lg:col-span-4 h-full"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EXPO, delay: 0.1 }}
          >
            {throughput.length > 0 && <LeadThroughputChart data={throughput} />}
          </motion.div>

          {/* Right Column: Circle Chart (Top) & Recent Bookings (Bottom) */}
          <div className="lg:col-span-3 flex flex-col gap-4 min-w-0">
            {/* Sales Pipeline Circle / Donut Chart */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EXPO, delay: 0.18 }}
            >
            <Card className="shadow-2xs rounded-[22px]">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm font-semibold text-foreground">
                    Pipeline Distribution
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Lead share across active stages.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-[10px] font-semibold">
                  {metrics.totalLeads} Total
                </Badge>
              </CardHeader>
              <CardContent className="pt-1">
                {metrics.totalLeads === 0 ? (
                  <p className="text-xs text-muted-foreground italic py-4 text-center">
                    No leads in pipeline yet.
                  </p>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {/* Donut Chart */}
                    <div className="relative h-28 w-28 shrink-0 flex items-center justify-center mx-auto sm:mx-0">
                      <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
                        <circle
                          cx="50"
                          cy="50"
                          r={38}
                          fill="transparent"
                          stroke="currentColor"
                          strokeWidth="10"
                          className="text-muted/30"
                        />
                        {pieSlices.map((s) => (
                          <circle
                            key={s.stage}
                            cx="50"
                            cy="50"
                            r={38}
                            fill="transparent"
                            stroke={s.config.stroke}
                            strokeWidth={selectedPipelineStage === s.stage ? 13 : 10}
                            strokeDasharray={s.strokeDasharray}
                            strokeDashoffset={s.strokeDashoffset}
                            className="transition-all duration-300 cursor-pointer"
                            onClick={() => setSelectedPipelineStage(s.stage)}
                          />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-xl font-bold tracking-tight text-foreground leading-none">
                          <Count value={metrics.totalLeads} format={(n) => `${Math.round(n)}`} duration={1} delay={0.3} />
                        </span>
                        <span className="text-[9px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">
                          Leads
                        </span>
                      </div>
                    </div>

                    {/* Compact Stage Legend */}
                    <div className="flex-1 min-w-0 grid grid-cols-2 gap-x-2 gap-y-1.5">
                      {pieSlices.map((s) => {
                        const isSelected = selectedPipelineStage === s.stage;
                        return (
                          <button
                            key={s.stage}
                            type="button"
                            onClick={() => setSelectedPipelineStage(s.stage)}
                            className={`flex items-center justify-between p-1.5 rounded-lg text-left transition cursor-pointer ${
                              isSelected
                                ? 'bg-muted font-semibold ring-1 ring-border'
                                : 'hover:bg-muted/50'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: s.config.stroke }}
                              />
                              <span className="text-[11px] text-foreground truncate">{s.stage}</span>
                            </div>
                            <span className="text-[10px] text-muted-foreground ml-1 shrink-0 font-medium">
                              {s.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
            </motion.div>

            {/* Recent Unit Bookings */}
            <motion.div
              className="flex-1 flex flex-col"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EXPO, delay: 0.26 }}
            >
            <Card className="shadow-2xs flex-1 flex flex-col rounded-[22px]">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm font-semibold text-foreground">
                    Recent Unit Bookings
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Latest confirmed property agreements.
                  </CardDescription>
                </div>
                <Link
                  href="/bookings"
                  className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
                >
                  View all <ArrowUpRight className="h-3 w-3" />
                </Link>
              </CardHeader>
              <CardContent className="flex-1 pt-1">
                {metrics.recentBookings.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic py-6 text-center">
                    No confirmed bookings yet.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {metrics.recentBookings.slice(0, 3).map((b) => (
                      <div key={b.id} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-9 w-9 border border-border">
                            <AvatarFallback className="text-xs font-bold bg-muted text-foreground">
                              {b.lead?.first_name?.[0] || 'U'}
                              {b.lead?.last_name?.[0] || 'N'}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {b.lead?.first_name} {b.lead?.last_name}
                            </p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              Unit {b.unit?.unit_number} ({b.unit?.type})
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold text-foreground">
                            +${b.unit?.price.toLocaleString() || '—'}
                          </div>
                          <span className="text-[10px] text-emerald-600 font-medium">
                            Token: ${b.booking_amount.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
            </motion.div>
          </div>
        </div>

        {/* Scheduled Follow-ups Table / Action Center */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: EXPO, delay: 0.32 }}
        >
        <Card className="shadow-2xs rounded-[22px]">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Calendar className="h-4 w-4 text-amber-600" />
                Scheduled Client Follow-Ups
              </CardTitle>
              <CardDescription className="text-xs">
                Appointments, follow-up calls, and site visits scheduled by sales employees.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
              {metrics.upcomingFollowUps.length} Pending Actions
            </Badge>
          </CardHeader>
          <CardContent className="p-0">
            {metrics.upcomingFollowUps.length === 0 ? (
              <p className="p-6 text-xs text-muted-foreground italic text-center">
                No upcoming follow-ups scheduled.
              </p>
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
                      <div className="px-4 pt-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        {bucket.label}
                        <Badge variant="outline" className="text-[10px] font-semibold">
                          {bucket.items.length}
                        </Badge>
                      </div>
                      {bucket.items.map((item) => (
                        <div
                          key={item.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/30 transition-colors"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              {item.lead ? (
                                <Link
                                  href={`/leads/${item.lead.id}`}
                                  className="font-bold text-xs text-foreground hover:text-primary transition"
                                >
                                  {item.lead.first_name} {item.lead.last_name}
                                </Link>
                              ) : (
                                <span className="font-bold text-xs text-foreground">Prospect</span>
                              )}
                              {item.lead?.stage && <StageBadge stage={item.lead.stage} />}
                            </div>
                            <p className="text-xs text-muted-foreground line-clamp-1">{item.note}</p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className={`text-[11px] font-medium px-2 py-0.5 rounded border ${bucket.dueClass}`}>
                              Due: {item.follow_up_date ? new Date(item.follow_up_date).toLocaleDateString() : 'Today'}
                            </span>
                            {item.lead && (
                              <Link href={`/leads/${item.lead.id}`}>
                                <Button variant="ghost" size="sm" className="h-7 text-xs flex items-center gap-1">
                                  Details <ChevronRight className="h-3 w-3" />
                                </Button>
                              </Link>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
        </motion.div>
      </div>

      {/* Modals */}
      <LeadModal
        isOpen={isLeadModalOpen}
        onClose={() => setIsLeadModalOpen(false)}
        onSuccess={() => loadDashboard()}
      />

      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        onBookingSuccess={() => loadDashboard()}
      />

      <ConcurrencyTestModal
        isOpen={isConcurrencyModalOpen}
        onClose={() => setIsConcurrencyModalOpen(false)}
        onFinished={() => loadDashboard()}
      />
    </DashboardShell>
  );
}
