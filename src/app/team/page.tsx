'use client';

import { Spinner } from '@/components/ui/skeleton';
import { ListSkeleton } from '@/components/common/Skeletons';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import React, { useState, useEffect, useCallback } from 'react';
import { crmService } from '@/lib/crm-service';
import { Profile, UserRole } from '@/lib/types/crm';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Shield, UserCheck, HardHat, UserPlus, Trash2, KeyRound, Copy, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';

export default function TeamPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('sales_rep');
  const [inviting, setInviting] = useState(false);
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    const [user, allProfiles] = await Promise.all([
      Promise.resolve(crmService.getCurrentUser()),
      crmService.getAllProfiles(),
    ]);
    setCurrentUser(user);
    setProfiles(allProfiles);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTeam();
    const handleUserChange = () => loadTeam();
    window.addEventListener('crm-user-changed', handleUserChange);
    return () => window.removeEventListener('crm-user-changed', handleUserChange);
  }, [loadTeam]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    try {
      const res = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail, fullName: inviteName, role: inviteRole }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to invite employee.');

      setIsInviteOpen(false);
      setShowPassword(false);
      setCredentials({ email: inviteEmail, password: json.temporaryPassword });
      setInviteName('');
      setInviteEmail('');
      setInviteRole('sales_rep');
      loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to invite employee.');
    } finally {
      setInviting(false);
    }
  };

  const handleResetPassword = async (profile: Profile) => {
    if (!confirm(`Generate a new temporary password for ${profile.full_name}?`)) return;
    try {
      const res = await fetch(`/api/admin/employees/${profile.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetPassword: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to reset password.');
      setShowPassword(false);
      setCredentials({ email: profile.email, password: json.temporaryPassword });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset password.');
    }
  };

  const handleCopyCredentials = () => {
    if (!credentials) return;
    navigator.clipboard.writeText(`Email: ${credentials.email}\nPassword: ${credentials.password}`);
    toast.success('Copied to clipboard.');
  };

  const handleRemove = async (profile: Profile) => {
    if (!confirm(`Remove ${profile.full_name} from the team? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/admin/employees/${profile.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to remove employee.');
      toast.success(`${profile.full_name} was removed.`);
      loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove employee.');
    }
  };

  if (loading) {
    return (
      <DashboardShell title="Team Management">
        <LoadingRegion label="Loading team" className="overflow-hidden rounded-[20px] bg-card shadow-card">
          <div className="space-y-2 border-b border-border/60 p-5">
            <Skeleton className="h-5 w-40 rounded" />
            <Skeleton className="h-3 w-72 max-w-full rounded" />
          </div>
          <ListSkeleton rows={5} />
        </LoadingRegion>
      </DashboardShell>
    );
  }

  if (currentUser?.role !== 'admin') {
    return (
      <DashboardShell title="Team Management">
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            Only administrators can manage the team.
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      title="Team Management"
      subtitle="Invite employees, assign roles, and manage access."
      actionButton={
        <Button
          size="sm"
          className="text-xs font-semibold flex items-center gap-1.5"
          onClick={() => setIsInviteOpen(true)}
        >
          <UserPlus className="h-3.5 w-3.5" />
          Invite Employee
        </Button>
      }
    >
      <Dialog open={isInviteOpen} onOpenChange={setIsInviteOpen}>
        <DialogContent>
            <DialogHeader>
              <DialogTitle>Invite a new employee</DialogTitle>
              <DialogDescription>
                A temporary password will be generated for you to share with them directly.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleInvite} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="inviteName" className="text-xs font-semibold">Full Name *</Label>
                <Input
                  id="inviteName"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Jordan Lee"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inviteEmail" className="text-xs font-semibold">Email *</Label>
                <Input
                  id="inviteEmail"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="jordan@realstate.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Role *</Label>
                <Select value={inviteRole} onValueChange={(val) => val && setInviteRole(val as UserRole)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sales_rep">Sales Representative</SelectItem>
                    <SelectItem value="admin">Administrator</SelectItem>
                    <SelectItem value="site_supervisor">Site Supervisor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={inviting} className="text-xs font-semibold">
                  {inviting ? <><Spinner />Sending invite...</> : 'Send Invite'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
      </Dialog>

      <Dialog open={!!credentials} onOpenChange={(open) => !open && setCredentials(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share these credentials</DialogTitle>
            <DialogDescription>
              Send this password to the employee yourself (chat, in person). It won&apos;t be shown again.
            </DialogDescription>
          </DialogHeader>
          {credentials && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Email</Label>
                <Input readOnly value={credentials.email} className="text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Temporary Password</Label>
                <div className="relative">
                  <Input
                    readOnly
                    type={showPassword ? 'text' : 'password'}
                    value={credentials.password}
                    className="text-xs pr-9 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={handleCopyCredentials}
                className="w-full text-xs font-semibold flex items-center gap-1.5"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Email & Password
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button type="button" onClick={() => setCredentials(null)} className="text-xs font-semibold">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-bold">Employees ({profiles.length})</CardTitle>
          <CardDescription className="text-xs">
            Admins have full access. Sales reps can manage their own leads and bookings.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border/60">
          {profiles.map((profile) => (
            <div key={profile.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted shrink-0">
                  {profile.role === 'admin' ? (
                    <Shield className="h-4 w-4 text-foreground" />
                  ) : profile.role === 'site_supervisor' ? (
                    <HardHat className="h-4 w-4 text-foreground" />
                  ) : (
                    <UserCheck className="h-4 w-4 text-foreground" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-foreground truncate">{profile.full_name}</div>
                  <div className="text-xs text-muted-foreground truncate">{profile.email}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant={profile.role === 'admin' ? 'default' : 'secondary'} className="text-[10px] uppercase">
                  {profile.role === 'admin'
                    ? 'Admin'
                    : profile.role === 'site_supervisor'
                      ? 'Site Supervisor'
                      : 'Sales Rep'}
                </Badge>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => handleResetPassword(profile)}
                  title="Generate new temporary password"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                </Button>
                {profile.id !== currentUser.id && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleRemove(profile)}
                    title="Remove employee"
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </DashboardShell>
  );
}
