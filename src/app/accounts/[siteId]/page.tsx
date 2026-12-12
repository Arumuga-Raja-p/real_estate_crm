'use client';

import { hasManageAccess } from '@/lib/permissions';
import React, { useCallback, useEffect, useRef, useState, use } from 'react';
import Link from 'next/link';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { ConstructionSite, SiteStatus, SiteTotals } from '@/lib/types/site-accounts';
import { WeekSpend } from '@/lib/site-accounts-period';
import { localTodayIso } from '@/lib/site-accounts-format';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LabourTypeManager } from '@/components/accounts/LabourTypeManager';
import { SiteAssignmentManager } from '@/components/accounts/SiteAssignmentManager';
import { AttendanceRoll } from '@/components/accounts/AttendanceRoll';
import { SiteOverview } from '@/components/accounts/SiteOverview';
import { LedgerTable } from '@/components/accounts/LedgerTable';
import { SiteMoneySummary } from '@/components/accounts/SiteMoneySummary';
import { WeeklySpendChart } from '@/components/accounts/WeeklySpendChart';
import { SegmentedControl } from '@/components/accounts/SegmentedControl';
import { SITE_STATUS_LABELS, SiteStatusChip } from '@/components/accounts/SiteStatusChip';
import { SaPageHead, SaSiteSkeleton } from '@/components/accounts/SaChrome';
import { toast } from 'sonner';

type TabKey = 'overview' | 'attendance' | 'material' | 'expense' | 'payment' | 'settings';

const STATUS_OPTIONS: { value: SiteStatus; label: string }[] = (['Active', 'On Hold', 'Completed'] as SiteStatus[]).map((s) => ({
  value: s,
  label: SITE_STATUS_LABELS[s],
}));

const CHART_WEEKS = 12;

