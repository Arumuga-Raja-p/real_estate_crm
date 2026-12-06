'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Lead, LeadStage, LEAD_STAGES } from '@/lib/types/crm';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Phone, Mail, DollarSign, User, ArrowRight, CheckCircle2, GripVertical, Lock } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

interface LeadKanbanProps {
  leads: Lead[];
  onStageChange: (leadId: string, newStage: LeadStage) => void;
  onBookLead: (lead: Lead) => void;
}

const AUTO_SCROLL_EDGE = 160;
const AUTO_SCROLL_MAX_SPEED = 28;

export function LeadKanban({ leads, onStageChange, onBookLead }: LeadKanbanProps) {
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStage | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pointerX = useRef<number | null>(null);
  const autoScrollTimer = useRef<number | null>(null);

  const getLeadsByStage = (stage: LeadStage) => leads.filter((l) => l.stage === stage);

  useEffect(() => {
    return () => {
      if (autoScrollTimer.current !== null) {
        window.clearInterval(autoScrollTimer.current);
        autoScrollTimer.current = null;
      }
    };
  }, []);

  const stopAutoScroll = () => {
    if (autoScrollTimer.current !== null) {
      window.clearInterval(autoScrollTimer.current);
      autoScrollTimer.current = null;
    }
    pointerX.current = null;
  };

  const tickAutoScroll = () => {
    const el = scrollContainerRef.current;
    const x = pointerX.current;
    if (!el || x === null) return;

    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;

    const rect = el.getBoundingClientRect();

    let delta = 0;
    if (x < rect.left + AUTO_SCROLL_EDGE) {
      const intensity = Math.min((rect.left + AUTO_SCROLL_EDGE - x) / AUTO_SCROLL_EDGE, 1);
      delta = -Math.ceil(intensity * AUTO_SCROLL_MAX_SPEED);
    } else if (x > rect.right - AUTO_SCROLL_EDGE) {
      const intensity = Math.min((x - (rect.right - AUTO_SCROLL_EDGE)) / AUTO_SCROLL_EDGE, 1);
      delta = Math.ceil(intensity * AUTO_SCROLL_MAX_SPEED);
    }

    if (delta !== 0) {
      el.scrollLeft = Math.min(Math.max(el.scrollLeft + delta, 0), maxScroll);
    }
  };

  // A timer (not dragover) drives the scroll, so it keeps moving even when the
  // browser stops firing drag events or scroll-snap interferes.
  const startAutoScroll = () => {
    if (autoScrollTimer.current !== null) return;
    autoScrollTimer.current = window.setInterval(tickAutoScroll, 16);
    tickAutoScroll();
  };

  const updatePointer = (clientX: number) => {
    pointerX.current = clientX;
  };

  const handleDragStart = (e: React.DragEvent, lead: Lead) => {
    // Booked leads are view-only: they can only be released from the Bookings page.
    if (lead.stage === 'Booked') {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', lead.id);
    e.dataTransfer.effectAllowed = 'move';
    updatePointer(e.clientX);
    startAutoScroll();
    setDraggedLeadId(lead.id);
  };

  const handleDragEnd = () => {
    stopAutoScroll();
    setDraggedLeadId(null);
    setDragOverStage(null);
  };

  const handleColumnDragOver = (e: React.DragEvent, stage: LeadStage) => {
    e.preventDefault();
    updatePointer(e.clientX);
    // Booked is read-only, so show the "not allowed" cursor over it.
    e.dataTransfer.dropEffect = stage === 'Booked' ? 'none' : 'move';
  };

  const handleDragEnter = (stage: LeadStage) => {
    setDragOverStage(stage);
  };

  const handleDragLeave = (e: React.DragEvent, stage: LeadStage) => {
    const related = e.relatedTarget as Node | null;
    if (e.currentTarget.contains(related)) return;
    if (dragOverStage === stage) {
      setDragOverStage(null);
    }
  };

  const handleDrop = (e: React.DragEvent, targetStage: LeadStage) => {
    e.preventDefault();
    stopAutoScroll();
    setDragOverStage(null);

    if (targetStage === 'Booked') {
      toast.info('Booked column is view-only. Use the Book button on a lead to book a unit.', {
        duration: 3500,
      });
      setDraggedLeadId(null);
      return;
    }

    const leadId = e.dataTransfer.getData('text/plain') || draggedLeadId;
    if (!leadId) return;

    const lead = leads.find((l) => l.id === leadId);
    if (lead && lead.stage !== targetStage) {
      onStageChange(leadId, targetStage);
      toast.success(`Moved ${lead.first_name} ${lead.last_name} to "${targetStage}"`, {
        duration: 3000,
      });
    }
    setDraggedLeadId(null);
  };

  return (
    <div
      ref={scrollContainerRef}
      onDragOver={(e) => updatePointer(e.clientX)}
      onDrop={() => stopAutoScroll()}
      className={`flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-6 pt-2 select-none -mx-4 px-4 sm:mx-0 sm:px-1 ${
        draggedLeadId ? 'cursor-grabbing' : ''
      }`}
    >
      {LEAD_STAGES.map((stage) => {
        const stageLeads = getLeadsByStage(stage);
        const isBooked = stage === 'Booked';
        const isLost = stage === 'Lost';
        const isOver = dragOverStage === stage && !isBooked;

        return (
          <div
            key={stage}
            onDragOver={(e) => handleColumnDragOver(e, stage)}
            onDragEnter={() => handleDragEnter(stage)}
            onDragLeave={(e) => handleDragLeave(e, stage)}
            onDrop={(e) => handleDrop(e, stage)}
            className={`flex-shrink-0 w-[85vw] max-w-80 sm:w-80 rounded-xl border-2 p-3 flex flex-col snap-start transition-all duration-200 ${
              isOver
                ? 'bg-primary/5 border-primary ring-2 ring-primary/30 scale-[1.01]'
                : isBooked && draggedLeadId
                ? 'bg-muted/20 border-border opacity-70'
                : 'bg-muted/40 border-border'
            }`}
          >
            {/* Stage Column Header */}
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-border/60">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isBooked
                      ? 'bg-emerald-500'
                      : isLost
                      ? 'bg-muted-foreground'
                      : stage === 'Interested'
                      ? 'bg-amber-500'
                      : 'bg-primary'
                  }`}
                />
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {stage}
                </h3>
              </div>
              <Badge
                variant="secondary"
                className="text-[11px] font-semibold h-5 px-1.5 bg-background text-foreground border border-border"
              >
                {stageLeads.length}
              </Badge>
            </div>

            {/* Drop Target Hint */}
            {isOver && (
              <div className="mb-2 py-1.5 px-3 rounded-lg border border-dashed border-primary bg-primary/10 text-center text-xs text-primary font-medium animate-pulse">
                Drop to move to {stage}
              </div>
            )}
            {isBooked && draggedLeadId && (
              <div className="mb-2 py-1.5 px-3 rounded-lg border border-dashed border-border bg-muted/60 text-center text-[11px] text-muted-foreground font-medium">
                View only — use the Book button
              </div>
            )}

            {/* Cards List */}
            <div className="space-y-2.5 flex-1 overflow-y-auto no-scrollbar max-h-[60vh] sm:max-h-[calc(100vh-280px)] pr-1 sm:pr-2.5">
              {stageLeads.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground italic border border-dashed border-border/60 rounded-lg">
                  Drag leads here
                </div>
              ) : (
                stageLeads.map((lead) => {
                  const isDragging = draggedLeadId === lead.id;

                  return (
                    <Card
                      key={lead.id}
                      draggable={stage !== 'Booked'}
                      onDragStart={(e) => handleDragStart(e, lead)}
                      onDrag={(e) => updatePointer(e.clientX)}
                      onDragEnd={handleDragEnd}
                      title={
                        stage === 'Booked'
                          ? 'Booked leads are view-only. Cancel the booking from the Bookings page to release the unit.'
                          : undefined
                      }
                      className={`border-border/80 shadow-2xs hover:shadow-sm transition-all duration-150 bg-card group relative ${
                        isBooked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
                      } ${isDragging ? 'opacity-40 ring-2 ring-primary scale-[0.98]' : ''}`}
                    >
                      <CardContent className="p-3.5 space-y-2.5">
                        {/* Drag Handle & Lead Title */}
                        <div className="flex items-start justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isBooked ? (
                              <Lock className="h-3.5 w-3.5 text-muted-foreground/50 shrink-0" />
                            ) : (
                              <GripVertical className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0 group-hover:text-muted-foreground transition-colors" />
                            )}
                            <Link
                              href={`/leads/${lead.id}`}
                              className="font-semibold text-sm text-foreground hover:text-primary transition truncate"
                            >
                              {lead.first_name} {lead.last_name}
                            </Link>
                          </div>
                          {lead.preferred_type && (
                            <Badge
                              variant="outline"
                              className="text-[9px] font-medium border-border/80 bg-muted/50 text-foreground shrink-0"
                            >
                              {lead.preferred_type}
                            </Badge>
                          )}
                        </div>

                        {/* Contact & Budget Info */}
                        <div className="space-y-1 text-xs text-muted-foreground">
                          <div className="flex items-center gap-1.5">
                            <Phone className="h-3 w-3 shrink-0" />
                            <span className="truncate">{lead.phone}</span>
                          </div>
                          {lead.email && (
                            <div className="flex items-center gap-1.5">
                              <Mail className="h-3 w-3 shrink-0" />
                              <span className="truncate">{lead.email}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 text-foreground font-medium pt-1">
                            <DollarSign className="h-3 w-3 shrink-0 text-emerald-600" />
                            <span>
                              ${(lead.budget_min / 1000).toFixed(0)}k - $
                              {(lead.budget_max / 1000).toFixed(0)}k
                            </span>
                          </div>
                        </div>

                        {/* Assigned Rep & Source */}
                        <div className="flex items-center justify-between pt-1 border-t border-border/60 text-[11px] text-muted-foreground">
                          <div className="flex items-center gap-1">
                            <User className="h-3 w-3 text-muted-foreground" />
                            <span className="truncate max-w-[110px]">
                              {lead.assigned_profile?.full_name?.split(' ')[0] || 'Unassigned'}
                            </span>
                          </div>
                          <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground font-medium">
                            {lead.source}
                          </span>
                        </div>

                        {/* Quick Action Buttons */}
                        <div className="pt-2 flex items-center justify-between gap-1.5 border-t border-border/60">
                          <Link href={`/leads/${lead.id}`} className="text-xs text-primary hover:underline font-medium">
                            Notes
                          </Link>

                          <div className="flex items-center gap-1">
                            {stage !== 'Booked' && stage !== 'Lost' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onBookLead(lead)}
                                className="h-7 text-[11px] px-2 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                              >
                                <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" />
                                Book
                              </Button>
                            )}

                            {/* Quick Advance Button */}
                            {stage !== 'Booked' && stage !== 'Lost' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  const currentIndex = LEAD_STAGES.indexOf(stage);
                                  if (currentIndex >= 0 && currentIndex < LEAD_STAGES.length - 2) {
                                    onStageChange(lead.id, LEAD_STAGES[currentIndex + 1]);
                                  }
                                }}
                                title="Advance to next pipeline stage"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
