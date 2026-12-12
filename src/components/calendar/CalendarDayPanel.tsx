'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarEvent } from '@/lib/types/crm';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FollowUpStatusBadge } from '@/components/leads/FollowUpStatusBadge';
import { UserPlus, Phone, CalendarClock, ChevronRight } from 'lucide-react';

interface CalendarDayPanelProps {
  label: string;
  events: CalendarEvent[];
}

export function CalendarDayPanel({ label, events }: CalendarDayPanelProps) {
  const newLeadEvents = events.filter((e) => e.kind === 'new_lead');
  const followUpEvents = events.filter((e) => e.kind === 'follow_up');

  return (
    <Card className="shadow-2xs">
      <CardHeader className="pb-3 border-b border-border/60">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 space-y-5">
        {events.length === 0 && (
          <p className="text-xs text-muted-foreground italic text-center py-6">
            No leads or follow-ups scheduled for this day.
          </p>
        )}

        {newLeadEvents.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
              <UserPlus className="h-3.5 w-3.5" />
              New Leads ({newLeadEvents.length})
            </div>
            <div className="space-y-1.5">
              {newLeadEvents.map((e) => (
                <Link
                  key={e.id}
                  href={`/leads/${e.lead.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 p-2.5 text-xs hover:bg-muted/60 transition"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground truncate">
                      {e.lead.first_name} {e.lead.last_name}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {e.lead.source} · {e.lead.assigned_profile?.full_name || 'Unassigned'}
                    </p>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        )}

        {followUpEvents.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <CalendarClock className="h-3.5 w-3.5" />
              Follow-ups ({followUpEvents.length})
            </div>
            <div className="space-y-1.5">
              {followUpEvents.map((e) => (
                <Link
                  key={e.id}
                  href={`/leads/${e.lead.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 p-2.5 text-xs hover:bg-muted/60 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Phone className="h-3 w-3 text-muted-foreground shrink-0" />
                      <p className="font-semibold text-foreground truncate">
                        {e.lead.first_name} {e.lead.last_name}
                      </p>
                      <span className="text-[10px] text-muted-foreground shrink-0">· {e.activityType || 'Other'}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {e.note || 'No notes'} — {e.lead.assigned_profile?.full_name || 'Unassigned'}
                    </p>
                  </div>
                  {e.followUpStatus && <FollowUpStatusBadge status={e.followUpStatus} className="shrink-0" />}
                </Link>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
