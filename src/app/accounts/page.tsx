'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { ConstructionSite, SiteTotals } from '@/lib/types/site-accounts';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { EmptyState } from '@/components/common/EmptyState';
import { SiteCard } from '@/components/accounts/SiteCard';
import { CreateSiteDialog } from '@/components/accounts/CreateSiteDialog';
import { Button } from '@/components/ui/button';
import { Wallet, Plus, FileBarChart } from 'lucide-react';

interface SiteWithTotals {
  site: ConstructionSite;
  totals: SiteTotals;
}

export default function AccountsPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [sitesWithTotals, setSitesWithTotals] = useState<SiteWithTotals[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const user = (await crmService.refreshCurrentUser()) || crmService.getCurrentUser();
      setCurrentUser(user);

      let sites = await siteAccountsService.getSites();

      if (user.role === 'site_supervisor') {
        const assignedIds = await siteAccountsService.getAssignedSiteIds(user.id);
        const assignedSet = new Set(assignedIds);
        sites = sites.filter((site) => assignedSet.has(site.id));
      }

      const totalsList = await Promise.all(
        sites.map((site) => siteAccountsService.getSiteTotals(site.id))
      );

      setSitesWithTotals(sites.map((site, idx) => ({ site, totals: totalsList[idx] })));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
    const handleUserChange = () => loadAccounts();
    window.addEventListener('crm-user-changed', handleUserChange);
    return () => window.removeEventListener('crm-user-changed', handleUserChange);
  }, [loadAccounts]);

  const handleCreated = (site: ConstructionSite) => {
    setSitesWithTotals((prev) => [
      { site, totals: { totalLabour: 0, totalMaterial: 0, totalExpenses: 0, totalReceived: 0, profitLoss: 0 } },
      ...prev,
    ]);
  };

  const isAdmin = currentUser?.role === 'admin';

  if (loading) {
    return (
      <DashboardShell title="Site Accounts">
        <div className="p-12 text-center text-xs text-muted-foreground">Loading sites...</div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      title="Site Accounts"
      subtitle="Track labour, materials, expenses, and client payments per site."
      actionButton={
        isAdmin ? (
          <div className="flex items-center gap-2">
            <Link href="/accounts/reports">
              <Button variant="outline" size="sm" className="text-xs font-semibold flex items-center gap-1.5">
                <FileBarChart className="h-3.5 w-3.5" />
                View Overall Report
              </Button>
            </Link>
            <Button
              size="sm"
              className="text-xs font-semibold flex items-center gap-1.5"
              onClick={() => setIsCreateOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              New Site
            </Button>
          </div>
        ) : undefined
      }
    >
      {isAdmin && (
        <CreateSiteDialog
          open={isCreateOpen}
          onOpenChange={setIsCreateOpen}
          onCreated={handleCreated}
        />
      )}

      {sitesWithTotals.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No sites yet"
          description={
            isAdmin
              ? 'Create your first construction site to start tracking its accounts.'
              : 'You have not been assigned to any sites yet.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sitesWithTotals.map(({ site, totals }) => (
            <SiteCard
              key={site.id}
              site={site}
              totals={totals}
              role={currentUser!.role}
            />
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
