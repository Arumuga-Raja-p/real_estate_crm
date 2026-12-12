'use client';

import { hasManageAccess } from '@/lib/permissions';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { ConstructionSite, SiteStatus } from '@/lib/types/site-accounts';
import { formatInrCompact } from '@/lib/site-accounts-format';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { SiteListTable, SiteWithTotals, spentOf } from '@/components/accounts/SiteListTable';
import { CreateSiteDialog } from '@/components/accounts/CreateSiteDialog';
import { EditSiteDialog } from '@/components/accounts/EditSiteDialog';
import { QuickEntryDialog } from '@/components/accounts/QuickEntryDialog';
import { SegmentedControl } from '@/components/accounts/SegmentedControl';
import { SITE_STATUS_LABELS } from '@/components/accounts/SiteStatusChip';
import { AlertCard, PlusIcon, SaLoading, SaTableSkeleton, SearchIcon, Sk } from '@/components/accounts/SaChrome';

type StatusFilter = SiteStatus | 'all';
const EMPTY_TOTALS = { totalLabour: 0, totalMaterial: 0, totalExpenses: 0, totalReceived: 0, profitLoss: 0, lastEntryDate: null };

function Stat({ label, value, tone, last }: { label: string; value: string | null; tone?: string; last?: boolean }) {
  return (
    <div style={{ flex: '1 1 180px', padding: '16px 22px', borderRight: last ? undefined : '1px solid var(--sa-line-2)' }}>
      <div className="sa-muted" style={{ fontSize: 13 }}>{label}</div>
      {value === null ? (
        <Sk w={90} h={22} style={{ marginTop: 6, marginBottom: 2 }} />
      ) : (
        <div className={tone} style={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>{value}</div>
      )}
    </div>
  );
}

export default function AccountsPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [sitesWithTotals, setSitesWithTotals] = useState<SiteWithTotals[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [editing, setEditing] = useState<SiteWithTotals | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const currentUserRef = useRef<Profile | null>(null);

  // Fetches the sites (and their totals) visible to a given user. Shared by
  // the initial load and by the crm-user-changed handler, so re-fetching only
  // happens when the resolved user actually changed.
  const loadSitesForUser = useCallback(async (user: Profile) => {
    let sites = await siteAccountsService.getSites();

    if (user.role === 'site_supervisor') {
      const assignedIds = await siteAccountsService.getAssignedSiteIds(user.id);
      const assignedSet = new Set(assignedIds);
      sites = sites.filter((site) => assignedSet.has(site.id));
    }

    const totalsBySite = await siteAccountsService.getAllSiteTotals();

    setSitesWithTotals(sites.map((site) => ({ site, totals: totalsBySite[site.id] ?? EMPTY_TOTALS })));
  }, []);

  const describeError = (err: unknown) =>
    (err as { code?: string })?.code === 'PGRST205'
      ? 'Site totals need migrations 013 and 014. Run them in the Supabase SQL editor, then try again.'
      : 'The connection to the database dropped. Your entries are safe. Try again, or check your internet connection.';

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const user = (await crmService.refreshCurrentUser()) || crmService.getCurrentUser();
      setCurrentUser(user);
      await loadSitesForUser(user);
      setLoadError(null);
    } catch (err) {
      setLoadError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [loadSitesForUser]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    loadAccounts();

    // Only re-read the already-current user here (no refreshCurrentUser call)
    // — refreshCurrentUser is what dispatches this very event, so calling it
    // again from this handler would loop forever. Re-fetch sites/totals only
    // if the user actually changed (id or role).
    const handleUserChange = () => {
      const user = crmService.getCurrentUser();
      const prev = currentUserRef.current;
      setCurrentUser(user);
      if (user && (!prev || prev.id !== user.id || prev.role !== user.role)) {
        loadSitesForUser(user).catch(() => toast.error('Failed to load sites.'));
      }
    };
    window.addEventListener('crm-user-changed', handleUserChange);
    return () => window.removeEventListener('crm-user-changed', handleUserChange);
  }, [loadAccounts, loadSitesForUser]);

  const handleCreated = (site: ConstructionSite) => {
    setSitesWithTotals((prev) => [{ site, totals: EMPTY_TOTALS }, ...prev]);
  };

  const canManage = hasManageAccess(currentUser?.role);
  const showMoney = currentUser?.role !== 'site_supervisor';

  const activeSites = useMemo(
    () => sitesWithTotals.filter(({ site }) => site.status === 'Active').map(({ site }) => site),
    [sitesWithTotals]
  );

  // After a quick entry, refresh totals in place (no skeleton) so Spent,
  // Net and Last entry update on the row that changed.
  const handleQuickChanged = () => {
    if (!currentUser) return;
    loadSitesForUser(currentUser).catch(() => toast.error('Totals could not be refreshed.'));
  };

  const query = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      sitesWithTotals.filter(({ site }) => {
        if (statusFilter !== 'all' && site.status !== statusFilter) return false;
        if (!query) return true;
        return [site.name, site.location, site.client_name].some((t) => t?.toLowerCase().includes(query));
      }),
    [sitesWithTotals, statusFilter, query]
  );

  const statusOptions = (['all', 'Active', 'On Hold', 'Completed'] as StatusFilter[]).map((value) => ({
    value,
    label: value === 'all' ? 'All' : SITE_STATUS_LABELS[value],
    count: value === 'all' ? sitesWithTotals.length : sitesWithTotals.filter(({ site }) => site.status === value).length,
  }));

  const spentTotal = filtered.reduce((acc, { totals }) => acc + spentOf(totals), 0);
  const receivedTotal = filtered.reduce((acc, { totals }) => acc + totals.totalReceived, 0);
  const netTotal = filtered.reduce((acc, { totals }) => acc + totals.profitLoss, 0);

  const noSitesAtAll = sitesWithTotals.length === 0;
  const emptyBlock = (
    <div style={{ padding: '40px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
      <div style={{ fontWeight: 600 }}>{noSitesAtAll ? 'No sites yet' : 'No sites match'}</div>
      <div className="sa-muted" style={{ fontSize: 13, maxWidth: 420 }}>
        {noSitesAtAll
          ? canManage
            ? 'Create your first construction site to start tracking its accounts.'
            : 'You have not been assigned to any sites yet. Ask an admin to add you to one.'
          : `Nothing matches${query ? ` "${search.trim()}"` : ''}${statusFilter !== 'all' ? ` among ${SITE_STATUS_LABELS[statusFilter].toLowerCase()} sites` : ''}.`}
      </div>
      {noSitesAtAll ? (
        canManage && <button type="button" className="sa-btn pri" onClick={() => setIsCreateOpen(true)}><PlusIcon />New site</button>
      ) : (
        <button type="button" className="sa-btn" onClick={() => { setSearch(''); setStatusFilter('all'); }}>Clear search and filters</button>
      )}
    </div>
  );

  return (
    <DashboardShell
      title="Site Finance Details"
      subtitle={showMoney ? 'What each construction site has cost, and what the client has paid.' : 'What each of your sites has cost so far.'}
    >
      <div className="sa">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {canManage && <button type="button" className="sa-btn" onClick={() => setIsCreateOpen(true)}><PlusIcon />New site</button>}
          <button
            type="button"
            className="sa-btn pri"
            disabled={loading || !currentUser || activeSites.length === 0}
            title={!loading && activeSites.length === 0 ? 'No active sites to add entries to' : undefined}
            onClick={() => setQuickOpen(true)}
          >
            <PlusIcon />Quick entry
          </button>
        </div>

        {quickOpen && currentUser && (
          <QuickEntryDialog
            sites={activeSites}
            currentUser={currentUser}
            onClose={() => setQuickOpen(false)}
            onChanged={handleQuickChanged}
          />
        )}

        {canManage && <CreateSiteDialog open={isCreateOpen} onOpenChange={setIsCreateOpen} onCreated={handleCreated} />}
        {canManage && editing && (
          <EditSiteDialog
            key={editing.site.id}
            site={editing.site}
            totals={editing.totals}
            onClose={() => setEditing(null)}
            onSaved={(updated) => {
              setSitesWithTotals((prev) => prev.map((r) => (r.site.id === updated.id ? { ...r, site: updated } : r)));
              setEditing(null);
            }}
            onDeleted={(siteId) => {
              setSitesWithTotals((prev) => prev.filter((r) => r.site.id !== siteId));
              setEditing(null);
            }}
          />
        )}

        <div className="sa-card" style={{ display: 'flex', flexWrap: 'wrap' }}>
          <Stat label="Spent so far" value={loading ? null : formatInrCompact(spentTotal)} />
          {showMoney && <Stat label="Received from clients" value={loading ? null : formatInrCompact(receivedTotal)} />}
          {showMoney && <Stat label="Net position" value={loading ? null : formatInrCompact(netTotal)} tone={netTotal >= 0 ? 'sa-pos' : 'sa-neg'} />}
          <Stat label="Sites shown" value={loading ? null : String(filtered.length)} last />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ position: 'relative', flex: '0 1 320px', minWidth: 220 }}>
            <SearchIcon />
            <input
              className="sa-inp"
              style={{ paddingLeft: 34 }}
              type="search"
              aria-label="Search sites"
              placeholder="Search by site, place or client"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <SegmentedControl options={statusOptions} value={statusFilter} onChange={setStatusFilter} ariaLabel="Filter by status" />
        </div>

        {loadError ? (
          <AlertCard title="Sites didn't load" text={loadError} onRetry={loadAccounts} />
        ) : loading ? (
          <SaLoading label="Loading sites">
            <SaTableSkeleton columns={showMoney ? [2, 0.8, 2.2, 0.9, 0.9, 0.9, 0.8] : [2.4, 1, 1, 1]} bar={showMoney ? 2 : undefined} rows={7} />
          </SaLoading>
        ) : (
          <SiteListTable rows={filtered} showMoney={showMoney} empty={emptyBlock} onEdit={canManage ? setEditing : undefined} />
        )}
      </div>
    </DashboardShell>
  );
}
