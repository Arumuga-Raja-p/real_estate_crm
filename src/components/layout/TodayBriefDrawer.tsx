'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { crmService } from '@/lib/crm-service';
import { Lead, LeadNote } from '@/lib/types/crm';
import { StageBadge } from '@/components/leads/StageBadge';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  X,
  CheckCircle2,
  Clock,
  Sparkles,
  UserPlus,
  ArrowRight,
  CalendarClock,
} from 'lucide-react';
import { toast } from 'sonner';

interface TodayBriefDrawerProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'followups' | 'leads';
}

export function TodayBriefDrawer({
  open,
  onClose,
  initialTab = 'followups',
}: TodayBriefDrawerProps) {
  const router = useRouter();
  const [tab, setTab] = useState<'followups' | 'leads'>(initialTab);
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
    if (open) {
      void Promise.resolve().then(loadBrief);
    }
  }, [open, loadBrief]);

  useEffect(() => {
    const onSync = () => {
      if (open) void loadBrief();
    };
    window.addEventListener('crm-brief-updated', onSync);
    window.addEventListener('crm-user-changed', onSync);
    return () => {
      window.removeEventListener('crm-brief-updated', onSync);
      window.removeEventListener('crm-user-changed', onSync);
    };
  }, [open, loadBrief]);

  const handleMarkDone = async (noteId: string) => {
    setBusyId(noteId);
    try {
      await crmService.completeFollowUp(noteId);
      toast.success('Follow-up marked as completed!');
      await loadBrief();
      window.dispatchEvent(new CustomEvent('crm-brief-updated'));
    } catch {
      toast.error('Could not complete follow-up.');
    } finally {
      setBusyId(null);
    }
  };

  const totalToday = todayFollowUps.length + completedTodayCount;
  const pct = totalToday > 0 ? Math.round((completedTodayCount / totalToday) * 100) : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-card text-foreground shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="p-5 bg-gradient-to-br from-emerald-500/12 via-emerald-500/5 to-transparent border-b border-border/50 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                  </span>
                  <h2 className="text-base font-bold tracking-tight">Today&apos;s Brief</h2>
                  <Badge className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-0 text-[10px]">
                    {format(new Date(), 'dd MMM')}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {completedTodayCount} of {totalToday} follow-ups done ({pct}%) · {todayLeads.length} new leads today
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Today's Brief"
                className="h-8 w-8 rounded-full flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Segmented Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-border/50 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab('followups')}
                className={`relative flex-1 py-2 px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'followups' ? 'text-white' : 'text-muted-foreground hover:text-foreground bg-muted/60'
                }`}
              >
                {tab === 'followups' && (
                  <motion.span
                    layoutId="briefDrawerTab"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_0_0_#047857]"
                  />
                )}
                <span className="relative z-10 flex items-center justify-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Follow-ups ({todayFollowUps.length + overdueFollowUps.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTab('leads')}
                className={`relative flex-1 py-2 px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'leads' ? 'text-white' : 'text-muted-foreground hover:text-foreground bg-muted/60'
                }`}
              >
                {tab === 'leads' && (
                  <motion.span
                    layoutId="briefDrawerTab"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_0_0_#047857]"
                  />
                )}
                <span className="relative z-10 flex items-center justify-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5" />
                  New Leads ({todayLeads.length})
                </span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {tab === 'followups' ? (
                <>
                  {todayFollowUps.length === 0 && overdueFollowUps.length === 0 ? (
                    <div className="text-center py-12 space-y-2">
                      <Sparkles className="h-8 w-8 text-emerald-500 mx-auto" />
                      <p className="text-sm font-semibold">All caught up for today!</p>
                      <p className="text-xs text-muted-foreground">No pending follow-ups due right now.</p>
                    </div>
                  ) : (
                    <>
                      {todayFollowUps.length > 0 && (
                        <div className="space-y-2.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            Due Today ({todayFollowUps.length})
                          </p>
                          {todayFollowUps.map((item) => (
                            <div
                              key={item.id}
                              onClick={() => {
                                onClose();
                                router.push(item.lead ? `/leads/${item.lead.id}` : '/leads');
                              }}
                              className="group rounded-2xl bg-muted/40 hover:bg-accent/55 ring-1 ring-black/[0.04] dark:ring-white/[0.06] p-3.5 space-y-2.5 cursor-pointer transition-colors"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold text-foreground group-hover:text-emerald-600 transition truncate">
                                      {item.lead ? `${item.lead.first_name} ${item.lead.last_name}` : 'Prospect'}
                                    </span>
                                    {item.lead?.stage && <StageBadge stage={item.lead.stage} />}
                                  </div>
                                  <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{item.note}</p>
                                </div>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0 flex items-center gap-1">
                                  <Clock className="h-2.5 w-2.5" />
                                  {item.follow_up_date ? format(new Date(item.follow_up_date), 'hh:mm a') : 'Today'}
                                </span>
                              </div>
                              <div className="flex items-center justify-end pt-1">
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
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {overdueFollowUps.length > 0 && (
                        <div className="space-y-2.5 pt-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                            Overdue ({overdueFollowUps.length})
                          </p>
                          {overdueFollowUps.map((item) => (
                            <div
                              key={item.id}
                              onClick={() => {
                                onClose();
                                router.push(item.lead ? `/leads/${item.lead.id}` : '/leads');
                              }}
                              className="group rounded-2xl bg-rose-500/5 hover:bg-rose-500/10 ring-1 ring-rose-500/20 p-3.5 space-y-2 cursor-pointer transition-colors"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-foreground group-hover:text-emerald-600 transition truncate block">
                                    {item.lead ? `${item.lead.first_name} ${item.lead.last_name}` : 'Prospect'}
                                  </span>
                                  <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">{item.note}</p>
                                </div>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 shrink-0">
                                  {item.follow_up_date ? format(new Date(item.follow_up_date), 'dd MMM') : 'Overdue'}
                                </span>
                              </div>
                              <div className="flex items-center justify-end gap-2">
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
                                  Done
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  {todayLeads.length === 0 ? (
                    <div className="text-center py-12 space-y-2">
                      <UserPlus className="h-8 w-8 text-muted-foreground/60 mx-auto" />
                      <p className="text-sm font-semibold">No leads added yet today</p>
                      <p className="text-xs text-muted-foreground">New inquiries added today will appear here.</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {todayLeads.map((lead) => (
                        <Link
                          key={lead.id}
                          href={`/leads/${lead.id}`}
                          onClick={onClose}
                          className="group rounded-2xl bg-muted/40 hover:bg-accent/55 ring-1 ring-black/[0.04] dark:ring-white/[0.06] p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-foreground group-hover:text-emerald-600 transition truncate">
                                {lead.first_name} {lead.last_name}
                              </span>
                              <Badge variant="secondary" className="text-[10px] rounded-full px-2 py-0">
                                {lead.source}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground truncate">
                              ₹{lead.budget_min.toLocaleString('en-IN')} – ₹{lead.budget_max.toLocaleString('en-IN')}
                              {lead.preferred_type ? ` · ${lead.preferred_type}` : ''}
                            </p>
                          </div>
                          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-border/50 bg-muted/20">
              <Link
                href={`/today?tab=${tab}`}
                onClick={onClose}
                className="block"
              >
                <Button className="w-full rounded-full h-10 text-xs font-semibold gap-1.5 cursor-pointer">
                  Open Full Table View
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
