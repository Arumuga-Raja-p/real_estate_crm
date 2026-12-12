'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { crmService } from '@/lib/crm-service';
import { Lead, LeadNote } from '@/lib/types/crm';
import { StageBadge } from '@/components/leads/StageBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  CheckCircle2,
  Clock,
  Plus,
  Sparkles,
  UserPlus,
  ChevronRight,
  Calendar,
} from 'lucide-react';
import { toast } from 'sonner';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface TodaysGameplanProps {
  upcomingFollowUps: (LeadNote & { lead?: Lead })[];
  onAddLead: () => void;
  onRefreshDashboard: () => void;
}

export function TodaysGameplan({
  upcomingFollowUps,
  onAddLead,
  onRefreshDashboard,
}: TodaysGameplanProps) {
  const router = useRouter();
  const [tab, setTab] = useState<'today' | 'overdue' | 'upcoming'>('today');
  const [todayFollowUps, setTodayFollowUps] = useState<(LeadNote & { lead?: Lead })[]>([]);
  const [overdueFollowUps, setOverdueFollowUps] = useState<(LeadNote & { lead?: Lead })[]>([]);
  const [completedTodayCount, setCompletedTodayCount] = useState(0);
  const [todayLeads, setTodayLeads] = useState<Lead[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadBrief = useCallback(async () => {
    const data = await crmService.getTodayBrief();
    setTodayFollowUps(data.todayFollowUps);
    setOverdueFollowUps(data.overdueFollowUps);
    setCompletedTodayCount(data.completedTodayCount);
    setTodayLeads(data.todayLeads);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadBrief);
    window.addEventListener('crm-brief-updated', loadBrief);
    window.addEventListener('crm-user-changed', loadBrief);
    window.addEventListener('crm-data-reset', loadBrief);
    return () => {
      window.removeEventListener('crm-brief-updated', loadBrief);
      window.removeEventListener('crm-user-changed', loadBrief);
      window.removeEventListener('crm-data-reset', loadBrief);
    };
  }, [loadBrief]);

  const handleMarkDone = async (noteId: string) => {
    setBusyId(noteId);
    try {
      await crmService.completeFollowUp(noteId);
      toast.success('Follow-up completed!');
      await loadBrief();
      onRefreshDashboard();
      window.dispatchEvent(new CustomEvent('crm-brief-updated'));
    } catch {
      toast.error('Failed to mark follow-up done.');
    } finally {
      setBusyId(null);
    }
  };

  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);
  const futureUpcoming = upcomingFollowUps.filter(
    (item) => item.follow_up_date && new Date(item.follow_up_date).getTime() > todayEnd.getTime()
  );

  const activeItems =
    tab === 'today' ? todayFollowUps : tab === 'overdue' ? overdueFollowUps : futureUpcoming;

  // Live Emerald Progress Ring math
  const totalToday = todayFollowUps.length + completedTodayCount;
  const progressPct = totalToday > 0 ? Math.round((completedTodayCount / totalToday) * 100) : 0;
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (progressPct / 100) * ringCircumference;

  return (
    <div id="todays-gameplan" className="grid gap-4 grid-cols-1 lg:grid-cols-12">
      {/* Left: Today's Follow-Ups Timeline + Progress Ring (7 cols) */}
      <motion.div
        className="lg:col-span-7"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: EXPO, delay: 0.2 }}
      >
        <Card className="rounded-[22px] h-full flex flex-col">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
            <div className="flex items-center gap-3.5">
              {/* Animated Emerald Progress Ring */}
              <div className="relative h-12 w-12 shrink-0 flex items-center justify-center">
                <svg className="h-12 w-12 -rotate-90" viewBox="0 0 44 44">
                  <circle
                    cx="22"
                    cy="22"
                    r={ringRadius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="4"
                    className="text-muted/60"
                  />
                  <motion.circle
                    cx="22"
                    cy="22"
                    r={ringRadius}
                    fill="transparent"
                    stroke="#10b981"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    initial={{ strokeDashoffset: ringCircumference }}
                    animate={{ strokeDashoffset: ringOffset }}
                    transition={{ duration: 0.8, ease: EXPO }}
                  />
                </svg>
                <span className="absolute text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  {progressPct}%
                </span>
              </div>

              <div>
                <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                  Today&apos;s Follow-Ups
                  <Badge className="rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-0 text-[10px] font-semibold">
                    {completedTodayCount}/{totalToday} Done
                  </Badge>
                  <Link
                    href="/today?tab=followups"
                    className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline ml-1"
                  >
                    View all →
                  </Link>
                </CardTitle>
                <CardDescription className="text-xs">
                  Scheduled calls, meetings &amp; site visits for {format(new Date(), 'dd MMM yyyy')}.
                </CardDescription>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center rounded-full bg-muted/70 p-0.5 self-start sm:self-auto">
              {(
                [
                  { id: 'today', label: `Today (${todayFollowUps.length})` },
                  { id: 'overdue', label: `Overdue (${overdueFollowUps.length})` },
                  { id: 'upcoming', label: `Upcoming (${futureUpcoming.length})` },
                ] as const
              ).map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`relative px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'text-white' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="gameplanFollowupTab"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </CardHeader>

          <CardContent className="flex-1 pt-1">
            <AnimatePresence mode="wait">
              {activeItems.length === 0 ? (
                <motion.div
                  key={`empty-${tab}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="py-10 text-center space-y-2"
                >
                  <Sparkles className="h-7 w-7 text-emerald-500 mx-auto" />
                  <p className="text-sm font-semibold text-foreground">
                    {tab === 'today'
                      ? 'All today’s follow-ups are clear!'
                      : tab === 'overdue'
                        ? 'Zero overdue follow-ups!'
                        : 'No upcoming follow-ups scheduled.'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Great pace — check Leads Added Today on the right.
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key={`list-${tab}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="relative pl-5 space-y-3 max-h-[360px] overflow-y-auto pr-1 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-emerald-500/20 before:rounded-full"
                >
                  {activeItems.map((item) => (
                    <div
                      key={item.id}
                      role={item.lead ? 'button' : undefined}
                      tabIndex={item.lead ? 0 : undefined}
                      onClick={() => {
                        if (item.lead) router.push(`/leads/${item.lead.id}`);
                      }}
                      onKeyDown={(e) => {
                        if (item.lead && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          router.push(`/leads/${item.lead.id}`);
                        }
                      }}
                      className={`relative group rounded-2xl bg-muted/35 hover:bg-accent/55 ring-1 ring-black/[0.03] dark:ring-white/[0.05] p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        item.lead ? 'cursor-pointer' : ''
                      }`}
                    >
                      {/* Timeline Node */}
                      <span
                        className={`absolute -left-[18px] top-4 h-3 w-3 rounded-full ring-4 ring-card ${
                          tab === 'overdue' ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                      />

                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                            <Clock className="h-2.5 w-2.5" />
                            {item.follow_up_date
                              ? tab === 'today'
                                ? format(new Date(item.follow_up_date), 'hh:mm a')
                                : format(new Date(item.follow_up_date), 'dd MMM, hh:mm a')
                              : 'Today'}
                          </span>
                          <span className="font-bold text-xs text-foreground group-hover:text-emerald-600 transition">
                            {item.lead ? `${item.lead.first_name} ${item.lead.last_name}` : 'Prospect'}
                          </span>
                          {item.lead?.stage && <StageBadge stage={item.lead.stage} />}
                          {item.lead?.assigned_profile?.full_name && (
                            <span className="text-[10px] text-muted-foreground">
                              • {item.lead.assigned_profile.full_name.split(' ')[0]}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-1">{item.note}</p>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {tab !== 'upcoming' && (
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
                            {busyId === item.id ? '...' : 'Done'}
                          </Button>
                        )}
                        {item.lead && (
                          <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
                        )}
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>
      </motion.div>

      {/* Right: Leads Added Today (5 cols) */}
      <motion.div
        className="lg:col-span-5"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: EXPO, delay: 0.28 }}
      >
        <Card className="rounded-[22px] h-full flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-emerald-500" />
                Leads Added Today
                <Badge className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-0 text-[10px] font-semibold">
                  {todayLeads.length} New
                </Badge>
                <Link
                  href="/today?tab=leads"
                  className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline ml-1"
                >
                  View all →
                </Link>
              </CardTitle>
              <CardDescription className="text-xs">
                Fresh inquiries added on {format(new Date(), 'dd MMM yyyy')}.
              </CardDescription>
            </div>
            <Button
              size="sm"
              onClick={onAddLead}
              className="rounded-full h-8 px-3 text-xs gap-1 cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Lead
            </Button>
          </CardHeader>

          <CardContent className="flex-1 pt-1">
            {todayLeads.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <div className="h-10 w-10 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">No leads added today yet</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Add your first inquiry for today to track speed-to-lead.
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={onAddLead} className="rounded-full gap-1.5 cursor-pointer">
                  <Plus className="h-3.5 w-3.5 text-emerald-600" />
                  Add First Lead Today
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                {todayLeads.map((lead) => (
                  <Link
                    key={lead.id}
                    href={`/leads/${lead.id}`}
                    className="group rounded-2xl bg-muted/35 hover:bg-accent/55 ring-1 ring-black/[0.03] dark:ring-white/[0.05] p-3 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="h-9 w-9 shrink-0">
                        <AvatarFallback className="text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          {lead.first_name?.[0] || 'L'}
                          {lead.last_name?.[0] || ''}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-foreground group-hover:text-emerald-600 transition truncate">
                            {lead.first_name} {lead.last_name}
                          </span>
                          <Badge variant="secondary" className="text-[9px] rounded-full px-1.5 py-0">
                            {lead.source}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                          ₹{lead.budget_min.toLocaleString('en-IN')} – ₹{lead.budget_max.toLocaleString('en-IN')}
                          {lead.preferred_type ? ` · ${lead.preferred_type}` : ''}
                        </p>
                        <p className="text-[10px] text-muted-foreground/80">
                          Added {format(new Date(lead.created_at), 'hh:mm a')}
                          {lead.assigned_profile?.full_name
                            ? ` · ${lead.assigned_profile.full_name.split(' ')[0]}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
