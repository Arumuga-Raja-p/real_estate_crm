'use client';

import { Spinner } from '@/components/ui/skeleton';
import React, { useState } from 'react';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { ConstructionSite } from '@/lib/types/site-accounts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

interface CreateSiteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (site: ConstructionSite) => void;
}

export function CreateSiteDialog({ open, onOpenChange, onCreated }: CreateSiteDialogProps) {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [clientName, setClientName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setName('');
    setLocation('');
    setClientName('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const site = await siteAccountsService.createSite({
        name,
        location: location || null,
        client_name: clientName || null,
      });
      toast.success('Site created.');
      resetForm();
      onOpenChange(false);
      onCreated(site);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create site.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a new site</DialogTitle>
          <DialogDescription>
            Add a construction site to start tracking labour, materials, expenses, and client payments.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="siteName" className="text-xs font-semibold">Site Name *</Label>
            <Input
              id="siteName"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Greenfield Residency"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="siteLocation" className="text-xs font-semibold">Location</Label>
            <Input
              id="siteLocation"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Coimbatore"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="siteClientName" className="text-xs font-semibold">Client Name</Label>
            <Input
              id="siteClientName"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Rajesh Kumar"
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={submitting} className="text-xs font-semibold">
              {submitting ? <><Spinner />Creating...</> : 'Create Site'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
