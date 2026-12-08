'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Lead, LeadStage, LEAD_STAGES, LeadNote } from '@/lib/types/crm';
import { getStageColor } from '@/lib/stage-colors';
import { crmService } from '@/lib/crm-service';
import { EmptyState } from '@/components/common/EmptyState';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StageBadge } from './StageBadge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import Link from 'next/link';
import { CheckCircle2, ChevronRight, ChevronLeft, User, StickyNote, Clock, CalendarClock, Users } from 'lucide-react';

interface LeadTableProps {
  leads: Lead[];
  onStageChange: (leadId: string, newStage: LeadStage) => void;
  onBookLead: (lead: Lead) => void;
}

const PAGE_SIZE = 10;

function isOverdueDate(iso?: string | null): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

function formatRelativeDate(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  const now = new Date();
  const diffDays = Math.round((date.getTime() - now.getTime()) / (24 * 3600 * 1000));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays === -1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function LeadTable({ leads, onStageChange, onBookLead }: LeadTableProps) {
  const [page, setPage] = useState(1);
  const [nextFollowUps, setNextFollowUps] = useState<Record<string, LeadNote | null>>({});

  useEffect(() => {
    setPage(1);
  }, [leads]);

  useEffect(() => {
    let cancelled = false;
    crmService.getNextFollowUps(leads.map((l) => l.id)).then((result) => {
      if (!cancelled) setNextFollowUps(result);
    });
    return () => {
      cancelled = true;
    };
  }, [leads]);

  const totalPages = Math.max(1, Math.ceil(leads.length / PAGE_SIZE));
  const pagedLeads = useMemo(
    () => leads.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [leads, page]
  );

  if (leads.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card shadow-2xs">
        <EmptyState
          icon={Users}
          title="No leads found"
          description="No leads match the current filters. Try adjusting your search or filters."
        />
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card shadow-2xs">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="font-semibold text-foreground px-2.5">Lead</TableHead>
            <TableHead className="font-semibold text-foreground px-1.5">Contact</TableHead>
            <TableHead className="font-semibold text-foreground px-1.5">Client Notes</TableHead>
            <TableHead className="font-semibold text-foreground px-1.5">Source</TableHead>
            <TableHead className="font-semibold text-foreground px-1.5">Assigned</TableHead>
            <TableHead className="font-semibold text-foreground px-1.5">Stage</TableHead>
            <TableHead className="font-semibold text-foreground px-1.5">Last Contact</TableHead>
            <TableHead className="font-semibold text-foreground px-1.5">Follow-up</TableHead>
            <TableHead className="font-semibold text-foreground text-right px-1.5">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pagedLeads.map((lead) => {
            const nextFollowUp = nextFollowUps[lead.id];
            const isOverdue = isOverdueDate(nextFollowUp?.follow_up_date);
            const stageColor = getStageColor(lead.stage);
            return (
            <TableRow
              key={lead.id}
              className="border-l-2 hover:bg-muted/60 transition-colors"
              style={{ borderLeftColor: stageColor.cssVar }}
            >
              <TableCell className="font-medium px-2.5">
                <Link
                  href={`/leads/${lead.id}`}
                  className="font-bold text-foreground hover:text-primary transition flex flex-col"
                >
                  <span className="truncate max-w-[130px]">
                    {lead.first_name} {lead.last_name}
                  </span>
                  <span className="text-[11px] font-normal text-muted-foreground truncate max-w-[130px]">
                    {lead.preferred_type || 'General'}
                  </span>
                </Link>
              </TableCell>

              <TableCell className="text-xs text-muted-foreground px-1.5">
                <div className="font-mono text-foreground truncate max-w-[110px]">{lead.phone}</div>
                <div className="text-muted-foreground/70 text-[11px] truncate max-w-[110px]">
                  {lead.email || 'No email'}
                </div>
              </TableCell>

              <TableCell className="text-xs text-muted-foreground px-1.5">
                <div className="flex items-center gap-1.5">
                  <StickyNote className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate max-w-[90px]" title={lead.client_notes || lead.company || undefined}>
                    {lead.client_notes || lead.company || '—'}
                  </span>
                </div>
              </TableCell>

              <TableCell className="px-1.5">
                <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground font-medium whitespace-nowrap">
                  {lead.source}
                </span>
              </TableCell>

              <TableCell className="text-xs text-muted-foreground px-1.5">
                <div className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate max-w-[80px]">{lead.assigned_profile?.full_name?.split(' ')[0] || 'Unassigned'}</span>
                </div>
              </TableCell>

              <TableCell className="px-1.5">
                <div className="flex flex-col items-start gap-1.5">
                  <StageBadge stage={lead.stage} />
                  {lead.stage !== 'Booked' && lead.stage !== 'Lost' && (
                    <Select
                      value={lead.stage}
                      onValueChange={(val) => val && onStageChange(lead.id, val as LeadStage)}
                    >
                      <SelectTrigger className="h-6 w-[95px] text-[10px] border-dashed border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LEAD_STAGES.map((st) => (
                          <SelectItem key={st} value={st} className="text-xs">
                            {st}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </TableCell>

              <TableCell className="text-xs text-muted-foreground px-1.5">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="whitespace-nowrap">{formatRelativeDate(lead.last_contacted_at)}</span>
                </div>
              </TableCell>

              <TableCell className="text-xs px-1.5">
                {nextFollowUp ? (
                  <div className={`flex items-center gap-1.5 whitespace-nowrap ${isOverdue ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}>
                    <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                    <span>{formatRelativeDate(nextFollowUp.follow_up_date)}{isOverdue ? '!' : ''}</span>
                  </div>
                ) : (
                  <span className="text-muted-foreground/60">—</span>
                )}
              </TableCell>

              <TableCell className="text-right px-1.5">
                <div className="flex items-center justify-end gap-1">
                  {lead.stage !== 'Booked' && lead.stage !== 'Lost' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onBookLead(lead)}
                      className="h-6 w-6 p-0 border-success/30 bg-success/10 text-success hover:bg-success/20"
                      title="Book Unit"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Link href={`/leads/${lead.id}`}>
                    <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-muted-foreground">
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </TableCell>
            </TableRow>
          );
          })}
        </TableBody>
      </Table>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <span className="text-xs text-muted-foreground">
            Page {page} of {totalPages} · {leads.length} clients
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              disabled={page === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
