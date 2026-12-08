'use client';

import React, { useState, useEffect, use } from 'react';
import { Lead, LeadNote, LeadStage, LEAD_STAGES, Profile, ActivityType, ACTIVITY_TYPES } from '@/lib/types/crm';
import { crmService } from '@/lib/crm-service';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { StageBadge } from '@/components/leads/StageBadge';
import { PipelineProgress } from '@/components/leads/PipelineProgress';
import { ActivityTimeline } from '@/components/leads/ActivityTimeline';
import { BookingModal } from '@/components/bookings/BookingModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/common/DatePicker';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Phone,
  Mail,
  IndianRupee,
  Calendar,
  Clock,
  ArrowLeft,
  CheckCircle2,
  Send,
  Building,
  UserCheck,
  History,
  StickyNote,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

export default function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const leadId = resolvedParams.id;

  const [lead, setLead] = useState<(Lead & { notes: LeadNote[] }) | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [noteText, setNoteText] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [activityType, setActivityType] = useState<ActivityType>('Call');
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [reschedulingNoteId, setReschedulingNoteId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  useEffect(() => {
    loadLeadData();
    crmService.getAllProfiles().then(setProfiles);
  }, [leadId]);

  const loadLeadData = async () => {
    const data = await crmService.getLeadById(leadId);
    setLead(data);
  };

  const handleStageChange = async (newStage: LeadStage) => {
    if (!lead) return;
    const previousStage = lead.stage;
    setLead({ ...lead, stage: newStage });
    try {
      await crmService.updateLeadStage(lead.id, newStage);
      toast.success(`Pipeline stage updated to ${newStage}`);
      loadLeadData();
    } catch {
      setLead((prev) => (prev ? { ...prev, stage: previousStage } : prev));
      toast.error('Failed to update pipeline stage.');
    }
  };

  const handleAssignChange = async (repId: string) => {
    if (!lead) return;
    await crmService.assignLead(lead.id, repId);
    toast.success('Assigned sales representative updated.');
    loadLeadData();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || !lead) return;

    setSavingNote(true);
    try {
      await crmService.addLeadNote(
        lead.id,
        noteText,
        followUpDate ? new Date(followUpDate).toISOString() : undefined,
        activityType
      );
      toast.success('Note & follow-up saved to timeline.');
      setNoteText('');
      setFollowUpDate('');
      loadLeadData();
    } catch {
      toast.error('Failed to save note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleCompleteFollowUp = async (noteId: string) => {
    setActionLoadingId(noteId);
    try {
      await crmService.completeFollowUp(noteId);
      toast.success('Follow-up marked as completed.');
      loadLeadData();
    } catch {
      toast.error('Failed to update follow-up.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleStartReschedule = (noteId: string, currentDate?: string | null) => {
    setReschedulingNoteId(noteId);
    setRescheduleDate(currentDate ? new Date(currentDate).toISOString().slice(0, 10) : '');
  };

  const handleConfirmReschedule = async (noteId: string) => {
    if (!rescheduleDate) {
      toast.error('Pick a new follow-up date first.');
      return;
    }
    setActionLoadingId(noteId);
    try {
      await crmService.rescheduleFollowUp(noteId, new Date(rescheduleDate).toISOString());
      toast.success('Follow-up rescheduled.');
      setReschedulingNoteId(null);
      setRescheduleDate('');
      loadLeadData();
    } catch {
      toast.error('Failed to reschedule follow-up.');
    } finally {
      setActionLoadingId(null);
    }
  };

  if (!lead) {
    return (
      <DashboardShell>
        <div className="space-y-5 animate-pulse">
          <div className="h-10 w-64 rounded-xl bg-muted/70" />
          <div className="grid gap-4 grid-cols-1 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <div className="h-40 rounded-[20px] bg-card shadow-card" />
              <div className="h-56 rounded-[20px] bg-card shadow-card" />
            </div>
            <div className="h-72 rounded-[20px] bg-card shadow-card" />
          </div>
        </div>
      </DashboardShell>
    );
  }

  const headerActions = (
    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
      <Link href="/leads">
        <Button variant="outline" size="sm" className="h-8 text-xs flex items-center gap-1.5 whitespace-nowrap">
          <ArrowLeft className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Back to Leads</span><span className="sm:hidden">Back</span>
        </Button>
      </Link>
      {lead.stage !== 'Booked' && lead.stage !== 'Lost' && (
        <Button
          size="sm"
          onClick={() => setIsBookingModalOpen(true)}
          className="h-8 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Book Unit
        </Button>
      )}
    </div>
  );

  return (
    <DashboardShell
      title={`${lead.first_name} ${lead.last_name}`}
      subtitle={`Lead Profile • Registered ${new Date(lead.created_at).toLocaleDateString()}`}
      actionButton={headerActions}
    >
      <div className="space-y-5 sm:space-y-6">
        {/* Top Status Strip */}
        <div className="flex flex-col gap-3 p-4 rounded-lg bg-card border border-border shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 flex-wrap min-w-0">
              <StageBadge stage={lead.stage} />
              <span className="text-xs text-muted-foreground">
                Interested in <strong className="text-foreground">{lead.preferred_type || 'Any Unit'}</strong>
              </span>
            </div>

            <div className="text-xs text-muted-foreground truncate">
              Lead ID: <code className="font-mono text-[11px] bg-muted px-1.5 py-0.5 rounded break-all">{lead.id}</code>
            </div>
          </div>
          <PipelineProgress stage={lead.stage} />
        </div>

        {/* 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-start">
          {/* Left Column: Lead Overview Card (sticky so it stays in view while the right column scrolls) */}
          <div className="space-y-6 lg:sticky lg:top-24">
            <Card className="shadow-2xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Prospect Specifications
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                {/* Contact Info */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" />
                    <span className="font-mono font-medium text-foreground">{lead.phone}</span>
                  </div>
                  {lead.email && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="h-3.5 w-3.5" />
                      <span className="text-foreground">{lead.email}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <IndianRupee className="h-3.5 w-3.5 text-success" />
                    <span>
                      Budget: <strong>₹{lead.budget_min.toLocaleString('en-IN')}</strong> – <strong>₹{lead.budget_max.toLocaleString('en-IN')}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Building className="h-3.5 w-3.5" />
                    <span>Preference: <strong>{lead.preferred_type || 'Open'}</strong></span>
                  </div>
                </div>

                {/* Source */}
                <div className="pt-3 border-t border-border/60 flex justify-between items-center text-xs">
                  <span className="text-muted-foreground">Source:</span>
                  <span className="font-medium bg-muted px-2 py-0.5 rounded text-foreground">
                    {lead.source}
                  </span>
                </div>

                {/* Stage Selection */}
                <div className="pt-3 border-t border-border/60 space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">Current Pipeline Stage</Label>
                  <Select
                    value={lead.stage}
                    onValueChange={(val) => val && handleStageChange(val as LeadStage)}
                    disabled={lead.stage === 'Booked'}
                  >
                    <SelectTrigger className="w-full text-xs h-8 bg-muted/30">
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
                  {lead.stage === 'Booked' && (
                    <p className="text-[11px] text-muted-foreground">
                      Booked stage is locked. Cancel the booking from the Bookings page to release the unit.
                    </p>
                  )}
                </div>

                {/* Assigned Rep Reassignment */}
                <div className="pt-3 border-t border-border/60 space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground flex items-center gap-1">
                    <UserCheck className="h-3.5 w-3.5" />
                    Assigned Sales Representative
                  </Label>
                  <Select
                    value={lead.assigned_to || ''}
                    onValueChange={(val) => val && handleAssignChange(val)}
                  >
                    <SelectTrigger className="w-full text-xs h-8 bg-muted/30">
                      <SelectValue placeholder="Unassigned">
                        {(val: string) => {
                          const p = profiles.find((profile) => profile.id === val);
                          return p ? `${p.full_name} (${p.role === 'admin' ? 'Admin' : 'Rep'})` : 'Unassigned';
                        }}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {profiles.map((p) => (
                        <SelectItem key={p.id} value={p.id} className="text-xs">
                          {p.full_name} ({p.role === 'admin' ? 'Admin' : 'Rep'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Interaction Timeline & Notes */}
          <div className="lg:col-span-2 space-y-6">
            {/* Client Notes captured while adding the lead */}
            <Card className="shadow-2xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <StickyNote className="h-3.5 w-3.5" />
                  Client Notes
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                {lead.client_notes ? (
                  <p className="text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                    {lead.client_notes}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground italic">
                    No client notes added for this lead.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Add Note Card */}
            <Card className="shadow-2xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  Log Note & Schedule Follow-Up
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <form onSubmit={handleAddNote} className="space-y-3">
                  <Input
                    required
                    placeholder="e.g. Conducted site visit today. Client requested high floor corner unit..."
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    className="text-xs bg-muted/30"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Label className="text-xs font-medium text-muted-foreground">Activity:</Label>
                      <Select value={activityType} onValueChange={(val) => val && setActivityType(val as ActivityType)}>
                        <SelectTrigger className="w-auto text-xs h-8 bg-muted/30 min-w-[110px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ACTIVITY_TYPES.map((t) => (
                            <SelectItem key={t} value={t} className="text-xs">
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        Next Follow-Up:
                      </Label>
                      <DatePicker value={followUpDate} onChange={setFollowUpDate} placeholder="Pick a date" className="h-8" />
                    </div>

                    <Button
                      type="submit"
                      disabled={savingNote || !noteText.trim()}
                      size="sm"
                      className="h-8 text-xs font-medium flex items-center gap-1.5"
                    >
                      <Send className="h-3 w-3" />
                      {savingNote ? 'Posting...' : 'Save Note'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Activity Timeline: full-width below the grid so it has room to breathe instead of being squeezed into the right column */}
        <Card className="shadow-2xs">
          <CardHeader className="pb-3 border-b border-border/60">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <History className="h-3.5 w-3.5" />
              Activity Timeline ({lead.notes.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <ActivityTimeline
              notes={lead.notes}
              reschedulingNoteId={reschedulingNoteId}
              rescheduleDate={rescheduleDate}
              actionLoadingId={actionLoadingId}
              onRescheduleDateChange={setRescheduleDate}
              onCompleteFollowUp={handleCompleteFollowUp}
              onStartReschedule={handleStartReschedule}
              onConfirmReschedule={handleConfirmReschedule}
              onCancelReschedule={() => setReschedulingNoteId(null)}
            />
          </CardContent>
        </Card>
      </div>

      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        defaultLeadId={lead.id}
        onBookingSuccess={() => loadLeadData()}
      />
    </DashboardShell>
  );
}
