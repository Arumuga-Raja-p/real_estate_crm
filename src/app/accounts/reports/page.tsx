'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { ConstructionSite, SiteTotals } from '@/lib/types/site-accounts';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { EmptyState } from '@/components/common/EmptyState';
import {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { ShieldAlert, FileBarChart } from 'lucide-react';

interface SiteWithTotals {
  site: ConstructionSite;
  totals: SiteTotals;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export default function OverallReportsPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [sitesWithTotals, setSitesWithTotals] = useState<SiteWithTotals[]>([]);
  const [loading, setLoading] = useState(true);
  const currentUserRef = useRef<Profile | null>(null);

  // Fetches the cross-site totals for an admin user. Shared by the initial
  // load and the crm-user-changed handler, so re-fetching only happens when
  // the resolved user actually changed.
  const loadTotalsForUser = useCallback(async (user: Profile) => {
    if (user.role !== 'admin') {
      setSitesWithTotals([]);
      return;
    }

    const sites = await siteAccountsService.getSites();
    const totalsBySite = await siteAccountsService.getAllSiteTotals();
    setSitesWithTotals(
      sites.map((site) => ({
        site,
        totals: totalsBySite[site.id] ?? { totalLabour: 0, totalMaterial: 0, totalExpenses: 0, totalReceived: 0, profitLoss: 0 },
      }))
    );
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const user = (await crmService.refreshCurrentUser()) || crmService.getCurrentUser();
      setCurrentUser(user);
      await loadTotalsForUser(user);
    } catch {
      toast.error('Failed to load the overall accounts report.');
    } finally {
      setLoading(false);
    }
  }, [loadTotalsForUser]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    loadReport();

    // Only re-read the already-current user here (no refreshCurrentUser call)
    // — refreshCurrentUser is what dispatches this very event, so calling it
    // again from this handler would loop forever. Re-fetch totals only if the
    // user actually changed (id or role).
    const handleUserChange = () => {
      const user = crmService.getCurrentUser();
      const prev = currentUserRef.current;
      setCurrentUser(user);
      if (user && (!prev || prev.id !== user.id || prev.role !== user.role)) {
        loadTotalsForUser(user).catch(() => toast.error('Failed to load the overall accounts report.'));
      }
    };
    window.addEventListener('crm-user-changed', handleUserChange);
    return () => window.removeEventListener('crm-user-changed', handleUserChange);
  }, [loadReport, loadTotalsForUser]);

  const isAdmin = currentUser?.role === 'admin';

  if (loading) {
    return (
      <DashboardShell title="Overall Accounts Report">
        <div className="p-12 text-center text-xs text-muted-foreground">Loading report...</div>
      </DashboardShell>
    );
  }

  if (!isAdmin) {
    return (
      <DashboardShell title="Overall Accounts Report">
        <EmptyState
          icon={ShieldAlert}
          title="Admin access only"
          description="This cross-site financial report is only available to admins."
        />
      </DashboardShell>
    );
  }

  const totalReceived = sitesWithTotals.reduce((sum, { totals }) => sum + totals.totalReceived, 0);
  const totalSpent = sitesWithTotals.reduce(
    (sum, { totals }) => sum + totals.totalLabour + totals.totalMaterial + totals.totalExpenses,
    0
  );
  const totalProfitLoss = sitesWithTotals.reduce((sum, { totals }) => sum + totals.profitLoss, 0);

  return (
    <DashboardShell
      title="Overall Accounts Report"
      subtitle="Cross-site totals for received payments, spend, and profit or loss."
    >
      {sitesWithTotals.length === 0 ? (
        <EmptyState
          icon={FileBarChart}
          title="No sites yet"
          description="Create a construction site to start tracking its accounts."
        />
      ) : (
        <div className="rounded-lg border border-border/60 shadow-2xs overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Site</TableHead>
                <TableHead className="text-right">Total Received</TableHead>
                <TableHead className="text-right">Total Spent</TableHead>
                <TableHead className="text-right">Profit / Loss</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sitesWithTotals.map(({ site, totals }) => {
                const spent = totals.totalLabour + totals.totalMaterial + totals.totalExpenses;
                return (
                  <TableRow key={site.id}>
                    <TableCell className="font-medium text-foreground">{site.name}</TableCell>
                    <TableCell className="text-right">{formatCurrency(totals.totalReceived)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(spent)}</TableCell>
                    <TableCell
                      className={`text-right font-medium ${
                        totals.profitLoss >= 0 ? 'text-emerald-600' : 'text-red-600'
                      }`}
                    >
                      {formatCurrency(totals.profitLoss)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="font-semibold uppercase tracking-wider text-[11px] text-muted-foreground">
                  Total
                </TableCell>
                <TableCell className="text-right font-semibold text-foreground">
                  {formatCurrency(totalReceived)}
                </TableCell>
                <TableCell className="text-right font-semibold text-foreground">
                  {formatCurrency(totalSpent)}
                </TableCell>
                <TableCell
                  className={`text-right font-semibold ${
                    totalProfitLoss >= 0 ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {formatCurrency(totalProfitLoss)}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      )}
    </DashboardShell>
  );
}
