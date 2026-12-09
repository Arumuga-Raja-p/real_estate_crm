'use client';

import React, { useEffect, useState } from 'react';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { SiteAssignment } from '@/lib/types/site-accounts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';

interface SiteAssignmentManagerProps {
  siteId: string;
}

export function SiteAssignmentManager({ siteId }: SiteAssignmentManagerProps) {
  const [assignments, setAssignments] = useState<SiteAssignment[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [assignmentList, profileList] = await Promise.all([
        siteAccountsService.getSiteAssignments(siteId),
        crmService.getAllProfiles(),
      ]);
      setAssignments(assignmentList);
      setProfiles(profileList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  const profileById = (id: string) => profiles.find((p) => p.id === id);

  const assignedSupervisors = assignments
    .map((a) => profileById(a.user_id))
    .filter((p): p is Profile => Boolean(p));

  const assignedIds = new Set(assignments.map((a) => a.user_id));
  const availableSupervisors = profiles.filter(
    (p) => p.role === 'site_supervisor' && !assignedIds.has(p.id)
  );

  const handleAssign = async () => {
    if (!selectedUserId) return;
    setAssigning(true);
    try {
      await siteAccountsService.assignUserToSite(siteId, selectedUserId);
      toast.success('Supervisor assigned to site.');
      setSelectedUserId('');
      loadData();
    } catch {
      toast.error('Failed to assign supervisor.');
    } finally {
      setAssigning(false);
    }
  };

  const handleRemove = async (userId: string) => {
    setRemovingId(userId);
    try {
      await siteAccountsService.unassignUserFromSite(siteId, userId);
      toast.success('Supervisor removed from site.');
      loadData();
    } catch {
      toast.error('Failed to remove supervisor.');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Card className="shadow-2xs">
      <CardHeader className="pb-3 border-b border-border/60">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">
          Site Assignments
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 space-y-4">
        {loading ? (
          <p className="text-xs text-muted-foreground">Loading assignments...</p>
        ) : assignedSupervisors.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No supervisors assigned yet.</p>
        ) : (
          <div className="space-y-2">
            {assignedSupervisors.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 p-2 rounded-lg bg-muted/30"
              >
                <span className="text-xs font-medium text-foreground truncate">{p.full_name}</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={removingId === p.id}
                  onClick={() => handleRemove(p.id)}
                  className="h-7 px-2 text-[11px] flex items-center gap-1"
                >
                  <X className="h-3 w-3" />
                  Remove
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 border-t border-border/60 flex items-end gap-2 flex-wrap">
          <div className="flex-1 min-w-[160px]">
            <Select value={selectedUserId} onValueChange={(val) => val && setSelectedUserId(val)}>
              <SelectTrigger className="w-full h-8 text-xs bg-muted/30">
                <SelectValue placeholder="Select supervisor to assign" />
              </SelectTrigger>
              <SelectContent>
                {availableSupervisors.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    No unassigned supervisors available.
                  </div>
                ) : (
                  availableSupervisors.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.full_name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
          <Button
            size="sm"
            disabled={assigning || !selectedUserId}
            onClick={handleAssign}
            className="h-8 text-xs font-medium flex items-center gap-1.5"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Assign
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
