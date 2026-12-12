'use client';

import { Spinner } from '@/components/ui/skeleton';
import React, { useState, useEffect } from 'react';
import { Lead, LeadStage, LeadSource, LEAD_STAGES, LEAD_SOURCES, Profile } from '@/lib/types/crm';
import { crmService } from '@/lib/crm-service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { UserPlus, UserCheck, StickyNote } from 'lucide-react';

interface LeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (lead: Lead) => void;
}

export function LeadModal({ isOpen, onClose, onSuccess }: LeadModalProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [clientNotes, setClientNotes] = useState('');
  const [budgetMin, setBudgetMin] = useState('300000');
  const [budgetMax, setBudgetMax] = useState('600000');
  const [preferredType, setPreferredType] = useState('2BHK');
  const [source, setSource] = useState<LeadSource>('Website');
  const [stage, setStage] = useState<LeadStage>('New');
  const [assignedTo, setAssignedTo] = useState<string>('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profilesLoaded, setProfilesLoaded] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      crmService.getAllProfiles().then((allProfiles) => {
        setProfiles(allProfiles);
        const defaultRep = allProfiles.find((p) => p.role === 'sales_rep') || allProfiles[0];
        if (defaultRep) setAssignedTo(defaultRep.id);
      }).finally(() => setProfilesLoaded(true));
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName || !lastName || !phone) {
      toast.error('First name, last name, and phone are required.');
      return;
    }

    setLoading(true);
    try {
      const created = await crmService.createLead({
        first_name: firstName,
        last_name: lastName,
        email: email || null,
        phone,
        company: null,
        client_notes: clientNotes.trim() || null,
        budget_min: parseFloat(budgetMin) || 0,
        budget_max: parseFloat(budgetMax) || 0,
        preferred_type: preferredType,
        source,
        stage,
        assigned_to: assignedTo || null,
      });

      toast.success(`Lead ${created.first_name} ${created.last_name} created successfully!`);
      // Reset form
      setFirstName('');
      setLastName('');
      setEmail('');
      setPhone('');
      setClientNotes('');
      if (onSuccess) onSuccess(created);
      onClose();
    } catch {
      toast.error('Failed to create lead.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[720px] w-[calc(100vw-2rem)] max-h-[92dvh] overflow-y-auto sm:max-h-none sm:overflow-y-visible p-4 sm:p-6 bg-card text-card-foreground border-border">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-xl font-bold text-foreground">Add New Lead</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Register a prospective property buyer into the sales pipeline.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 pt-2">
          {/* Name & Phone Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="firstName" className="text-xs font-semibold text-foreground">
                First Name *
              </Label>
              <Input
                id="firstName"
                required
                className="h-10"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. Jonathan"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName" className="text-xs font-semibold text-foreground">
                Last Name *
              </Label>
              <Input
                id="lastName"
                required
                className="h-10"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Reynolds"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone" className="text-xs font-semibold text-foreground">
                Phone Number *
              </Label>
              <Input
                id="phone"
                required
                className="h-10"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
              />
            </div>
          </div>

          {/* Email & Budget Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold text-foreground">
                Email Address
              </Label>
              <Input
                id="email"
                type="email"
                className="h-10"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@domain.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="budgetMin" className="text-xs font-semibold text-foreground">
                Min Budget (₹)
              </Label>
              <Input
                id="budgetMin"
                type="number"
                className="h-10"
                value={budgetMin}
                onChange={(e) => setBudgetMin(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="budgetMax" className="text-xs font-semibold text-foreground">
                Max Budget (₹)
              </Label>
              <Input
                id="budgetMax"
                type="number"
                className="h-10"
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
              />
            </div>
          </div>

          {/* Preferences, Source & Stage Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Preferred Unit Type</Label>
              <Select value={preferredType} onValueChange={(val) => val && setPreferredType(val)}>
                <SelectTrigger size="lg" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1BHK">1BHK</SelectItem>
                  <SelectItem value="2BHK">2BHK</SelectItem>
                  <SelectItem value="3BHK">3BHK</SelectItem>
                  <SelectItem value="4BHK">4BHK</SelectItem>
                  <SelectItem value="Penthouse">Penthouse</SelectItem>
                  <SelectItem value="Villa">Villa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Lead Source</Label>
              <Select value={source} onValueChange={(val) => val && setSource(val as LeadSource)}>
                <SelectTrigger size="lg" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAD_SOURCES.map((src) => (
                    <SelectItem key={src} value={src}>
                      {src}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Pipeline Stage</Label>
              <Select value={stage} onValueChange={(val) => val && setStage(val as LeadStage)}>
                <SelectTrigger size="lg" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAD_STAGES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Sales Rep & Client Notes Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1">
                <UserCheck className="h-3.5 w-3.5 text-muted-foreground" />
                Assign Sales Rep
              </Label>
              <Select value={assignedTo} onValueChange={(val) => val && setAssignedTo(val)} disabled={!profilesLoaded}>
                <SelectTrigger size="lg" className="w-full">
                  <SelectValue placeholder="Select sales rep...">
                    {(val: string) => {
                      if (!profilesLoaded) return <span className="flex items-center gap-2 text-muted-foreground"><Spinner />Loading team…</span>;
                      const p = profiles.find((profile) => profile.id === val);
                      return p ? `${p.full_name} (${p.role === 'admin' ? 'Admin' : 'Rep'})` : 'Select sales rep...';
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {profiles.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name} ({p.role === 'admin' ? 'Admin' : 'Rep'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="clientNotes" className="text-xs font-semibold text-foreground flex items-center gap-1">
                <StickyNote className="h-3.5 w-3.5 text-muted-foreground" />
                Client Notes
              </Label>
              <Textarea
                id="clientNotes"
                value={clientNotes}
                onChange={(e) => setClientNotes(e.target.value)}
                placeholder="e.g. Looking for a 3BHK corner unit, prefers high floor, budget flexible for park facing..."
                rows={2}
                className="text-sm"
              />
              <p className="text-[11px] text-muted-foreground">
                This note will be shown on the client profile page.
              </p>
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? <><Spinner />Creating...</> : 'Save Lead'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
