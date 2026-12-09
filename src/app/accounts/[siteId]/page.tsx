'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { ConstructionSite } from '@/lib/types/site-accounts';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { EmptyState } from '@/components/common/EmptyState';
import { LabourTypeManager } from '@/components/accounts/LabourTypeManager';
import { SiteAssignmentManager } from '@/components/accounts/SiteAssignmentManager';
import { AttendanceTab } from '@/components/accounts/AttendanceTab';
import { MaterialTab } from '@/components/accounts/MaterialTab';
import { ExpensesTab } from '@/components/accounts/ExpensesTab';
import { PaymentsTab } from '@/components/accounts/PaymentsTab';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ShieldAlert } from 'lucide-react';

export default function SiteDetailPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = use(params);

  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [site, setSite] = useState<ConstructionSite | null>(null);
  const [authorized, setAuthorized] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const user = (await crmService.refreshCurrentUser()) || crmService.getCurrentUser();
        if (cancelled) return;
        setCurrentUser(user);

        const siteData = await siteAccountsService.getSite(siteId);
        if (cancelled) return;

        if (siteData && user.role === 'site_supervisor') {
          const assignedIds = await siteAccountsService.getAssignedSiteIds(user.id);
          if (cancelled) return;
          if (!assignedIds.includes(siteId)) {
            setSite(null);
            setAuthorized(false);
            return;
          }
        }

        setSite(siteData);
        setAuthorized(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [siteId]);

  if (loading) {
    return (
      <DashboardShell>
        <div className="space-y-5 animate-pulse">
          <div className="h-10 w-64 rounded-xl bg-muted/70" />
          <div className="h-64 rounded-[20px] bg-card shadow-card" />
        </div>
      </DashboardShell>
    );
  }

  // Access-control gate: a site_supervisor who is not assigned to this site
  // (or any user navigating to a site that doesn't exist) never sees the
  // tabs shell or any site data below this point.
  if (!site || !authorized) {
    return (
      <DashboardShell title="Site Accounts">
        <EmptyState
          icon={ShieldAlert}
          title={!authorized ? 'Not authorized' : 'Site not found'}
          description={
            !authorized
              ? 'You are not assigned to this site, so its accounts are not available to you.'
              : 'This construction site does not exist or may have been removed.'
          }
          action={
            <Link href="/accounts">
              <Button variant="outline" size="sm" className="text-xs flex items-center gap-1.5">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Site Accounts
              </Button>
            </Link>
          }
        />
      </DashboardShell>
    );
  }

  const isAdmin = currentUser?.role === 'admin';
  const showPayments = currentUser?.role !== 'site_supervisor';

  const headerActions = (
    <Link href="/accounts">
      <Button variant="outline" size="sm" className="h-8 text-xs flex items-center gap-1.5 whitespace-nowrap">
        <ArrowLeft className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Back to Site Accounts</span><span className="sm:hidden">Back</span>
      </Button>
    </Link>
  );

  return (
    <DashboardShell
      title={site.name}
      subtitle={[site.location, site.client_name].filter(Boolean).join(' • ') || undefined}
      actionButton={headerActions}
    >
      <div className="space-y-5 sm:space-y-6">
        <div className="flex items-center gap-3">
          <Badge
            variant={site.status === 'Active' ? 'default' : 'secondary'}
            className="text-[10px] uppercase"
          >
            {site.status}
          </Badge>
        </div>

        <Tabs defaultValue="attendance">
          <TabsList>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            <TabsTrigger value="material">Material</TabsTrigger>
            <TabsTrigger value="expenses">Expenses</TabsTrigger>
            {showPayments && <TabsTrigger value="payments">Payments</TabsTrigger>}
          </TabsList>

          <TabsContent value="attendance">
            {currentUser && (
              <AttendanceTab siteId={siteId} currentUserId={currentUser.id} isAdmin={isAdmin} />
            )}
          </TabsContent>

          <TabsContent value="material">
            {currentUser && (
              <MaterialTab siteId={siteId} currentUserId={currentUser.id} isAdmin={isAdmin} />
            )}
          </TabsContent>

          <TabsContent value="expenses">
            {currentUser && (
              <ExpensesTab siteId={siteId} currentUserId={currentUser.id} isAdmin={isAdmin} />
            )}
          </TabsContent>

          {showPayments && (
            <TabsContent value="payments">
              {currentUser && (
                <PaymentsTab siteId={siteId} currentUserId={currentUser.id} isAdmin={isAdmin} />
              )}
            </TabsContent>
          )}
        </Tabs>

        {isAdmin && (
          <div className="space-y-4 pt-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Settings
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <LabourTypeManager siteId={siteId} />
              <SiteAssignmentManager siteId={siteId} />
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
