'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LeadNote, LeadStage } from '@/lib/types/crm';
import { getStageColor } from '@/lib/stage-colors';
import { Button } from '@/components/ui/button';
import { FollowUpStatusBadge } from '@/components/leads/FollowUpStatusBadge';
import { DatePicker } from '@/components/common/DatePicker';
import {
  History,
  PhoneCall,
  Users,
  Mail,
  MessageSquare,
  StickyNote,
  CheckCircle2,
  Ban,
  Calendar,
  RotateCcw,
  X,
  ArrowRight,
  Clock,
} from 'lucide-react';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

type FilterKey = 'All' | 'Activity' | 'Pipeline';

const ACTIVITY_STYLE: Record<string, { icon: typeof PhoneCall; iconClass: string; bgClass: string; ringClass: string }> = {
  Call: { icon: PhoneCall, iconClass: 'text-info', bgClass: 'bg-info/12', ringClass: 'ring-info/20' },
  Meeting: { icon: Users, iconClass: 'text-stage-site-visit', bgClass: 'bg-stage-site-visit/12', ringClass: 'ring-stage-site-visit/20' },
  Email: { icon: Mail, iconClass: 'text-stage-contacted', bgClass: 'bg-stage-contacted/12', ringClass: 'ring-stage-contacted/20' },
  WhatsApp: { icon: MessageSquare, iconClass: 'text-success', bgClass: 'bg-success/12', ringClass: 'ring-success/20' },
  Other: { icon: StickyNote, iconClass: 'text-muted-foreground', bgClass: 'bg-muted', ringClass: 'ring-border' },
};

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `${diffH}h ago`;
  const diffD = Math.round(diffH / 24);
  if (diffD < 7) return `${diffD}d ago`;
  const diffW = Math.round(diffD / 7);
  if (diffW < 5) return `${diffW}w ago`;
  return new Date(iso).toLocaleDateString();
}

function isOverdueDate(iso?: string | null): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

const STAGE_CHANGE_RE = /^Stage changed: (.+) → (.+)$/;
const BOOKING_CANCELLED_RE = /cancelled.*released back to available inventory/i;
const BOOKING_SUCCESS_RE = /successfully booked/i;

interface ActivityTimelineProps {
  notes: LeadNote[];
  reschedulingNoteId: string | null;
  rescheduleDate: string;
  actionLoadingId: string | null;
  onRescheduleDateChange: (value: string) => void;
  onCompleteFollowUp: (noteId: string) => void;
  onStartReschedule: (noteId: string, currentDate?: string | null) => void;
  onConfirmReschedule: (noteId: string) => void;
  onCancelReschedule: () => void;
}