export default function SiteDetailPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = use(params);

  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [site, setSite] = useState<ConstructionSite | null>(null);
  const [authorized, setAuthorized] = useState(true);
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [supervisorIds, setSupervisorIds] = useState<string[] | null>(null);
  const [totals, setTotals] = useState<SiteTotals | null>(null);
  const [totalsError, setTotalsError] = useState<string | null>(null);
  const [weeks, setWeeks] = useState<WeekSpend[] | null>(null);
  const [weeksError, setWeeksError] = useState<string | null>(null);
  const [moneyTick, setMoneyTick] = useState(0);
  const [peopleTick, setPeopleTick] = useState(0);
  const [savingStatus, setSavingStatus] = useState(false);
  const [tab, setTab] = useState<TabKey>('overview');
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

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
    crmService
      .getAllProfiles()
      .then((list) => { if (!cancelled) setProfiles(list); })
      .catch(() => { /* names fall back to "Another user" */ });
    return () => {
      cancelled = true;
    };
  }, [siteId]);

  useEffect(() => {
    let cancelled = false;
    siteAccountsService
      .getSiteAssignments(siteId)
      .then((list) => { if (!cancelled) setSupervisorIds(list.map((a) => a.user_id)); })
      .catch(() => { if (!cancelled) setSupervisorIds([]); });
    return () => { cancelled = true; };
  }, [siteId, peopleTick]);

  // Totals and the weekly chart reload after any change in the tabs below.
  useEffect(() => {
    if (!site) return;
    let cancelled = false;
    siteAccountsService
      .getSiteTotals(siteId)
      .then((t) => { if (!cancelled) { setTotals(t); setTotalsError(null); } })
      .catch((err: { code?: string }) => {
        // PGRST205 = view not found: migrations 013/014 have not been applied yet.
        if (!cancelled) setTotalsError(err?.code === 'PGRST205' ? 'Run migrations 013 and 014 in Supabase to see totals.' : 'Totals could not be loaded. Refresh the page to try again.');
      });
    siteAccountsService
      .getWeeklySpend(siteId, localTodayIso(), CHART_WEEKS)
      .then((w) => { if (!cancelled) { setWeeks(w); setWeeksError(null); } })
      .catch((err: { code?: string }) => {
        // PGRST202 = function not found: migration 014 has not been applied yet.
        if (!cancelled) setWeeksError(err?.code === 'PGRST202' ? 'Run migration 014 in Supabase to see the weekly chart.' : 'The chart could not be loaded. Refresh the page to try again.');
      });
    return () => { cancelled = true; };
  }, [site, siteId, moneyTick]);

  const refreshMoney = useCallback(() => setMoneyTick((t) => t + 1), []);
  const refreshPeople = useCallback(() => setPeopleTick((t) => t + 1), []);

  const nameFor = useCallback(
    (userId?: string | null) => {
      if (!userId) return 'Unknown';
      if (userId === currentUser?.id) return 'You';
      const p = profiles.find((x) => x.id === userId);
      return p ? p.full_name || p.email : 'Another user';
    },
    [profiles, currentUser?.id]
  );

  if (loading) {
    return (
      <DashboardShell title="Site finance">
        <div className="sa">
          <SaSiteSkeleton />
        </div>
      </DashboardShell>
    );
  }

  // Access-control gate: a site_supervisor who is not assigned to this site
  // (or any user navigating to a site that doesn't exist) never sees the
  // tabs or any site data below this point.
  if (!site || !authorized || !currentUser) {
    return (
      <DashboardShell title="Site finance">
        <div className="sa">
          <SaPageHead crumb={!authorized ? 'Not authorized' : 'Site not found'} title={!authorized ? 'Not authorized' : 'Site not found'} />
          <div className="sa-card" style={{ padding: 28, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="sa-muted" style={{ fontSize: 14 }}>
              {!authorized
                ? 'You are not assigned to this site, so its accounts are not available to you.'
                : 'This construction site does not exist or may have been removed.'}
            </div>
            <Link href="/accounts" className="sa-btn" style={{ color: 'var(--sa-ink)', textDecoration: 'none' }}>Back to site finance</Link>
          </div>
        </div>
      </DashboardShell>
    );
  }

  const canManage = hasManageAccess(currentUser.role);
  const showMoney = currentUser.role !== 'site_supervisor';

  const handleStatusChange = async (status: SiteStatus) => {
    if (status === site.status || savingStatus) return;
    const previous = site;
    setSite({ ...site, status });
    setSavingStatus(true);
    try {
      await siteAccountsService.updateSiteStatus(site.id, status);
      toast.success(`Site marked ${SITE_STATUS_LABELS[status].toLowerCase()}.`);
    } catch (err) {
      setSite(previous);
      toast.error(err instanceof Error ? err.message : 'The status could not be changed.');
    } finally {
      setSavingStatus(false);
    }
  };

  const supervisorNames = (supervisorIds ?? [])
    .map((id) => profiles.find((p) => p.id === id))
    .filter((p): p is Profile => Boolean(p))
    .map((p) => p.full_name || p.email);
  const subtitleParts = [
    site.location,
    site.client_name && `Client: ${site.client_name}`,
    supervisorIds && `Supervisor: ${supervisorNames.length ? supervisorNames.join(' and ') : 'not assigned'}`,
  ].filter(Boolean);
  const subtitle = subtitleParts.length ? `${subtitleParts.join('. ')}.` : undefined;

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'attendance', label: 'Attendance' },
    { key: 'material', label: 'Material' },
    { key: 'expense', label: 'Expenses' },
    ...(showMoney ? [{ key: 'payment' as TabKey, label: 'Payments' }] : []),
    ...(canManage ? [{ key: 'settings' as TabKey, label: 'Settings' }] : []),
  ];

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = tabs[(index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    setTab(next.key);
    tabRefs.current[next.key]?.focus();
  };

  const shared = { siteId, siteName: site.name, currentUserId: currentUser.id, canManage, nameFor, onChanged: refreshMoney };

  return (
    <DashboardShell title="Site finance">
      <div className="sa">
        <SaPageHead
          crumb={site.name}
          title={site.name}
          subtitle={subtitle}
          align="flex-start"
          actions={
            canManage ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="sa-muted" style={{ fontSize: 13, marginRight: 4 }}>Status</span>
                <SegmentedControl options={STATUS_OPTIONS} value={site.status} onChange={handleStatusChange} ariaLabel="Site status" disabled={savingStatus} />
              </div>
            ) : (
              <SiteStatusChip status={site.status} large />
            )
          }
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
          <SiteMoneySummary totals={totals} showMoney={showMoney} error={totalsError} />
          <WeeklySpendChart weeks={weeks} error={weeksError} />
        </div>

        <div className="sa-card">
          <div role="tablist" aria-label="Site records" style={{ display: 'flex', flexWrap: 'wrap', padding: '0 22px', borderBottom: '1px solid var(--sa-line)' }}>
            {tabs.map((t, i) => (
              <button
                key={t.key}
                ref={(el) => { tabRefs.current[t.key] = el; }}
                type="button"
                role="tab"
                id={`tab-${t.key}`}
                aria-selected={tab === t.key}
                aria-controls={`panel-${t.key}`}
                tabIndex={tab === t.key ? 0 : -1}
                className={tab === t.key ? 'sa-tab on' : 'sa-tab'}
                onClick={() => setTab(t.key)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === 'overview' && <SiteOverview siteId={siteId} showMoney={showMoney} />}
            {tab === 'attendance' && <AttendanceRoll {...shared} siteStatusLabel={SITE_STATUS_LABELS[site.status]} />}
            {tab === 'material' && <LedgerTable key="material" kind="material" {...shared} />}
            {tab === 'expense' && <LedgerTable key="expense" kind="expense" {...shared} />}
            {tab === 'payment' && showMoney && <LedgerTable key="payment" kind="payment" {...shared} />}
            {tab === 'settings' && canManage && (
              <div style={{ padding: '18px 22px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24 }}>
                <LabourTypeManager siteId={siteId} onChanged={refreshMoney} />
                <SiteAssignmentManager siteId={siteId} onChanged={refreshPeople} />
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