export function ActivityTimeline({
  notes,
  reschedulingNoteId,
  rescheduleDate,
  actionLoadingId,
  onRescheduleDateChange,
  onCompleteFollowUp,
  onStartReschedule,
  onConfirmReschedule,
  onCancelReschedule,
}: ActivityTimelineProps) {
  const [filter, setFilter] = useState<FilterKey>('All');

  const pipelineCount = useMemo(() => notes.filter((n) => n.activity_type === 'Status Change').length, [notes]);
  const activityCount = notes.length - pipelineCount;

  const filteredNotes = useMemo(() => {
    if (filter === 'Activity') return notes.filter((n) => n.activity_type !== 'Status Change');
    if (filter === 'Pipeline') return notes.filter((n) => n.activity_type === 'Status Change');
    return notes;
  }, [notes, filter]);

  const tabs: { key: FilterKey; label: string; count: number }[] = [
    { key: 'All', label: 'All', count: notes.length },
    { key: 'Activity', label: 'Activity', count: activityCount },
    { key: 'Pipeline', label: 'Pipeline', count: pipelineCount },
  ];

  return (
    <div className="max-w-3xl">
      {/* Filter Tabs */}
      <div className="flex items-center gap-1 bg-muted p-1 rounded-full border border-border w-fit mb-5 shadow-2xs">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              filter === tab.key ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {filter === tab.key && (
              <motion.span
                layoutId="activityTimelineTab"
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-full bg-background shadow-2xs"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
            <span
              className={`relative z-10 text-[10px] rounded-full px-1.5 py-px font-bold ${
                filter === tab.key ? 'bg-primary/15 text-primary' : 'bg-border/60 text-muted-foreground'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {filteredNotes.length === 0 ? (
        <div className="py-12 text-center">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-muted flex items-center justify-center mb-3">
            <History className="h-5 w-5 text-muted-foreground" />
          </div>
          <p className="text-xs text-muted-foreground italic">
            {notes.length === 0 ? 'No notes recorded yet. Add the first sales note above!' : 'Nothing in this filter yet.'}
          </p>
        </div>
      ) : (
        <div className="relative pl-9">
          {/* Connecting line with a soft fade at the bottom */}
          <div
            className="absolute left-[15px] top-2 bottom-2 w-px bg-gradient-to-b from-border via-border to-transparent"
            aria-hidden
          />

          <AnimatePresence initial={false} mode="popLayout">
            <motion.div layout className="space-y-3">
              {filteredNotes.map((note, idx) => {
                const isStatusChange = note.activity_type === 'Status Change';
                const overdue = note.follow_up_status === 'Pending' && isOverdueDate(note.follow_up_date);
                const isRescheduling = reschedulingNoteId === note.id;
                const stageMatch = isStatusChange ? STAGE_CHANGE_RE.exec(note.note) : null;
                const isBookingCancelled = isStatusChange && !stageMatch && BOOKING_CANCELLED_RE.test(note.note);
                const isBookingSuccess = !isStatusChange && BOOKING_SUCCESS_RE.test(note.note);

                // --- Stage-change pill (colored from→to badges) ---
                if (stageMatch) {
                  const fromColor = getStageColor(stageMatch[1] as LeadStage);
                  const toColor = getStageColor(stageMatch[2] as LeadStage);
                  return (
                    <motion.div
                      key={note.id}
                      layout
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.3, ease: EXPO, delay: idx * 0.02 }}
                      className="relative flex items-center gap-2"
                    >
                      <span className="absolute -left-9 h-7 w-7 rounded-full bg-muted border border-border flex items-center justify-center shrink-0">
                        <History className="h-3.5 w-3.5 text-muted-foreground" />
                      </span>
                      <div className="flex items-center gap-2 flex-wrap text-[11px] bg-muted/40 border border-border/60 rounded-full px-3 py-1.5">
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${fromColor.text}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${fromColor.dot}`} />
                          {stageMatch[1]}
                        </span>
                        <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${toColor.text}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${toColor.dot}`} />
                          {stageMatch[2]}
                        </span>
                      </div>
                      <span className="text-[10px] text-muted-foreground/80 ml-auto shrink-0 whitespace-nowrap" title={new Date(note.created_at).toLocaleString()}>
                        {timeAgo(note.created_at)}
                      </span>
                    </motion.div>
                  );
                }

                // --- Booking cancelled pill ---
                if (isBookingCancelled) {
                  return (
                    <motion.div
                      key={note.id}
                      layout
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.3, ease: EXPO, delay: idx * 0.02 }}
                      className="relative flex items-center gap-2"
                    >
                      <span className="absolute -left-9 h-7 w-7 rounded-full bg-destructive/10 border border-destructive/20 flex items-center justify-center shrink-0">
                        <Ban className="h-3.5 w-3.5 text-destructive" />
                      </span>
                      <div className="flex-1 flex items-center gap-2 flex-wrap text-[11px] bg-destructive/5 border border-destructive/20 rounded-full px-3 py-1.5 text-destructive font-medium">
                        {note.note}
                      </div>
                      <span className="text-[10px] text-muted-foreground/80 shrink-0 whitespace-nowrap" title={new Date(note.created_at).toLocaleString()}>
                        {timeAgo(note.created_at)}
                      </span>
                    </motion.div>
                  );
                }

                // --- Regular note / call / meeting / booking-success card ---
                const style = isBookingSuccess
                  ? { icon: CheckCircle2, iconClass: 'text-success', bgClass: 'bg-success/15', ringClass: 'ring-success/25' }
                  : ACTIVITY_STYLE[note.activity_type || 'Other'] || ACTIVITY_STYLE.Other;
                const ActivityIcon = style.icon;

                return (
                  <motion.div
                    key={note.id}
                    layout
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.35, ease: EXPO, delay: idx * 0.025 }}
                    className="relative"
                  >
                    <span
                      className={`absolute -left-9 h-7 w-7 rounded-full flex items-center justify-center shrink-0 ring-4 ring-background ${style.bgClass}`}
                    >
                      <ActivityIcon className={`h-3.5 w-3.5 ${style.iconClass}`} />
                    </span>

                    <div
                      className={`group p-3.5 rounded-xl border text-xs space-y-1.5 bg-card shadow-2xs hover:shadow-card transition-all duration-200 ${
                        isBookingSuccess ? 'border-success/25 border-l-2' : 'border-border/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-muted-foreground">
                        <span className="font-semibold text-foreground flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{note.author_profile?.full_name || 'Sales Representative'}</span>
                          <span className="font-normal text-muted-foreground/80 shrink-0">· {note.activity_type || 'Other'}</span>
                        </span>
                        <span
                          className="text-[10px] shrink-0 whitespace-nowrap"
                          title={new Date(note.created_at).toLocaleString()}
                        >
                          {timeAgo(note.created_at)}
                        </span>
                      </div>

                      <p className="text-foreground leading-relaxed">{note.note}</p>

                      {note.follow_up_date && (
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          <div
                            className={`flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full w-fit border ${
                              overdue
                                ? 'text-destructive bg-destructive/10 border-destructive/30'
                                : 'text-warning bg-warning/15 border-warning/30'
                            }`}
                          >
                            <Calendar className="h-3 w-3" />
                            <span>
                              Follow-up: {new Date(note.follow_up_date).toLocaleDateString()}
                              {overdue ? ' (overdue)' : ''}
                            </span>
                          </div>
                          {note.follow_up_status && <FollowUpStatusBadge status={note.follow_up_status} />}

                          {note.follow_up_status === 'Pending' && !isRescheduling && (
                            <div className="flex items-center gap-1.5 ml-auto">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={actionLoadingId === note.id}
                                onClick={() => onCompleteFollowUp(note.id)}
                                className="h-6 text-[11px] px-2 border-success/30 text-success hover:bg-success/10"
                              >
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                Complete
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={actionLoadingId === note.id}
                                onClick={() => onStartReschedule(note.id, note.follow_up_date)}
                                className="h-6 text-[11px] px-2"
                              >
                                <RotateCcw className="h-3 w-3 mr-1" />
                                Reschedule
                              </Button>
                            </div>
                          )}

                          {isRescheduling && (
                            <div className="flex items-center gap-1.5 ml-auto">
                              <DatePicker
                                value={rescheduleDate}
                                onChange={onRescheduleDateChange}
                                placeholder="New date"
                                className="h-6 text-[11px]"
                              />
                              <Button
                                type="button"
                                size="sm"
                                disabled={actionLoadingId === note.id}
                                onClick={() => onConfirmReschedule(note.id)}
                                className="h-6 text-[11px] px-2"
                              >
                                Confirm
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={onCancelReschedule}
                                className="h-6 w-6 p-0"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </div>
                      )}

                      {!note.follow_up_date && isBookingSuccess && (
                        <div className="pt-0.5 flex items-center gap-1 text-[10px] text-success font-medium">
                          <Clock className="h-3 w-3" />
                          Booking confirmed
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
